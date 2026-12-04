import React, { FunctionComponent } from 'react'
import styled from '@emotion/styled'
import { GatsbyImage, IGatsbyImageData } from 'gatsby-plugin-image'
import PostHeadInfo, { PostHeadInfoProps } from 'components/Post/PostHeadInfo'

type PostHeadProps = PostHeadInfoProps & {
  thumbnail?: IGatsbyImageData
}

const Picture = styled.div`
  width: 100%;
  max-width: 1000px;
  margin: 44px auto 0;
  padding: 0 20px;

  .gatsby-image-wrapper {
    display: block;
    max-height: 560px;
    background: var(--wash);
  }
`

const PostHead: FunctionComponent<PostHeadProps> = function ({ thumbnail, ...info }) {
  return (
    <>
      <PostHeadInfo {...info} />
      {thumbnail && (
        <Picture>
          <GatsbyImage image={thumbnail} alt="" objectFit="cover" loading="eager" />
        </Picture>
      )}
    </>
  )
}

export default PostHead
