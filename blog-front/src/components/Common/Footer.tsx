import React, { FunctionComponent } from 'react'
import styled from '@emotion/styled'
import { Link } from 'gatsby'

const Wrapper = styled.footer`
  width: 100%;
  margin-top: auto;
  background: var(--ink);
  color: #ffffff;
`

const Inner = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 36px;
  max-width: var(--wrap);
  margin: 0 auto;
  padding: 64px var(--gutter) 40px;
`

const Message = styled.p`
  font-size: clamp(26px, 3.4vw, 42px);
  font-weight: 800;
  line-height: 1.25;
  letter-spacing: -0.035em;
`

const Side = styled.div`
  max-width: 340px;
  font-size: 14px;
  line-height: 1.7;
  color: #b4b7bc;

  nav {
    display: flex;
    gap: 18px;
    margin: 14px 0;
    color: #ffffff;
  }

  nav a:hover {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
`

const Footer: FunctionComponent = function () {
  return (
    <Wrapper>
      <Inner>
        <Message>
          오늘 몰랐던 말 하나,
          <br />
          알고 가면 됐습니다.
        </Message>
        <Side>
          <p>휴대폰 브라우저 메뉴에서 ‘홈 화면에 추가’를 누르면 앱처럼 열 수 있어요.</p>
          <nav aria-label="블로그 바로가기">
            <Link to="/stats/">블로그 통계</Link>
            <a href="/rss.xml" type="application/rss+xml">
              RSS 구독
            </a>
          </nav>
          <p>© 2024 Developer LIM.</p>
        </Side>
      </Inner>
    </Wrapper>
  )
}

export default Footer
