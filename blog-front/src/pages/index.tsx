import React, { FunctionComponent, useEffect, useMemo, useState } from 'react'
import styled from '@emotion/styled'
import { graphql } from 'gatsby'
import { IGatsbyImageData } from 'gatsby-plugin-image'
import queryString from 'query-string'
import Template from 'components/Common/Template'
import ScrollToTop from 'components/Common/ScrollToTop'
import CategoryList, { CategoryListProps } from 'components/Main/CategoryList'
import Introduction from 'components/Main/Introduction'
import PostList from 'components/Main/PostList'
import Sidebar from 'components/Main/Sidebar'
import { PostListItemType } from 'types/PostItem.types'
import { categoryKey } from 'utils/display'
import { buildViewsBySlug, rankByViews, SiteStatsType, toKst } from 'utils/stats'

// AI 주제를 앞에 두고, 나머지는 글이 많은 순
const PINNED = ['ai', 'agent', 'mcp', 'harness', 'llm', 'rag', 'ai tool', 'ai design']
const pinRank = (name: string) => {
  const rank = PINNED.indexOf(categoryKey(name))
  return rank === -1 ? PINNED.length : rank
}

const Layout = styled.main`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 280px;
  gap: 40px 64px;
  width: 100%;
  max-width: var(--wrap);
  margin: 0 auto;
  padding: 0 var(--gutter) 120px;

  @media (max-width: 1080px) {
    grid-template-columns: minmax(0, 1fr);

    /* 좁은 화면에서는 검색과 추천을 글 목록보다 먼저 보여준다 */
    > aside {
      order: -1;
    }
  }
`

type IndexPageProps = {
  location: {
    search: string
  }
  data: {
    site: {
      siteMetadata: {
        title: string
        description: string
        siteUrl: string
      }
    }
    allMarkdownRemark: {
      edges: PostListItemType[]
    }
    file: {
      childImageSharp: {
        gatsbyImageData: IGatsbyImageData
      }
      publicURL: string
    }
    siteStats: SiteStatsType | null
  }
}

const IndexPage: FunctionComponent<IndexPageProps> = function ({
  location: { search },
  data: {
    site: {
      siteMetadata: { title, description, siteUrl },
    },
    allMarkdownRemark: { edges },
    file: {
      childImageSharp: { gatsbyImageData },
      publicURL,
    },
    siteStats,
  },
}) {
  // 미리 만든 HTML에는 주소의 ?category 가 없으므로, 화면이 뜬 뒤에 읽는다
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [query, setQuery] = useState('')

  useEffect(() => {
    const { category } = queryString.parse(search)
    setSelectedCategory(typeof category === 'string' && category ? category : 'All')
  }, [search])

  const categoryList = useMemo(() => {
    const merged: Record<string, { name: string; count: number }> = {}
    edges.forEach(({ node: { frontmatter: { categories } } }) =>
      categories.forEach(name => {
        const key = categoryKey(name)
        if (!merged[key]) merged[key] = { name, count: 0 }
        // 'web' 보다 'Web' 처럼 대문자로 시작하는 표기를 보여준다
        if (/^[A-Z]/.test(name)) merged[key].name = name
        merged[key].count++
      }),
    )
    // 글이 한두 편뿐인 옛 분류는 접어 둔다 (검색으로는 찾을 수 있다)
    return Object.values(merged)
      .filter(
        ({ name, count }) =>
          count >= 3 ||
          pinRank(name) < PINNED.length ||
          categoryKey(name) === categoryKey(selectedCategory),
      )
      .sort((a, b) => pinRank(a.name) - pinRank(b.name) || b.count - a.count)
      .reduce<CategoryListProps['categoryList']>(
        (list, { name, count }) => ({ ...list, [name]: count }),
        { All: edges.length },
      )
  }, [edges, selectedCategory])

  const posts = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return edges.filter(({ node: { frontmatter: { title: name, summary, categories } } }) => {
      if (
        selectedCategory !== 'All' &&
        !categories.some(item => categoryKey(item) === categoryKey(selectedCategory))
      )
        return false
      const text = `${name} ${summary} ${categories.join(' ')}`.toLowerCase()
      return words.every(word => text.includes(word))
    })
  }, [edges, selectedCategory, query])

  // 인기 글은 실제 조회수 데이터가 있을 때만 (최신 글로 대체하지 않음)
  const viewsBySlug = useMemo(() => buildViewsBySlug(siteStats, edges), [])
  const popularPosts = useMemo(() => rankByViews(edges, viewsBySlug, 5), [])

  return (
    <Template
      title={title}
      description={description}
      url={`${siteUrl.replace(/\/$/, '')}/`}
      image={publicURL}
    >
      <Introduction profileImage={gatsbyImageData} />
      <Layout>
        <div>
          <CategoryList selectedCategory={selectedCategory} categoryList={categoryList} />
          <PostList
            posts={posts}
            resetKey={`${selectedCategory}|${query}`}
            viewsBySlug={viewsBySlug}
          />
        </div>
        <Sidebar
          posts={edges}
          popular={popularPosts}
          generatedAt={
            siteStats && siteStats.generatedAt
              ? toKst(siteStats.generatedAt).slice(0, 10).replace(/-/g, '.')
              : null
          }
          query={query}
          onQuery={setQuery}
        />
      </Layout>
      <ScrollToTop />
    </Template>
  )
}

export default IndexPage

export const getPostList = graphql`
  query getPostList {
    site {
      siteMetadata {
        title
        description
        siteUrl
      }
    }
    allMarkdownRemark(
      sort: [{frontmatter: {date: DESC}}, {frontmatter: {title: ASC}}]
    ) {
      edges {
        node {
          id
          fields {
            slug
          }
          frontmatter {
            title
            summary
            date(formatString: "YYYY.MM.DD.")
            categories
            thumbnail {
              childImageSharp {
                gatsbyImageData(width: 900)
              }
            }
          }
        }
      }
    }
    file(name: { eq: "profile-image" }) {
      childImageSharp {
        gatsbyImageData(width: 320, height: 320)
      }
      publicURL
    }
    siteStats {
      available
      generatedAt
      posts {
        path
        views
      }
    }
  }
`;
