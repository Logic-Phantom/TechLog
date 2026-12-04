"""매일 자동 게시글 생성 (Gemini 무료 API, 요청 1회).

Gemini CLI 같은 에이전트는 도구 호출마다 API 요청을 쓰므로 무료 한도(모델당 하루 20회 내외)를 금방 넘긴다.
그래서 README 작성 가이드와 기존 글 목록을 한 번에 넘기고, 글 본문 + 이미지 명세를 JSON 한 덩어리로 받는다.
파일 저장·이미지 렌더링·README 갱신은 이 스크립트가 결정적으로 처리한다.

환경 변수
  GEMINI_API_KEY  필수
  GEMINI_MODELS   쉼표 구분 모델 목록. 앞에서부터 시도하고 실패하면 다음 모델로 넘어간다.
  GEMINI_BUDGET_SEC  재시도를 포함한 전체 시간 상한 (기본 2100초)
  TODAY           YYYY-MM-DD (기본: 오늘)
  DRY_RUN_JSON    지정 시 API 대신 이 JSON 파일을 사용 (로컬 테스트용)
  LINK_CHECK      0 이면 저장 후 검증에서 외부 링크 접속 확인을 생략 (기본 1, 실패해도 경고만)
"""
import datetime
import difflib
import glob
import http.client
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
from covers import choices, cover  # noqa: E402
from draw_kit import flow_diagram, compare_diagram  # noqa: E402
from validate_post import post_index, report, strip_emoji, validate  # noqa: E402

CONTENTS = os.path.join(ROOT, 'blog-front', 'contents')
README = os.path.join(ROOT, 'README.md')
DEFAULT_MODELS = 'gemini-3.8-flash,gemini-3.7-flash,gemini-3.6-flash,gemini-3.5-flash,gemini-3.5-flash-lite'

# 새 글은 항상 'AI' + 아래 세부 분류 1개. 기존 글의 카테고리(Web, HTTP ...)는 그대로 둔다
SUB_CATEGORIES = ['Agent', 'MCP', 'LLM', 'Harness', 'RAG', 'AI Tool', 'AI Design', 'Web']
# 본문이 정말 AI 이야기인지 확인할 때 세는 낱말 (모델이 웹 주제로 빠지는 것을 막는다)
AI_WORDS = re.compile(r'(?<![A-Za-z])(?:AI|LLMs?|MCP|RAG|GPT|Claude|Gemini)(?![A-Za-z])|에이전트|프롬프트|언어 모델|임베딩|하네스')
MIN_AI_WORDS = 12
REFILL_BELOW = 20  # 남은 후보가 이보다 적으면 글을 쓸 때 새 후보도 같이 받아 README에 채운다
FOLDERS = ['web', 'AI', 'javascript', 'html', 'http', 'css', 'next', 'pwa', 'server', 'mcp', 'mob', 'vercel',
           'vibe', 'gatsby', 'markup', 'error', 'spa-mpa', 'etc']

STEP = {'type': 'OBJECT', 'properties': {'label': {'type': 'STRING'}, 'sub': {'type': 'STRING'},
                                         'note': {'type': 'STRING'}}, 'required': ['label']}
SIDE = {'type': 'OBJECT', 'properties': {'title': {'type': 'STRING'},
                                         'rows': {'type': 'ARRAY', 'items': {'type': 'STRING'}},
                                         'result': {'type': 'STRING'}}, 'required': ['title', 'rows', 'result']}
