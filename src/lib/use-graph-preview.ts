'use client'

import { useEffect, useState } from 'react'
import { api } from './api'
import { useLiveIndex } from './live-index'
import type { ConstellationSnapshot, Graph3DSnapshot } from './types'

// Keep one in-memory snapshot per preview type for instant return navigation. The HTTP ETag
// cache handles revalidation across reloads without persisting graph data here.
type Cache<T> = { last?: { query: string; snapshot: T } }
const constellationCache: Cache<ConstellationSnapshot> = {}
const graph3DCache: Cache<Graph3DSnapshot> = {}

export function useConstellation(query: string, enabled: boolean) {
  return useGraphPreview(api.constellation, constellationCache, query, enabled)
}

export function useGraph3D(query: string, enabled: boolean) {
  return useGraphPreview(api.graph3D, graph3DCache, query, enabled)
}

function useGraphPreview<T extends { stale: boolean }>(
  fetchPreview: (query: string, signal: AbortSignal) => Promise<T>,
  cache: Cache<T>,
  query: string,
  enabled: boolean,
) {
  const [data, setData] = useState<T | null>(() => cache.last?.query === query ? cache.last.snapshot : null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    let running = false
    let dirty = true
    let retry = false
    const run = async () => {
      if (running || controller.signal.aborted) return
      running = true
      setLoading(true)
      dirty = false
      try {
        const snapshot = await fetchPreview(query, controller.signal)
        if (controller.signal.aborted) return
        cache.last = { query, snapshot }
        setData(snapshot)
        setError(null)
        retry = snapshot.stale
      } catch (e) {
        if (controller.signal.aborted) return
        setError(e instanceof Error ? e.message : String(e))
        retry = true
      } finally {
        running = false
        if (!controller.signal.aborted) {
          setLoading(false)
          if (dirty || retry) queue(dirty ? 300 : 3000)
        }
      }
    }
    const queue = (delay: number) => {
      if (timer !== undefined) clearTimeout(timer)
      timer = setTimeout(() => { timer = undefined; void run() }, delay)
    }
    // Coalesce graph events without aborting a useful in-flight build on
    // every edit. Only a scope change or leaving the view cancels that work.
    const unsubscribe = useLiveIndex.subscribe((next, old) => {
      if (next.revision === old.revision) return
      dirty = true
      if (!running && timer === undefined) queue(300)
    })
    if (cache.last?.query === query) setData(cache.last.snapshot)
    setLoading(true)
    setError(null)
    void run()
    return () => {
      unsubscribe()
      controller.abort()
      if (timer !== undefined) clearTimeout(timer)
    }
  }, [fetchPreview, cache, query, enabled])

  return { data, loading, error }
}
