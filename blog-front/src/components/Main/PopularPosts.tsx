import React, { FunctionComponent } from 'react'
import styled from '@emotion/styled'
import { Link } from 'gatsby'
import { PostListItemType } from 'types/PostItem.types'
import { displayTitle } from 'utils/display'

type PopularPostsProps = {
  items: { post: PostListItemType; views: number }[]
  generatedAt?: string | null
}

const Heading = styled.h2`
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.03em;
`

const List = styled.ol`
  margin-top: 16px;
  list-style: none;
`

const Row = styled(Link)`
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr);
  align-items: start;
  padding: 11px 0;

  b {
    font-family: var(--pen);
    font-size: 44px;
    font-weight: 400;
    line-height: 0.8;
    color: var(--blue);
  }

  strong {
    display: -webkit-box;
    overflow: hidden;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    font-size: 15px;
    font-weight: 600;
    line-height: 1.45;
  }

  small {
    font-size: 13px;
    color: var(--soft);
    font-variant-numeric: tabular-nums;
  }

  &:hover strong {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
`

const More = styled(Link)`
  display: inline-block;
  margin-top: 10px;
  font-size: 13px;
  color: var(--soft);
  text-decoration: underline;
  text-underline-offset: 4px;
`

// 실제 조회수 데이터가 있을 때만 렌더링 (없으면 섹션 자체를 숨김)
const PopularPosts: FunctionComponent<PopularPostsProps> = function ({ items, generatedAt }) {
  if (items.length === 0) return null

  return (
    <section aria-labelledby="popular-posts-heading">
      <Heading id="popular-posts-heading">다들 이걸 읽었어요</Heading>
      <List>
        {items.map(({ post: { node }, views }, index) => (
          <li key={node.id}>
            <Row to={node.fields.slug}>
              <b>{index + 1}</b>
              <div>
                <strong>{displayTitle(node.frontmatter.title)}</strong>
                <small>{views.toLocaleString('ko-KR')}번 읽음</small>
              </div>
            </Row>
          </li>
        ))}
      </List>
      {generatedAt && <More to="/stats/">{generatedAt} 집계, 전체 보기</More>}
    </section>
  )
}

export default PopularPosts