SCHEMA = {
    'type': 'OBJECT',
    'properties': {
        'slug': {'type': 'STRING'},
        'title': {'type': 'STRING'},
        'summary': {'type': 'STRING'},
        'categories': {'type': 'ARRAY', 'items': {'type': 'STRING'}},
        'image_folder': {'type': 'STRING'},
        'readme_area': {'type': 'STRING'},
        'readme_topic': {'type': 'STRING'},
        'new_candidates': {'type': 'ARRAY', 'items': {'type': 'STRING'}},
        'thumbnail': {'type': 'OBJECT', 'properties': {
            'keyword_lines': {'type': 'ARRAY', 'items': {'type': 'STRING'}},
            'style': {'type': 'STRING'}}, 'required': ['keyword_lines', 'style']},
        'diagrams': {'type': 'ARRAY', 'items': {'type': 'OBJECT', 'properties': {
            'kind': {'type': 'STRING', 'enum': ['flow', 'compare']},
            'title': {'type': 'STRING'}, 'caption': {'type': 'STRING'}, 'alt': {'type': 'STRING'},
            'steps': {'type': 'ARRAY', 'items': STEP}, 'left': SIDE, 'right': SIDE},
            'required': ['kind', 'title', 'caption', 'alt']}},
        'body': {'type': 'STRING'},
    },
    'required': ['slug', 'title', 'summary', 'categories', 'image_folder', 'readme_area',
                 'readme_topic', 'thumbnail', 'diagrams', 'body'],
}


