import React, { FunctionComponent } from 'react'
import styled from '@emotion/styled'
import { Link } from 'gatsby'

const Bar = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  max-width: var(--wrap);
  margin: 0 auto;
  padding: 26px var(--gutter);

  @media (max-width: 768px) {
    padding: 18px var(--gutter);
  }
`

const Logo = styled(Link)`
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.02em;
`

const Nav = styled.nav`
  display: flex;
  gap: 24px;
  font-size: 15px;
  font-weight: 500;

  a:hover {
    box-shadow: inset 0 -0.55em var(--marker);
  }

  @media (max-width: 480px) {
    gap: 16px;
    font-size: 14px;
  }
`

const Header: FunctionComponent = function () {
  return (
    <Bar>
      <Logo to="/">Forest_LIM</Logo>
      <Nav aria-label="바깥 링크">
        <a href="https://github.com/Logic-Phantom" target="_blank" rel="noopener noreferrer">
          GitHub
        </a>
      </Nav>
    </Bar>
  )
}

export default Header
