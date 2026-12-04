import React, { FunctionComponent } from 'react'
import styled from '@emotion/styled'
import { IGatsbyImageData } from 'gatsby-plugin-image'
import ProfileImage from 'components/Main/ProfileImage'

type IntroductionProps = {
  profileImage: IGatsbyImageData
}

const Wrapper = styled.section`
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 40px;
  width: 100%;
  max-width: var(--wrap);
  margin: 0 auto;
  padding: 48px var(--gutter) 64px;

  @media (max-width: 768px) {
    grid-template-columns: 1fr;
    padding: 24px var(--gutter) 40px;
  }
`

const Headline = styled.h1`
  font-size: clamp(42px, 8vw, 112px);
  font-weight: 800;
  line-height: 1.06;
  letter-spacing: -0.055em;

  span {
    display: block;
  }

  span + span {
    margin-left: 1.1em;
  }

  mark {
    background: linear-gradient(transparent 56%, var(--marker) 56%, var(--marker) 92%, transparent 92%);
    color: inherit;
  }

  @media (max-width: 768px) {
    span + span {
      margin-left: 0.5em;
    }
  }
`

const Lead = styled.p`
  max-width: 30em;
  margin-top: 30px;
  margin-left: 9px;
  font-size: 18px;
  line-height: 1.7;
  color: var(--soft);

  @media (max-width: 768px) {
    margin: 20px 0 0;
    font-size: 16px;
  }
`

const Photo = styled.figure`
  align-self: end;
  width: 176px;
  padding: 10px 10px 6px;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.18), 0 14px 30px -14px rgba(0, 0, 0, 0.35);
  transform: rotate(5deg) translateY(16px);

  figcaption {
    padding-top: 4px;
    font-family: var(--pen);
    font-size: 23px;
    text-align: center;
  }

  @media (max-width: 768px) {
    display: none;
  }
`

const Introduction: FunctionComponent<IntroductionProps> = ({ profileImage }) => {
  return (
    <Wrapper>
      <div>
        <Headline>
          <span>AI, 매일 하나씩</span>
          <span>
            <mark>뜯어봅니다.</mark>
          </span>
        </Headline>
        <Lead>
          에이전트, MCP, 하네스. 들어는 봤는데 설명하려면 막히는 말들을 하루 한 편, 쉬운 말로
          풀어 둡니다.
        </Lead>
      </div>
      <Photo>
        <ProfileImage profileImage={profileImage} />
        <figcaption>여기 주인장</figcaption>
      </Photo>
    </Wrapper>
  )
}

export default Introduction
