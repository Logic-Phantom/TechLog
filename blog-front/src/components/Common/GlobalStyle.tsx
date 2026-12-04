import React, { FunctionComponent } from 'react'
import { Global, css } from '@emotion/react'

const defaultStyle = css`
  @import url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css');
  @import url('https://fonts.googleapis.com/css2?family=Nanum+Pen+Script&display=swap');

  :root {
    --ink: #17181a;
    --soft: #6a6d72;
    --line: #e3e4e6;
    --paper: #ffffff;
    --wash: #f3f4f5;
    --marker: #ffe24a;
    --blue: #2346f0;
    --sky: #dfe8ff;
    --pen: 'Nanum Pen Script', cursive;
    --wrap: 1320px;
    --gutter: 32px;
  }

  @media (max-width: 768px) {
    :root {
      --gutter: 20px;
    }
  }

  * {
    padding: 0;
    margin: 0;
    box-sizing: border-box;
  }

  html,
  body,
  #___gatsby {
    height: 100%;
  }

  /* 한글은 어절 단위로 줄바꿈하고, 긴 URL·영문 식별자만 필요할 때 끊는다 */
  body {
    background: var(--paper);
    color: var(--ink);
    font-family: 'Pretendard Variable', Pretendard, -apple-system, 'Apple SD Gothic Neo',
      'Malgun Gothic', sans-serif;
    word-break: keep-all;
    overflow-wrap: anywhere;
    -webkit-font-smoothing: antialiased;
  }

  button,
  input {
    font: inherit;
    color: inherit;
  }

  a,
  a:hover {
    color: inherit;
    text-decoration: none;
    cursor: pointer;
  }

  :focus-visible {
    outline: 2px solid var(--blue);
    outline-offset: 3px;
  }

  @media (prefers-reduced-motion: reduce) {
    * {
      transition: none !important;
    }
  }
`

const GlobalStyle: FunctionComponent = function () {
  return <Global styles={defaultStyle} />
}

export default GlobalStyle
