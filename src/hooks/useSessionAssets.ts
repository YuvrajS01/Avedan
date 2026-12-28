import { useEffect, useRef, type RefObject } from 'react'
import type { ProcessedAsset } from '../domain/jobs/result'
import type { LoadedPhoto } from '../features/photo/processPhoto'
import { releaseSessionAssets } from '../utils/session'

/**
 * Release image data as soon as it is replaced or the view unmounts.
 * Returns a ref that turns false on unmount, so work that finishes late can
 * discard its output instead of leaking it.
 */
export function useSessionAssets(
  loaded: LoadedPhoto | null,
  result: ProcessedAsset | null,
): RefObject<boolean> {
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => () => releaseSessionAssets({ loaded }), [loaded])
  useEffect(() => () => releaseSessionAssets({ result }), [result])
  return mounted
}
