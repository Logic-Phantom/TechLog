import React, { useState, useEffect } from 'react'
import styled from '@emotion/styled'

const ScrollToTopButton = styled.button`
  position: fixed;
  right: 28px;
  bottom: 28px;
  z-index: 10;
  width: 48px;
  height: 48px;
  border: 0;
  background: var(--marker);
  color: var(--ink);
  font-size: 20px;
  cursor: pointer;
  opacity: 0;
  visibility: hidden;
  transform: rotate(-4deg) translateY(12px);
  transition: opacity 0.2s, transform 0.2s;

  &.visible {
    opacity: 1;
    visibility: visible;
    transform: rotate(-4deg);
  }

  &:hover {
    transform: rotate(0);
  }

  @media (max-width: 768px) {
    right: 18px;
    bottom: 18px;
  }
`

interface ScrollToTopProps {
  showBelow?: number
}

const ScrollToTop: React.FC<ScrollToTopProps> = ({ showBelow = 400 }) => {
  const [show, setShow] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > showBelow) {
        setShow(true)
      } else {
        setShow(false)
      }
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [showBelow])

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    })
  }

  return (
    <ScrollToTopButton 
      onClick={scrollToTop}
      className={show ? 'visible' : ''}
      aria-label="맨 위로 이동"
    >
      ↑
    </ScrollToTopButton>
  )
}

export default ScrollToTop
