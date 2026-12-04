// 예전 글 제목의 앞 이모지와 '완벽 가이드'는 화면에서만 뺀다.
// (frontmatter 와 <title> 은 그대로 둔다. Utterances 댓글이 <title> 로 연결되어 있어 바꾸면 끊긴다)
export const displayTitle = (title: string): string =>
  title
    .replace(/^[^\p{L}\p{N}@#[("'“‘<.:]+/u, '')
    .replace(/\s*완벽 가이드(?=:|$)/, '')
    .trim() || title

// 'Web' / 'web' 처럼 대소문자만 다른 카테고리를 하나로 본다
export const categoryKey = (category: string): string => category.trim().toLowerCase()
