import React, { CSSProperties, FunctionComponent } from 'react'
import styled from '@emotion/styled'
import PostItem, { PostVariant } from 'components/Main/PostItem'
import { PostListItemType } from 'types/PostItem.types'
import useInfiniteScroll, { useInfiniteScrollType } from 'hooks/useInfiniteScroll'

type PostListProps = {
  posts: PostListItemType[] // 이미 카테고리·검색으로 걸러진 목록
  resetKey: string // 바뀌면 첫 묶음부터 다시 보여준다
  viewsBySlug?: Record<string, number>
}

// 10편이 한 묶음(무한 스크롤 한 번 분량). 6칸 격자를 매 줄 다르게 나눈다
const PATTERN: { span: number; variant: PostVariant; drop?: number }[] = [
  { span: 6, variant: 'lead' },
  { span: 3, variant: 'card' },
  { span: 3, variant: 'card', drop: 64 },
  { span: 2, variant: 'note' },
  { span: 4, variant: 'wide' },
  { span: 2, variant: 'card', drop: 30 },
  { span: 2, variant: 'card' },
  { span: 2, variant: 'note', drop: 48 },
  { span: 4, variant: 'wide' },
  { span: 2, variant: 'card', drop: 72 },
]

// 색종이 색은 돌아가며 쓴다 [바탕, 글자, 기울기]
const NOTES = [
  ['var(--marker)', 'var(--ink)', '-1deg'],
  ['var(--ink)', '#ffffff', '0.8deg'],
  ['var(--sky)', 'var(--ink)', '0.6deg'],
  ['var(--blue)', '#ffffff', '-0.8deg'],
]

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  align-items: start;
  gap: 60px 28px;

  @media (max-width: 640px) {
    grid-template-columns: minmax(0, 1fr);
    gap: 42px;
  }
`

const Cell = styled.div`
  grid-column: span var(--span);
  margin-top: var(--drop);

  @media (max-width: 900px) {
    grid-column: span var(--span-narrow);
    margin-top: 0;
  }

  @media (max-width: 640px) {
    grid-column: auto;
  }
`

const Empty = styled.p`
  padding: 40px 0 120px;
  font-size: 20px;
  line-height: 1.6;
`

const PostList: FunctionComponent<PostListProps> = function ({
  posts,
  resetKey,
  viewsBySlug = {},
}) {
  const { sentinelRef, postList }: useInfiniteScrollType = useInfiniteScroll(posts, resetKey)

  if (posts.length === 0)
    return <Empty>아직 그 이야기는 없네요. 다른 말로 찾아보거나 주제를 바꿔 보세요.</Empty>

  return (
    <>
      <Grid>
        {postList.map(({ node: { id, fields: { slug }, frontmatter } }, index) => {
          const place = index % PATTERN.length
          const { span, variant, drop = 0 } = PATTERN[place]
          const noteIndex = Math.floor(index / PATTERN.length) * 2 + (place > 5 ? 1 : 0)
          const [note, noteInk, tilt] = NOTES[noteIndex % NOTES.length]
          const vars = {
            '--span': span,
            '--span-narrow': span === 6 ? 6 : 3,
            '--drop': `${drop}px`,
            '--note': note,
            '--note-ink': noteInk,
            '--tilt': tilt,
          } as CSSProperties
          return (
            <Cell key={id} style={vars}>
              <PostItem {...frontmatter} variant={variant} link={slug} views={viewsBySlug[slug]} />
            </Cell>
          )
        })}
      </Grid>
      <div ref={sentinelRef} aria-hidden="true" style={{ height: 1 }} />
    </>
  )
}

export default PostList
