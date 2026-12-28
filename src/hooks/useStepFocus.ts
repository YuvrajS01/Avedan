import { useEffect, useRef } from 'react'

/**
 * Move focus to the new screen's heading when `step` changes, so keyboard and
 * screen-reader users are not left on a control that no longer exists.
 */
export function useStepFocus(step: string): void {
  const previous = useRef(step)
  useEffect(() => {
    if (previous.current === step) return
    previous.current = step
    const heading = document.querySelector<HTMLElement>('main h1')
    if (!heading) return
    heading.tabIndex = -1
    heading.focus({ preventScroll: true })
    if (window.scrollY > 0) window.scrollTo({ top: 0 })
  }, [step])
}
