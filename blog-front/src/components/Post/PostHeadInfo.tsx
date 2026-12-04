import React, { FunctionComponent } from 'react'
import styled from '@emotion/styled'
import { Link } from 'gatsby'
import ViewCounter from 'components/Post/ViewCounter'
import { displayTitle } from 'utils/display'

export type PostHeadInfoProps = {
  title: string
  summary: string
  date: string
  categories: string[]
  path?: string
  views?: number
}

const Wrapper = styled.div`
  width: 100%;
  max-width: 1000px;
  margin: 0 auto;
  padding: 48px 20px 0;

  @media (max-width: 768px) {
    padding-top: 20px;
  }
`

const Title = styled.h1`
  max-width: 17em;
  font-size: clamp(30px, 5vw, 56px);
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: -0.045em;
`

const Summary = styled.p`
  margin-top: 18px;
  font-size: 19px;
  line-height: 1.6;
  color: var(--soft);

  @media (max-width: 768px) {
    font-size: 17px;
  }
`

const Meta = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-top: 22px;
  font-size: 15px;

  a {
    font-weight: 700;
    box-shadow: inset 0 -0.5em var(--marker);
  }
`

const PostHeadInfo: FunctionComponent<PostHeadInfoProps> = function ({
  title,
  summary,
  date,
  categories,
  path,
  views,
}) {
  return (
    <Wrapper>
      <Title>{displayTitle(title)}</Title>
      <Summary>{summary}</Summary>
      <Meta>
        {categories.map(name => (
          <Link to={`/?category=${encodeURIComponent(name)}`} key={name}>
            {name}
          </Link>
        ))}
        <span>{date.replace(/\.$/, '')}</span>
        {path && <ViewCounter path={path} fallbackViews={views} />}
      </Meta>
    </Wrapper>
  )
}

export default PostHeadInfo
