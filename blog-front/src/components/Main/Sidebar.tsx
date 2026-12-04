import React, { FunctionComponent, useMemo } from 'react'
import styled from '@emotion/styled'
import { Link, navigate } from 'gatsby'
import PopularPosts from 'components/Main/PopularPosts'
import { PostListItemType } from 'types/PostItem.types'

type SidebarProps = {
  posts: PostListItemType[]
  popular: { post: PostListItemType; views: number }[]
  generatedAt: string | null
  query: string
  onQuery: (value: string) => void
}

// 처음 온 사람에게 권하는 기본 글. 글이 지워지면 목록에서 알아서 빠진다
const STARTERS = [
  { slug: '/llm_story/', label: 'LLM이 뭔지부터' },
  { slug: '/mcp/', label: 'MCP, 이름만 들어봤다면' },
  { slug: '/agentic-web/', label: 'AI가 웹을 대신 쓴다는 것' },
  { slug: '/web-llm-guide/', label: '브라우저에서 도는 AI' },
]

const Aside = styled.aside`
  display: flex;
  flex-direction: column;
  gap: 46px;

  @media (min-width: 1081px) {
    position: sticky;
    top: 32px;
    align-self: start;
  }

  @media (max-width: 1080px) {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 36px 40px;
  }

  /* 휴대폰에서는 글이 먼저 보이게 검색과 처음이면 이것부터만 남긴다 */
  @media (max-width: 640px) {
    grid-template-columns: minmax(0, 1fr);

    > section[aria-labelledby='popular-posts-heading'] {
      display: none;
    }
  }
`

const Tools = styled.div`
  input {
    width: 100%;
    padding: 8px 0 10px;
    border: 0;
    border-bottom: 2px solid var(--ink);
    border-radius: 0;
    background: transparent;
    font-size: 18px;
  }

  input::placeholder {
    color: var(--soft);
  }

  input:focus {
    outline: 0;
    border-color: var(--blue);
  }

  button {
    margin-top: 16px;
    border: 0;
    background: none;
    font-family: var(--pen);
    font-size: 25px;
    color: var(--blue);
    cursor: pointer;
  }

  button:hover {
    text-decoration: underline wavy 1.5px;
    text-underline-offset: 5px;
  }
`

const Start = styled.section`
  padding: 22px 22px 20px;
  background: var(--sky);
  transform: rotate(-1.2deg);

  h2 {
    font-family: var(--pen);
    font-size: 29px;
    font-weight: 400;
    line-height: 1;
  }

  ul {
    margin-top: 14px;
    list-style: none;
  }

  li + li {
    margin-top: 9px;
  }

  a {
    font-size: 15px;
    font-weight: 600;
  }

  a:hover {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
`

const Sidebar: FunctionComponent<SidebarProps> = function ({
  posts,
  popular,
  generatedAt,
  query,
  onQuery,
}) {
  const starters = useMemo(() => {
    const slugs = new Set(posts.map(({ node }) => node.fields.slug))
    return STARTERS.filter(({ slug }) => slugs.has(slug))
  }, [posts])

  const openRandom = () => {
    const { node } = posts[Math.floor(Math.random() * posts.length)]
    const go = navigate as unknown as (to: string) => void
    go(node.fields.slug)
  }

  return (
    <Aside>
      <Tools>
        <input
          type="search"
          value={query}
          onChange={event => onQuery(event.target.value)}
          placeholder="궁금한 말 찾기"
          aria-label="글 검색"
        />
        <button type="button" onClick={openRandom}>
          고르기 귀찮으면 아무거나 →
        </button>
      </Tools>

      {starters.length > 0 && (
        <Start aria-labelledby="start-heading">
          <h2 id="start-heading">처음이면 이것부터</h2>
          <ul>
            {starters.map(({ slug, label }) => (
              <li key={slug}>
                <Link to={slug}>{label}</Link>
              </li>
            ))}
          </ul>
        </Start>
      )}

      <PopularPosts items={popular} generatedAt={generatedAt} />
    </Aside>
  )
}

export default Sidebar
