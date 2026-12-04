"""글 썸네일(1536x1024). 글마다 그림 방식 자체가 다르게 보이도록 12가지 방식 × 11가지 색을 순환한다.

  cover(path, words, seed)   # words: 영문 키워드 목록, seed: 보통 글 순번
  python3 scripts/covers.py --sheet out.png   # 방식별 견본 한 장

style 을 주지 않으면 방식(12)과 색(11)이 seed 로 순환하고, 132편 동안 같은 조합이 나오지 않는다.
"""
import math
import random
import sys

from PIL import Image, ImageDraw

from draw_kit import font

W, H = 1536, 1024
SS = 2  # 두 배로 그린 뒤 줄여 선을 매끈하게
# (바탕, 선·글자, 강조, 보조)
PALETTES = [
    ('#F4F1E8', '#15161A', '#FF4B2B', '#B9C7C2'),
    ('#15161A', '#F5F5F0', '#C8F542', '#4A4D57'),
    ('#FF6B4A', '#1B0F0B', '#FFE9D6', '#C93D20'),
    ('#E5E9F0', '#1D2B53', '#2346F0', '#9AA9CF'),
    ('#FFD93B', '#1A1A1A', '#FF3D81', '#E0B400'),
    ('#0B3B36', '#EAF6EE', '#FF9F6B', '#1F6A60'),
    ('#F7C6D9', '#3A0D26', '#D6145F', '#E796B8'),
    ('#FFFFFF', '#111111', '#00A86B', '#D4D7DA'),
    ('#2346F0', '#FFFFFF', '#FFE24A', '#5E7BFF'),
    ('#CFE8D5', '#10331F', '#7A3CFF', '#92C3A0'),
    ('#3A2238', '#F9E7DC', '#FF7A59', '#6B4568'),
]


def _px(*v):
    return [x * SS for x in v] if len(v) > 1 else v[0] * SS


def _text(d, xy, s, size, fill, bold=True, anchor='la'):
    d.text((xy[0] * SS, xy[1] * SS), s, font=font(int(size * SS), bold), fill=fill, anchor=anchor)


def _fit(d, s, max_w, size):
    """한 줄 폭이 max_w 안에 들어가는 글자 크기."""
    w = d.textlength(s, font=font(200, True))
    return min(size, int(200 * max_w / max(w, 1)))


def _mix(a, b, t):
    ca, cb = (tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in (a, b))
    return tuple(int(x + (y - x) * t) for x, y in zip(ca, cb))


def type_crop(d, p, words, r):
    """글자가 화면 밖으로 잘려 나가는 큰 활자."""
    bg, ink, acc, sub = p
    word = words[0]
    size = min(760, int(2300 / max(len(word), 3)))
    for k in range(3):
        y = -size * 0.28 + k * size * 0.92
        _text(d, (-40 - k * size * 0.35, y), (word + ' ') * 3, size, acc if k == 1 else ink)


