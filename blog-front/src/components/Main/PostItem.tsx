import React, { FunctionComponent } from 'react'
import styled from '@emotion/styled'
import { Link } from 'gatsby'
import { PostFrontmatterType } from 'types/PostItem.types'
import { GatsbyImage } from 'gatsby-plugin-image'
import { displayTitle } from 'utils/display'

// lead: 맨 위 큰 글 / wide·card: 그림 있는 글 / note: 그림 없이 색종이처럼
export type PostVariant = 'lead' | 'wide' | 'card' | 'note'

type PostItemProps = PostFrontmatterType & {
  link: string
  variant?: PostVariant
  views?: number // 배포 시점 통계 API 집계값. 없으면 표시하지 않음
  onClick?: () => void
}

const Title = styled.h3`
  font-size: 19px;
  font-weight: 700;
  line-height: 1.4;
  letter-spacing: -0.025em;

  span {
    background: linear-gradient(var(--marker), var(--marker)) no-repeat 0 88% / 0 0.5em;
    transition: background-size 0.25s;
  }
`

const Summary = styled.p`
  margin-top: 7px;
  font-size: 15px;
  line-height: 1.6;
  color: var(--soft);
`

const Meta = styled.small`
  display: block;
  margin-top: 10px;
  font-size: 13px;
  color: var(--soft);
  font-variant-numeric: tabular-nums;
`

const Picture = styled.div`
  overflow: hidden;
  aspect-ratio: 3 / 2;
  background: var(--wash);

  .gatsby-image-wrapper {
    display: block;
    width: 100%;
    height: 100%;
    transition: transform 0.35s;
  }
`

const Text = styled.div`
  padding-top: 15px;
`

const Wrapper = styled(Link)`
  display: block;

  &:hover h3 span {
    background-size: 100% 0.5em;
  }

  &:hover .gatsby-image-wrapper {
    transform: scale(1.025);
  }

  &[data-variant='wide'] h3 {
    font-size: 25px;
  }

  &[data-variant='wide'] ${Picture} {
    aspect-ratio: 16 / 9;
  }

  &[data-variant='lead'] {
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    align-items: end;

    ${Picture} {
      grid-row: 1;
      grid-column: 1 / 10;
    }

    ${Text} {
      position: relative;
      grid-row: 1;
      grid-column: 7 / 13;
      padding: 26px 0 0 28px;
      margin-bottom: -22px;
      background: var(--paper);
    }

    h3 {
      font-size: clamp(25px, 2.7vw, 37px);
      font-weight: 800;
      line-height: 1.24;
      letter-spacing: -0.04em;
    }
  }

  &[data-variant='note'] {
    min-height: 250px;
    padding: 22px 22px 20px;
    background: var(--note, var(--marker));
    color: var(--note-ink, var(--ink));
    transform: rotate(var(--tilt, 0deg));
    transition: transform 0.2s;

    &,
    ${Text} {
      display: flex;
      flex-direction: column;
    }

    ${Text} {
      flex: 1;
      padding: 0;
    }

    h3 {
      font-size: 23px;
      line-height: 1.32;
    }

    p,
    small {
      color: inherit;
    }

    small {
      margin-top: auto;
      padding-top: 20px;
    }

    &:hover {
      transform: rotate(0);
    }

    &:hover h3 span {
      background-size: 0 0;
    }
  }

  @media (max-width: 640px) {
    &[data-variant='lead'] {
      display: block;

      ${Text} {
        padding: 18px 0 0;
        margin: 0;
      }
    }

    &[data-variant='wide'] h3 {
      font-size: 21px;
    }

    &[data-variant='note'] {
      min-height: 0;
    }
  }
`

const PostItem: FunctionComponent<PostItemProps> = function ({
  title,
  date,
  categories,
  summary,
  thumbnail,
  link,
  variant = 'card',
  views,
  onClick,
}) {
  // 썸네일 이미지 데이터 추출 (null-safe)
  const image = thumbnail?.childImageSharp?.gatsbyImageData
  const shown: PostVariant = image ? variant : 'note'

  return (
    <Wrapper to={link} onClick={onClick} data-variant={shown}>
      {image && shown !== 'note' && (
        <Picture>
          <GatsbyImage image={image} alt="" loading={shown === 'lead' ? 'eager' : 'lazy'} />
        </Picture>
      )}
      <Text>
        <Title>
          <span>{displayTitle(title)}</span>
        </Title>
        <Summary>{summary}</Summary>
        <Meta>
          {categories.join(', ')} · {date.replace(/\.$/, '')}
          {typeof views === 'number' && ` · ${views.toLocaleString('ko-KR')}번 읽음`}
        </Meta>
      </Text>
    </Wrapper>
  )
}

export default PostItem
