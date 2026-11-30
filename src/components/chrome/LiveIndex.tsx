'use client'

import { useEffect } from 'react'
import { api } from '@/lib/api'
import type { Activity } from '@/lib/schema'
import { useLiveIndex } from '@/lib/live-index'

// One connection per app, not per hook. SSE delivers edits; activity checks
// catch missed/reconnect events; periodic invalidation bounds staleness even
// when the live endpoint or browser event stream is unavailable.
export function LiveIndex() {
  useEffect(() => {
    let stopped = false
    let busy = false
    let pending: ReturnType<typeof setTimeout> | undefined
    let lastActivity = ''
    let latestEvent: Activity | undefined
    let lastRefresh = Date.now()
    const state = () => useLiveIndex.getState()
    const invalidate = () => {
      if (pending) return
      pending = setTimeout(() => { pending = undefined; if (!stopped) { state().refresh(latestEvent); lastRefresh = Date.now() } }, 400)
    }
    const stream = api.subscribeEvents(event => {
      if (stopped) return
      latestEvent = event
      lastActivity = event.timestamp
      invalidate()
    })
    stream.onopen = () => { if (!stopped) { state().connection(true); invalidate() } }
    stream.onerror = () => { if (!stopped) state().connection(false) }
    const check = async () => {
      if (stopped || busy || document.hidden) return
      busy = true
      try {
        const recent = (await api.activity(1)).events[0]
        if (stopped) return
        state().checked()
        if (recent && recent.timestamp !== lastActivity) {
          lastActivity = recent.timestamp
          latestEvent = recent
          invalidate()
        } else if (Date.now() - lastRefresh >= 30000) invalidate()
      } catch (error) {
        if (!stopped) state().checked(error instanceof Error ? error.message : String(error))
      } finally { busy = false }
    }
    void check()
    const timer = setInterval(() => { void check() }, 10000)
    const visible = () => { if (!document.hidden) { invalidate(); void check() } }
    document.addEventListener('visibilitychange', visible)
    return () => {
      stopped = true; clearInterval(timer); if (pending) clearTimeout(pending)
      stream.close(); state().connection(false)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [])
  return null
}