def halftone(d, p, words, r):
    """망점이 커졌다 작아지는 원."""
    bg, ink, acc, sub = p
    cx, cy = r.uniform(500, 1040), r.uniform(380, 640)
    step = 34
    for j in range(-1, H // step + 2):
        for i in range(-1, W // step + 2):
            x, y = i * step + (step / 2 if j % 2 else 0), j * step
            t = max(0, 1 - math.hypot(x - cx, y - cy) / 640)
            rad = 2 + t * 18
            d.ellipse(_px(x - rad, y - rad, x + rad, y + rad), fill=acc if t > 0.5 else ink)


def log_wall(d, p, words, r):
    """화면을 가득 채운 로그에서 한 줄만 표시."""
    bg, ink, acc, sub = p
    verbs = ['read', 'plan', 'call', 'wait', 'retry', 'diff', 'run', 'check', 'open', 'done']
    hot = r.randrange(5, 11)
    for k in range(17):
        y = 30 + k * 60
        text = f'{r.randrange(9, 23):02d}:{r.randrange(60):02d}  {r.choice(verbs)}  ' + ' '.join(
            r.choice(words + verbs).lower() for _ in range(7))
        if k == hot:
            d.rectangle(_px(0, y - 8, W, y + 56), fill=acc)
            _text(d, (60, y), '> ' + ' '.join(words).lower(), 40, bg if sum(_mix(acc, acc, 0)) < 400 else '#111111')
        else:
            _text(d, (60, y), text, 36, _mix(sub, ink, 0.35), bold=False)


def rings(d, p, words, r):
    """어긋난 동심원 두 벌."""
    bg, ink, acc, sub = p
    for cx, cy, col in ((560, 560, ink), (900 + r.randrange(120), 430, acc)):
        for k in range(26, 0, -1):
            q = k * 28
            d.ellipse(_px(cx - q, cy - q, cx + q, cy + q), outline=col, width=9 * SS)


def tiles(d, p, words, r):
    """도형 타일."""
    bg, ink, acc, sub = p
    n = 256
    for j in range(4):
        for i in range(6):
            x, y = i * n, j * n
            a, b = r.sample([bg, ink, acc, sub], 2)
            d.rectangle(_px(x, y, x + n, y + n), fill=a)
            kind = r.randrange(5)
            if kind == 0:
                d.ellipse(_px(x + 28, y + 28, x + n - 28, y + n - 28), fill=b)
            elif kind == 1:
                d.pieslice(_px(x - n, y - n, x + n, y + n), 0, 90, fill=b)
            elif kind == 2:
                d.polygon(_px(x, y + n, x + n, y + n, x + n, y), fill=b)
            elif kind == 3:
                d.rectangle(_px(x, y + n / 2, x + n, y + n), fill=b)
            else:
                d.pieslice(_px(x, y + n / 2, x + n, y + n * 1.5), 180, 360, fill=b)


def flow(d, p, words, r):
    """물결처럼 흐르는 선."""
    bg, ink, acc, sub = p
    a, b, c = r.uniform(0.003, 0.006), r.uniform(0.002, 0.004), r.uniform(0, 6)
    for k in range(-14, 64):
        pts = []
        for x in range(-20, W + 40, 16):
            y = k * 22 + 90 * math.sin(x * a + c + k * 0.05) + 60 * math.sin(x * b * 2 - k * 0.09)
            pts.append((x * SS, y * SS))
        hot = 18 <= k <= 22
        d.line(pts, fill=acc if hot else ink, width=(13 if hot else 5) * SS, joint='curve')


def pixels(d, p, words, r):
    """좌우 대칭 도트 캐릭터."""
    bg, ink, acc, sub = p
    n, half = 12, 6
    s = 72
    x0, y0 = (W - n * s) / 2, (H - n * s) / 2
    for j in range(n):
        for i in range(half):
            edge = (abs(j - 5.5) + (half - 1 - i)) / 10
            if r.random() < 0.86 - edge * 0.75:
                col = r.choice([ink, ink, acc, sub])
                for ii in (i, n - 1 - i):
                    d.rectangle(_px(x0 + ii * s, y0 + j * s, x0 + (ii + 1) * s, y0 + (j + 1) * s), fill=col)
    for ii in (4, 7):  # 눈
        d.rectangle(_px(x0 + ii * s, y0 + 5 * s, x0 + (ii + 1) * s, y0 + 6 * s), fill=bg)


def graph(d, p, words, r):
    """점과 선으로 된 연결망."""
    bg, ink, acc, sub = p
    nodes = []
    while len(nodes) < 34:
        q = (r.uniform(60, W - 60), r.uniform(60, H - 60))
        if all(math.dist(q, o) > 125 for o in nodes):
            nodes.append(q)
    for i, a in enumerate(nodes):
        for b in sorted(nodes, key=lambda o: math.dist(a, o))[1:4]:
            d.line(_px(*a, *b), fill=sub, width=6 * SS)
    path = [min(nodes)]
    while len(path) < 7:
        nxt = [o for o in nodes if o not in path and o[0] > path[-1][0]]
        if not nxt:
            break
        path.append(min(nxt, key=lambda o: math.dist(o, path[-1])))
    d.line([(x * SS, y * SS) for x, y in path], fill=acc, width=18 * SS, joint='curve')
    for q in nodes:
        rad = 34 if q in path else r.choice([14, 20])
        d.ellipse(_px(q[0] - rad, q[1] - rad, q[0] + rad, q[1] + rad), fill=acc if q in path else ink)


def scraps(d, p, words, r):
    """겹쳐 붙인 종잇조각."""
    bg, ink, acc, sub = p
    for k in range(9):
        cx, cy, w, h = r.uniform(150, W - 150), r.uniform(120, H - 120), r.uniform(220, 520), r.uniform(120, 330)
        t = r.uniform(-0.5, 0.5)
        pts = [(cx + x * math.cos(t) - y * math.sin(t), cy + x * math.sin(t) + y * math.cos(t))
               for x, y in ((-w, -h), (w, -h * r.uniform(0.8, 1)), (w * r.uniform(0.85, 1), h), (-w, h))]
        d.polygon([(x * SS, y * SS) for x, y in pts], fill=[sub, acc, ink, sub, bg, acc][k % 6])
    s = _fit(d, words[0], 900, 190)
    w = d.textlength(words[0], font=font(int(s * SS), True)) / SS
    x, y = 110, H - 130 - s
    d.rectangle(_px(x - 34, y - 20, x + w + 34, y + s * 1.3), fill=bg)
    _text(d, (x, y), words[0], s, ink)


def blocks(d, p, words, r):
    """비스듬히 쌓인 상자."""
    bg, ink, acc, sub = p
    u, v = 92, 53
    for gy in range(6):
        for gx in range(6):
            x, y = W / 2 + (gx - gy) * u, 360 + (gx + gy) * v
            h = r.choice([30, 60, 110, 180, 260])
            top = acc if h >= 180 else bg
            d.polygon(_px(x - u, y - h, x, y - h + v, x, y + v, x - u, y), fill=sub)
            d.polygon(_px(x + u, y - h, x, y - h + v, x, y + v, x + u, y), fill=ink)
            d.polygon(_px(x, y - h - v, x + u, y - h, x, y - h + v, x - u, y - h), fill=top)
            d.line(_px(x, y - h - v, x + u, y - h, x, y - h + v, x - u, y - h, x, y - h - v), fill=ink, width=4 * SS)


def matrix(d, p, words, r):
    """어텐션 표처럼 칠해진 격자."""
    bg, ink, acc, sub = p
    n, m, s = 24, 16, 64
    ridge = r.uniform(0.5, 0.75)
    for j in range(m):
        for i in range(n):
            near = math.exp(-((i * ridge - j) ** 2) / 9)
            t = min(1, near * r.uniform(0.6, 1.2) + (r.random() ** 6) * 0.7)
            x, y = i * s, j * s
            d.rectangle(_px(x + 3, y + 3, x + s - 3, y + s - 3), fill=_mix(bg, acc if t > 0.62 else ink, t * 0.95 + 0.04))


def scribble(d, p, words, r):
    """모눈종이에 펜으로 휘갈긴 동그라미와 화살표."""
    bg, ink, acc, sub = p
    for x in range(0, W, 64):
        d.line(_px(x, 0, x, H), fill=_mix(bg, sub, 0.6), width=2 * SS)
    for y in range(0, H, 64):
        d.line(_px(0, y, W, y), fill=_mix(bg, sub, 0.6), width=2 * SS)
    s = _fit(d, words[0], 820, 230)
    w = d.textlength(words[0], font=font(int(s * SS), True)) / SS
    cx, cy = 700, 520
    _text(d, (cx, cy), words[0], s, ink, anchor='mm')
    pts = []
    for k in range(150):
        t = k / 150 * math.tau * 2.15 - 2
        g = 1 + 0.05 * math.sin(k * 0.21) + k * 0.0006
        pts.append(((cx + (w / 2 + 110) * g * math.cos(t)) * SS, (cy + (s * 0.95 + 30) * g * math.sin(t)) * SS))
    d.line(pts, fill=acc, width=15 * SS, joint='curve')
    tip = (cx + w / 2 + 90, cy - s * 0.85)
    tail = [(1400, 90), (1390, 180), (1330, 240), tip]
    d.line([(x * SS, y * SS) for x, y in tail], fill=ink, width=12 * SS, joint='curve')
    d.line(_px(tip[0] + 62, tip[1] + 8, tip[0], tip[1], tip[0] + 14, tip[1] - 62), fill=ink, width=12 * SS, joint='curve')


STYLES = [type_crop, rings, log_wall, tiles, scribble, halftone, blocks, matrix, scraps, flow, pixels, graph]


def choices(seed):
    """이번 글에 쓸 수 있는 방식 4개. 이웃한 글 3편끼리는 목록이 겹치지 않는다."""
    return STYLES[seed % 3::3]


def cover(path, words, seed, style=None):
    """style: 방식 이름. 이번 차례의 방식이 아니거나 비어 있으면 순번대로 고른다."""
    words = [w.strip().upper() for w in words if w.strip()] or ['AI']
    p = PALETTES[seed * 4 % len(PALETTES)]
    img = Image.new('RGB', (W * SS, H * SS), p[0])
    draw = next((f for f in choices(seed) if f.__name__ == style), STYLES[seed % len(STYLES)])
    draw(ImageDraw.Draw(img), p, words, random.Random(seed * 7919 + 13))
    img.resize((W, H), Image.LANCZOS).save(path, optimize=True)


if __name__ == '__main__' and '--sheet' in sys.argv:
    sheet = Image.new('RGB', (4 * 400, 3 * 270), 'white')
    for k in range(12):
        out = sys.argv[-1]
        cover(out, ['HARNESS', 'AGENT'], 150 + k)
        sheet.paste(Image.open(out).resize((390, 260)), (k % 4 * 400, k // 4 * 270))
    sheet.save(sys.argv[-1])
