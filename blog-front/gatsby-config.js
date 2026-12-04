module.exports = {
  pathPrefix: `/`,  // GitHub Pages를 위한 path prefix 설정
  siteMetadata: {
    title: `Forest_LIM`,
    description: `에이전트, MCP, 하네스까지. AI 기술을 하루 한 편 쉬운 말로 풀어 두는 블로그`,
    author: `LIM`,
    siteUrl: 'https://logic-phantom.github.io', // 배포 후 변경 예정
  },
  plugins: [
    {
      // /sitemap-index.xml → /sitemap-0.xml. 게시일은 수정일이 아니므로 lastmod 는 넣지 않는다
      resolve: 'gatsby-plugin-sitemap',
      options: {
        excludes: ['/info/'], // 내용 없는 내부 테스트 페이지
      },
    },
    {
      // /rss.xml + <link rel="alternate" type="application/rss+xml"> 자동 삽입
      resolve: 'gatsby-plugin-feed',
      options: {
        query: `
          {
            site {
              siteMetadata {
                title
                description
                siteUrl
                site_url: siteUrl
              }
            }
          }
        `,
        feeds: [
          {
            serialize: ({ query: { site, allMarkdownRemark } }) => {
              const siteUrl = site.siteMetadata.siteUrl.replace(/\/$/, '');
              return allMarkdownRemark.nodes.map(node => {
                const url = `${siteUrl}${encodeURI(node.fields.slug)}`;
                const thumb = node.frontmatter.thumbnail;
                return {
                  title: node.frontmatter.title,
                  description: node.frontmatter.summary,
                  date: node.frontmatter.date,
                  url,
                  guid: url,
                  categories: node.frontmatter.categories || [],
                  enclosure:
                    thumb && thumb.publicURL
                      ? {
                          url: `${siteUrl}${encodeURI(thumb.publicURL)}`,
                          size: thumb.size,
                          type: thumb.internal && thumb.internal.mediaType,
                        }
                      : undefined,
                };
              });
            },
            query: `
              {
                allMarkdownRemark(
                  sort: [{frontmatter: {date: DESC}}, {frontmatter: {title: ASC}}]
                  limit: 50
                ) {
                  nodes {
                    fields {
                      slug
                    }
                    frontmatter {
                      title
                      summary
                      date
                      categories
                      thumbnail {
                        publicURL
                        size
                        internal {
                          mediaType
                        }
                      }
                    }
                  }
                }
              }
            `,
            output: '/rss.xml',
            title: 'Forest_LIM Tech Blog RSS',
          },
        ],
      },
    },
    'gatsby-plugin-styled-components',
    {
      resolve: 'gatsby-plugin-canonical-urls',
      options: {
        siteUrl: 'https://logic-phantom.github.io',
        stripQueryString: true,
      },
    },
    {
      resolve: `gatsby-plugin-manifest`,
      options: {
        name: `Forest_LIM Tech Blog`,
        short_name: `Forest_LIM`,
        description: `에이전트, MCP, 하네스까지. AI 기술을 하루 한 편 쉬운 말로 풀어 두는 블로그`,
        start_url: `/`,
        background_color: `#ffffff`,
        theme_color: `#17181a`,
        display: `standalone`,
        icon: `contents/forestLim.png`,
        icons: [
          {
            src: `contents/forestLim.png`,
            sizes: `192x192`,
            type: `image/png`,
            purpose: `any maskable`,
          },
          {
            src: `contents/forestLim.png`,
            sizes: `512x512`,
            type: `image/png`,
            purpose: `any maskable`,
          },
        ],
        cache_busting_mode: 'none',
        crossOrigin: `use-credentials`,
      },
    },
    {
      resolve: `gatsby-plugin-offline`,
      options: {
        workboxConfig: {
          runtimeCaching: [
            {
              urlPattern: /(\.js$|\.css$|static\/)/,
              handler: `CacheFirst`,
            },
            {
              urlPattern: /^https?:.*\/page-data\/.*\.json/,
              handler: `NetworkFirst`,
            },
            {
              urlPattern: /^https?:.*\.(png|jpg|jpeg|webp|svg|gif|tiff)/,
              handler: `CacheFirst`,
            },
          ],
        },
      },
    },
    {
      resolve: `gatsby-source-filesystem`,
      options: {
        name: `contents`,
        path: `${__dirname}/contents`,
      },
    },
    {
      resolve: `gatsby-source-filesystem`,
      options: {
        name: `images`,
        path: `${__dirname}/static`,
      },
    },
    {
      resolve: 'gatsby-plugin-typescript',
      options: {
        isTSX: true,
        allExtensions: true,
      },
    },
    `gatsby-plugin-emotion`,
    `gatsby-plugin-react-helmet`,
    `gatsby-plugin-sharp`,
    {
      resolve: `gatsby-plugin-sharp`,
      options: {
        defaults: {
          formats: ['auto', 'webp'],
          quality: 100,
          placeholder: 'blurred',
        }
      }
    },
    `gatsby-transformer-sharp`,
    `gatsby-plugin-image`,
    {
      resolve: `gatsby-transformer-remark`,
      options: {
        plugins: [
          {
            resolve: 'gatsby-remark-smartypants',
            options: {
              dashes: 'oldschool',
            },
          },
          {
            resolve: 'gatsby-remark-prismjs',
            options: {
              classPrefix: 'language-',
            },
          },
          {
            resolve: 'gatsby-remark-images',
            options: {
              maxWidth: 768,
              quality: 100,
              withWebp: true,
            },
          },
          {
            resolve: 'gatsby-remark-copy-linked-files',
            options: {},
          },
          {
            resolve: 'gatsby-remark-external-links',
            options: {
              target: '_blank',
              rel: 'nofollow',
            },
          },
        ],
      },
    },
  ],
};