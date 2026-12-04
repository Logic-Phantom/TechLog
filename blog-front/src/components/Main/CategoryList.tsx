import React, { FunctionComponent, ReactNode } from 'react'
import styled from '@emotion/styled'
import { Link } from 'gatsby'
import { categoryKey } from 'utils/display'

type CategoryItemProps = {
  active: boolean
}

type GatsbyLinkProps = {
  children: ReactNode
  className?: string
  to: string
} & CategoryItemProps

export type CategoryListProps = {
  selectedCategory: string
  categoryList: {
    [key: string]: number
  }
}

const List = styled.nav`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 20px;
  margin-bottom: 34px;

  @media (max-width: 768px) {
    flex-wrap: nowrap;
    margin: 0 calc(var(--gutter) * -1) 24px;
    padding: 4px var(--gutter);
    overflow-x: auto;
    scrollbar-width: none;
  }
`

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const Item = styled(({ active, ...props }: GatsbyLinkProps) => (
  <Link {...props} />
))<CategoryItemProps>`
  flex-shrink: 0;
  font-size: 17px;
  font-weight: ${({ active }) => (active ? 800 : 500)};
  color: ${({ active }) => (active ? 'var(--ink)' : 'var(--soft)')};
  box-shadow: ${({ active }) => (active ? 'inset 0 -0.5em var(--marker)' : 'none')};

  &:hover {
    color: var(--ink);
  }

  sup {
    margin-left: 3px;
    font-size: 11px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }
`

const CategoryList: FunctionComponent<CategoryListProps> = function ({
  selectedCategory,
  categoryList,
}) {
  return (
    <List aria-label="주제로 골라 보기">
      {Object.entries(categoryList).map(([name, count]) => {
        const active = categoryKey(name) === categoryKey(selectedCategory)
        return (
          <Item
            to={name === 'All' ? '/' : `/?category=${encodeURIComponent(name)}`}
            active={active}
            key={name}
          >
            {name === 'All' ? '전부' : name}
            <sup>{count}</sup>
          </Item>
        )
      })}
    </List>
  )
}

export default CategoryList
