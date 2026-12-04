import { RefObject, useEffect, useRef, useState } from 'react'
import { PostListItemType } from 'types/PostItem.types'

export type useInfiniteScrollType = {
  sentinelRef: RefObject<HTMLDivElement>
  postList: PostListItemType[]
}

const NUMBER_OF_ITEMS_PER_PAGE = 10

// 목록 맨 아래의 빈 요소(sentinel)가 화면에 가까워지면 다음 10편을 붙인다
const useInfiniteScroll = function (
  posts: PostListItemType[],
  resetKey: string,
): useInfiniteScrollType {
  const sentinelRef = useRef<HTMLDivElement>(null)
  const [count, setCount] = useState<number>(1)
  const hasMore = count * NUMBER_OF_ITEMS_PER_PAGE < posts.length

  useEffect(() => setCount(1), [resetKey])

  useEffect(() => {
    if (!hasMore || sentinelRef.current === null) return undefined
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0].isIntersecting) setCount(value => value + 1)
      },
      { rootMargin: '500px 0px' },
    )
    observer.observe(sentinelRef.current)
    return () => observer.disconnect()
  }, [count, hasMore, resetKey])

  return { sentinelRef, postList: posts.slice(0, count * NUMBER_OF_ITEMS_PER_PAGE) }
}

export default useInfiniteScroll