def read(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def write(p, s):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8', newline='\n') as f:
        f.write(s)


def guide_section(readme):
    """README의 작성 가이드 1~6절 (7절 이미지 생성 방법은 스크립트가 대신하므로 제외)."""
    start = readme.index('## 📝 블로그 포스트 작성 가이드')
    end = readme.index('### 7.', start)
    return readme[start:end]


def existing_posts():
    rows = []
    for p in sorted(glob.glob(os.path.join(CONTENTS, '*.md'))):
        m = re.search(r"^title:\s*'(.*)'", read(p), re.M)
        rows.append(f"- {os.path.basename(p)[:-3]} : {m.group(1) if m else ''}")
    return '\n'.join(rows)


def candidate_lines(readme):
    """README 4절 후보 목록. `- [분야] 주제` 한 줄이 후보 1개이고 위에서부터 쓴다."""
    start = readme.index('**아직 비어 있는 후보**')
    end = readme.index('### 5.', start)
    return re.findall(r'^- \[([^\]]+)\] (.+?)\s*$', readme[start:end], re.M)


def topic_key(s):
    """제목·주제 비교용. 이모지·흔한 꾸밈말·공백을 빼서 '완벽 가이드'만 다른 제목도 같은 것으로 본다."""
    s = re.sub(r'완벽|가이드|정리|이해하기|이란|입문', '', strip_emoji(s).lower())
    return re.sub(r'[^0-9a-z가-힣]', '', s)


def find_duplicate(slug, title):
    """같은 글이 이미 있으면 그 글의 슬러그, 없으면 None."""
    key = topic_key(title)
    for path, other in post_index().items():
        if path.strip('/') == slug:
            return path
        other_key = topic_key(other['title'])
        if key and other_key and difflib.SequenceMatcher(None, key, other_key).ratio() >= 0.9:
            return path
    return None


def post_count():
    return len(glob.glob(os.path.join(CONTENTS, '*.md')))


def clean_slug(s):
    return re.sub(r'-{2,}', '-', re.sub(r'[^a-z0-9-]', '-', s.lower())).strip('-')


def build_prompt(today, readme, picked, refill):
    if picked:
        topic = f'- 오늘의 주제는 **정해져 있다**: "{picked[1]}" (분야: {picked[0]}). 다른 주제로 바꾸지 않는다.'
    else:
        topic = '- 주제: AI 기술(에이전트·MCP·하네스·LLM·RAG·AI 도구·AI 디자인·웹과 결합한 AI) 중 기존 글과 겹치지 않는 것 하나를 정한다.'
    more = ('- new_candidates: 앞으로 쓸 새 AI 주제 3개. 각각 "[분야] 주제" 한 줄, 기존 글·후보와 겹치지 않게.'
            if refill else '- new_candidates: 빈 배열.')
    styles = '\n'.join(f'  - {f.__name__}: {f.__doc__}' for f in choices(post_count()))
    return f"""너는 Logic-Phantom 기술 블로그의 필자다. 오늘({today})자 새 게시글 1편을 작성해 JSON으로 반환한다.

# 작성 규약 (README 발췌 — 반드시 따를 것)
{guide_section(readme)}

# 이미 존재하는 게시글 (슬러그 : 제목) — 이 주제들과 겹치면 안 된다
{existing_posts()}

# 출력 규칙
{topic}
{more}
- slug: kebab-case 영문, 기존 슬러그와 달라야 함.
- title: 이모지 없는 제목. "완벽 가이드", "혁명", "종말", "정복" 같은 상투어를 쓰지 않는다. 사람이 말하듯 궁금증이 드러나게 쓴다.
- summary: 10~25자 후킹 카피.
- categories: ["AI", X]. X는 {SUB_CATEGORIES} 중 하나.
- image_folder: {FOLDERS} 중 하나. 대부분 "AI", MCP 글은 "mcp".
- readme_area: README 4절 표의 "분야" 값 중 하나, readme_topic: 표에 추가할 짧은 주제명.
- thumbnail.keyword_lines: 주제를 대표하는 영문 대문자 낱말 1~2개(각 10자 이내).
- thumbnail.style: 아래 그림 방식 중 글 내용을 가장 잘 떠올리게 하는 것 하나의 이름. 순서나 앞 글과 상관없이 내용만 보고 고른다.
{styles}
- diagrams: 1~2개. kind="flow"면 steps 3~5개(label 12자 이내, sub 18자 이내, note는 선택·12자 이내).
  kind="compare"면 left(기존 방식)/right(새 방식) 각각 rows 3개(20자 이내)와 result(12자 이내). title은 30자 이내 한글+영문, caption은 45자 이내 한 문장.
- body: 프론트매터 없이 `# (제목)` 으로 시작하는 마크다운 본문. README 5절의 구성과 문체를 지킨다.
  분량은 한국어 기준 충실하게(15~25KB). 다이어그램이 들어갈 위치에 `{{{{DIAGRAM_1}}}}`, `{{{{DIAGRAM_2}}}}` 자리표시자를 한 줄로 단독 배치한다.
- 직접 겪은 척하는 경험담, 출처 없는 수치, 확인하지 못한 버전·가격·출시일을 쓰지 않는다.
- 확실하지 않은 API·함수명은 지어내지 말고, 널리 알려진 공식 API와 라이브러리만 사용한다. 참고 자료 링크는 공식 문서 위주.
"""


STARTED = time.monotonic()
BUDGET = int(os.environ.get('GEMINI_BUDGET_SEC', 35 * 60))  # 전체 재시도 시간 상한 (워크플로우 단계 타임아웃보다 짧게)
CALL_TIMEOUT = 240  # 응답 1회를 기다리는 시간(초). 넘으면 같은 모델을 다시 부르지 않고 다음 모델로
ROUND_WAITS = [0, 120, 300]  # 모델 목록 전체가 실패하면 이만큼 쉬고 처음부터 다시 (503 "high demand"는 수 분 뒤 풀리는 경우가 많음)


def call_gemini(prompt, schema=None, prefer=None, parse=None, rounds=len(ROUND_WAITS)):
    """(응답 텍스트 또는 parse 결과, 사용한 모델) 반환. schema가 있으면 JSON 모드.

    - 5xx·연결 끊김: 같은 모델로 1회 더, 그래도 실패하면 다음 모델
    - 응답 시간 초과(CALL_TIMEOUT): 바로 다음 모델
    - 404(모델 없음)·429(한도)·기타 4xx: 그 모델은 이번 실행에서 제외
    - 응답이 잘렸거나(finishReason != STOP) parse가 실패하면 다음 모델
    - 목록을 다 돌아도 실패하면 ROUND_WAITS만큼 쉬고 다시 (BUDGET 내에서)
    """
    key = os.environ['GEMINI_API_KEY']
    models = [m.strip() for m in os.environ.get('GEMINI_MODELS', DEFAULT_MODELS).split(',') if m.strip()]
    if prefer in models:
        models.remove(prefer)
        models.insert(0, prefer)
    config = {'temperature': 0.9, 'maxOutputTokens': 32768}
    if schema:
        config.update(responseMimeType='application/json', responseSchema=schema)
    rejected = ''  # 응답을 버린 이유. 다음 요청에 붙여 같은 실수를 반복하지 않게 한다
    dead = set()
    for rnd, wait in enumerate(ROUND_WAITS[:rounds]):
        alive = [m for m in models if m not in dead]
        if not alive:
            break
        if wait:
            if time.monotonic() - STARTED + wait > BUDGET:
                break
            print(f'--- 모든 모델 실패, {wait}초 대기 후 재시도 ({rnd + 1}/{rounds}) ---', flush=True)
            time.sleep(wait)
        for model in alive:
            url = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'
            for attempt in range(2):
                if time.monotonic() - STARTED > BUDGET:
                    sys.exit(f'시간 상한({BUDGET}초) 초과로 중단')
                body = json.dumps({'contents': [{'role': 'user', 'parts': [{'text': prompt + rejected}]}],
                                   'generationConfig': config}).encode()
                req = urllib.request.Request(url, data=body, method='POST', headers={
                    'Content-Type': 'application/json', 'x-goog-api-key': key})
                try:
                    with urllib.request.urlopen(req, timeout=CALL_TIMEOUT) as r:
                        data = json.load(r)
                except urllib.error.HTTPError as e:
                    msg = e.read().decode(errors='replace')[:300]
                    print(f'[{model}] HTTP {e.code}: {msg}', flush=True)
                    if e.code >= 500:
                        if attempt == 0:
                            time.sleep(30)
                            continue
                        break  # 다음 모델, 다음 라운드에 다시 시도
                    dead.add(model)  # 404(모델 없음)·429(한도)·4xx → 이번 실행에서 제외
                    break
                except (OSError, http.client.HTTPException, ValueError) as e:
                    # URLError·RemoteDisconnected·ConnectionReset·TimeoutError·응답 JSON 깨짐
                    print(f'[{model}] 네트워크 오류: {type(e).__name__}: {e}', flush=True)
                    slow = 'timed out' in str(e)  # 느린 모델에 시간을 두 번 쓰지 않는다
                    if attempt == 0 and not slow:
                        time.sleep(30)
                        continue
                    break
                cand = (data.get('candidates') or [{}])[0]
                parts = cand.get('content', {}).get('parts', [])
                text = ''.join(p.get('text', '') for p in parts if not p.get('thought'))
                finish = cand.get('finishReason')
                print(f'[{model}] 응답 {len(text)}자, finishReason={finish}, usage={data.get("usageMetadata")}',
                      flush=True)
                if not text or finish not in (None, 'STOP'):
                    break  # 빈 응답·MAX_TOKENS(잘림)·SAFETY 등 → 다음 모델
                if parse is None:
                    return text, model
                try:
                    return parse(text), model
                except (ValueError, KeyError, TypeError) as e:
                    print(f'[{model}] 응답을 쓰지 않음: {type(e).__name__}: {e}', flush=True)
                    rejected = f'\n\n# 직전 응답이 거절된 이유 (반복하지 말 것)\n{e}\n'
                    break
    sys.exit('모든 모델 호출 실패')


def parse_post(text):
    """JSON 응답을 파싱하고 필수 필드를 확인. 잘린 JSON이나 빈 필드는 예외로 다음 모델에 넘긴다."""
    post = json.loads(text)
    missing = [k for k in SCHEMA['required'] if k not in post or (k != 'diagrams' and not post[k])]
    if missing:
        raise ValueError(f'필수 필드 누락: {missing}')
    if not post['thumbnail'].get('keyword_lines'):
        raise ValueError('thumbnail 필드 누락')
    if not post['body'].lstrip().startswith('#') or len(post['body'].encode()) < 5000:
        raise ValueError(f'본문 이상 ({len(post["body"].encode())} bytes)')
    dup = find_duplicate(clean_slug(post['slug']), post['title'])
    if dup:
        raise ValueError(f'이미 있는 글과 같은 주제입니다: "{post["title"]}" = {dup}')
    hits = len(AI_WORDS.findall(post['title'] + post['body']))
    if hits < MIN_AI_WORDS:
        raise ValueError(f'AI 주제가 아닙니다 (AI 관련 낱말 {hits}개, 최소 {MIN_AI_WORDS}개)')
    return post


def expand_body(body, title, model):
    """본문이 README 기준(15KB)보다 짧으면 한 번 더 요청해 보강. 실패하면 원본 유지."""
    prompt = f"""아래는 기술 블로그 글 '{title}'의 마크다운 초안이다. 분량이 부족하다.
구조(제목, 첫머리, 섹션 순서, `{{{{DIAGRAM_n}}}}` 자리표시자)는 그대로 유지하면서
각 섹션에 실무 예제 코드(언어 태그 포함), 비교표, 함정 사례, 구체적 수치·설정 예시를 보강해 한국어 기준 18~22KB로 확장하라.
사실이 불확실한 API는 추가하지 말 것. 설명 없이 **확장된 마크다운 본문만** 출력한다.

{body}"""
    try:
        text, _ = call_gemini(prompt, prefer=model, rounds=1)
    except SystemExit:
        return body
    text = re.sub(r'\A```(?:markdown|md)?\n|\n```\s*\Z', '', text.strip())
    return text if len(text.encode()) > len(body.encode()) and text.lstrip().startswith('#') else body


def update_readme(readme, area, topic, picked, new_candidates):
    lines = readme.split('\n')
    if picked:  # 쓴 후보는 목록에서 뺀다 (모델 응답에 기대지 않음)
        used = f'- [{picked[0]}] {picked[1]}'
        lines = [l for l in lines if l.rstrip() != used]
    start = next(i for i, l in enumerate(lines) if l.startswith('| 분야 | 기존 주제 |'))
    i = start + 2
    done = False
    while i < len(lines) and lines[i].startswith('|'):
        cells = [c.strip() for c in lines[i].strip('|').split('|')]
        if cells[0] == area:
            lines[i] = f'| {cells[0]} | {cells[1]}, {topic} |'
            done = True
            break
        i += 1
    if not done:
        lines.insert(i, f'| {area} | {topic} |')
    s = '\n'.join(lines)

    known = {topic_key(t) for _, t in candidate_lines(s)} | {topic_key(p['title']) for p in post_index().values()}
    fresh = []
    for c in new_candidates[:3]:
        m = re.fullmatch(r'(?:- )?\[([^\]|`]{1,20})\] ([^\n|`]{4,80})', c.strip())
        if m and topic_key(m.group(2)) not in known:
            known.add(topic_key(m.group(2)))
            fresh.append(f'- [{m.group(1)}] {m.group(2).strip()}')
    if fresh:
        marker = '\n\n> 새 글을 쓴 뒤에는'
        s = s.replace(marker, '\n' + '\n'.join(fresh) + marker, 1)
    return s


def main():
    today = os.environ.get('TODAY') or datetime.date.today().isoformat()
    readme = read(README)
    queue = candidate_lines(readme)
    # 이미 글이 있는 후보(손으로 쓴 글 등)는 건너뛴다
    picked = next((c for c in queue if not find_duplicate('', c[1])), None)
    refill = len(queue) < REFILL_BELOW
    print(f'오늘의 주제: {picked} (남은 후보 {len(queue)}개)')

    if os.environ.get('DRY_RUN_JSON'):
        post = json.loads(read(os.environ['DRY_RUN_JSON']))
    else:
        post, model = call_gemini(build_prompt(today, readme, picked, refill), schema=SCHEMA, parse=parse_post)
        print('spec:', json.dumps({k: v for k, v in post.items() if k != 'body'}, ensure_ascii=False))
        if len(post['body'].encode()) < 15000:
            print(f'본문 {len(post["body"].encode())} bytes → 보강 요청')
            post['body'] = expand_body(post['body'], post['title'], model)

    slug = clean_slug(post['slug'])
    if os.path.exists(os.path.join(CONTENTS, slug + '.md')):
        slug = f'{slug}-{today.replace("-", "")}'
    folder = post['image_folder'] if post['image_folder'] in FOLDERS else 'AI'
    cats = ['AI'] + [c for c in post['categories'] if c in SUB_CATEGORIES][:1]
    title = post['title'].strip().replace("'", '’')
    summary = post['summary'].strip().replace("'", '’')
    img_dir = os.path.join(CONTENTS, 'images', folder)
    os.makedirs(img_dir, exist_ok=True)

    # 썸네일 — 방식은 이번 차례 4개 중 Gemini가 내용에 맞게 고르고, 색은 글 수로 순환
    seed, style = post_count(), post['thumbnail'].get('style')
    print(f'썸네일: {style}')
    cover(os.path.join(img_dir, f'{slug}.png'), post['thumbnail']['keyword_lines'][:2], seed, style)

    # 다이어그램
    body = post['body'].strip()
    for n, dg in enumerate(post['diagrams'][:2], 1):
        fname = f'{slug}-{n}.png'
        path = os.path.join(img_dir, fname)
        if dg['kind'] == 'compare' and dg.get('left') and dg.get('right'):
            compare_diagram(path, dg['title'], dg['left'], dg['right'], dg['caption'])
        else:
            flow_diagram(path, dg['title'], dg.get('steps') or [{'label': dg['title']}], dg['caption'])
        tag = f'![{dg["alt"]}](./images/{folder}/{fname})'
        ph = '{{DIAGRAM_%d}}' % n
        if ph in body:
            body = body.replace(ph, tag)
        else:  # 자리표시자를 빠뜨렸으면 두 번째 섹션 구분선 뒤에 삽입
            parts = body.split('\n---\n')
            idx = min(len(parts) - 1, 2 + n)
            parts[idx] = parts[idx].rstrip() + '\n\n' + tag + '\n'
            body = '\n---\n'.join(parts)
    body = re.sub(r'\{\{DIAGRAM_\d\}\}\n?', '', body)

    # 본문 첫 줄 제목을 프론트매터와 일치시킴
    heading = f'# {title}'
    body = re.sub(r'\A#\s+.*', lambda _: heading, body) if body.startswith('#') else heading + '\n\n' + body

    front = (f"---\ndate: '{today}'\ntitle: '{title}'\ncategories: [{', '.join(repr(c) for c in cats)}]\n"
             f"summary: '{summary}'\nthumbnail: './images/{folder}/{slug}.png'\ncomments: true\n---\n")
    md_path = os.path.join(CONTENTS, slug + '.md')
    write(md_path, front + body + '\n')

    # 품질·SEO 검증 (Gemini 추가 호출 없음). 오류면 README 갱신 전에 실패 → 워크플로우는 푸시하지 않고 다음 cron 에 재시도
    errors, warns = validate(md_path, strict=True, network=os.environ.get('LINK_CHECK', '1') != '0')
    report(md_path, errors, warns)
    if errors:
        sys.exit(f'검증 실패: 오류 {len(errors)}건 (경고 {len(warns)}건)')
    print(f'검증 통과: 경고 {len(warns)}건')

    area = picked[0] if picked else post['readme_area'].strip()
    write(README, update_readme(readme, area, post['readme_topic'].strip().replace('|', '/'), picked,
                                (post.get('new_candidates') or []) if refill else []))
    print(f'작성 완료: blog-front/contents/{slug}.md ({len((front + body).encode())} bytes)')


if __name__ == '__main__':
    main()
