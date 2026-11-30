'use client'

import { create } from 'zustand'
import type { Activity } from './schema'

export type LiveState = {
  revision: number
  connected: boolean
  lastEvent: Activity | null
  checkedAt: string | null
  error: string | null
  refresh: (event?: Activity) => void
  connection: (connected: boolean) => void
  checked: (error?: string) => void
}

export const useLiveIndex = create<LiveState>((set) => ({
  revision: 0, connected: false, lastEvent: null, checkedAt: null, error: null,
  refresh: (event) => set(s => ({ revision: s.revision + 1, ...(event ? { lastEvent: event } : {}) })),
  connection: (connected) => set({ connected }),
  checked: (error) => set({ checkedAt: new Date().toISOString(), error: error ?? null }),
}))
