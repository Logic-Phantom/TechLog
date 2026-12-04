import React, { FunctionComponent } from 'react'
import styled from '@emotion/styled'

interface PostContentProps {
  html: string
  title: string
}

const MarkdownRenderer = styled.div`
  // Renderer Style
  display: flex;
  flex-direction: column;
  /* 넓은 화면에서는 내용 폭 768px 그대로, 그보다 좁으면 좌우 20px 여백을 두고 줄어든다 */
  width: 100%;
  max-width: 808px;
  padding-left: 20px;
  padding-right: 20px;
  margin: 0 auto;
  padding-top: 56px;

  line-height: 1.85;
  font-size: 17px;

  p {
    padding: 5px 0;
  }

  h1,
  h2,
  h3 {
    margin-bottom: 20px;
    font-weight: 800;
    line-height: 1.35;
    letter-spacing: -0.035em;
  }

  * + h1,
  * + h2 {
    margin-top: 64px;
  }

  hr + h1,
  hr + h2 {
    margin-top: 28px;
  }

  * + h3 {
    margin-top: 44px;
  }

  h1 {
    font-size: 32px;
  }

  h2 {
    font-size: 28px;
  }

  h3 {
    font-size: 21px;
  }

  h4 {
    margin: 28px 0 8px;
    font-size: 18px;
  }

  blockquote {
    margin: 28px 0;
    padding: 18px 22px;
    background: var(--wash);
    font-weight: 500;
  }

  ol,
  ul {
    margin-left: 22px;
    padding: 12px 0;
  }

  li > ol,
  li > ul {
    padding: 4px 0;
  }

  li + li {
    margin-top: 5px;
  }

  /* 구분선은 다음 큰 제목의 여백이 대신한다 */
  hr {
    height: 0;
    margin: 24px 0;
    border: 0;
  }

  a {
    color: var(--blue);
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  table {
    display: block;
    width: 100%;
    margin: 24px 0;
    overflow-x: auto;
    border-collapse: collapse;
    font-size: 15px;
    line-height: 1.6;
  }

  th,
  td {
    min-width: 110px;
    padding: 11px 14px 11px 0;
    border-bottom: 1px solid var(--line);
    text-align: left;
    vertical-align: top;
  }

  th {
    border-bottom: 2px solid var(--ink);
    font-weight: 700;
  }

  img {
    max-width: 100%;
  }

  :not(pre) > code[class*='language-'] {
    padding: 2px 6px;
    background: var(--wash);
    color: var(--ink);
    font-size: 0.88em;
    white-space: normal;
  }

  // Adjust Code Style
  pre[class*='language-'] {
    margin: 30px 0;
    padding: 20px;
    border-radius: 0;
    font-size: 14.5px;
    line-height: 1.65;

    ::-webkit-scrollbar-thumb {
      background: rgba(255, 255, 255, 0.5);
      border-radius: 3px;
    }
  }

  code[class*='language-'],
  pre[class*='language-'] {
    tab-size: 2;
  }

  // Markdown Responsive Design
  @media (max-width: 768px) {
    width: 100%;
    padding: 36px 20px 0 20px;
    line-height: 1.75;
    font-size: 16px;

    h1 {
      font-size: 23px;
    }

    h2 {
      font-size: 20px;
    }

    h3 {
      font-size: 17px;
    }

    img {
      width: 100%;
    }
  }
`

// 본문 첫 제목이 글 제목과 같으면 화면 위쪽 제목과 겹치므로 뺀다. 다르면 그대로 둔다
const plain = (text: string) =>
  text
    .replace(/<[^>]+>/g, '')
    .replace(/&[^;\s]+;/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
const dropSameHeading = (html: string, title: string) => {
  const match = html.match(/^\s*<h1[^>]*>([\s\S]*?)<\/h1>/)
  return match && plain(match[1]) === plain(title) ? html.slice(match[0].length) : html
}

const PostContent: FunctionComponent<PostContentProps> = function ({ html, title }) {
  return (
    <MarkdownRenderer dangerouslySetInnerHTML={{ __html: dropSameHeading(html, title) }} />
  )
}

export default PostContent