import { expect, test } from 'bun:test'
import { useLiveIndex } from '../src/lib/live-index.ts'

test('index invalidation preserves the last event and reports connection errors truthfully', () => {
  const initial = useLiveIndex.getState()
  useLiveIndex.setState({ revision: 0, connected: false, lastEvent: null, checkedAt: null, error: null })
  try {
    const event = { file_path: 'vibes-go/static/js/app.ts', kind: 'modified', timestamp: '2026-11-29T14:01:00Z',
      nodes_added: 1, nodes_removed: 0, edges_added: 0, edges_removed: 0, duration_ms: 18 }
    initial.refresh(event)
    expect(useLiveIndex.getState().revision).toBe(1)
    expect(useLiveIndex.getState().lastEvent).toEqual(event)
    initial.refresh()
    expect(useLiveIndex.getState().revision).toBe(2)
    expect(useLiveIndex.getState().lastEvent).toEqual(event)
    initial.connection(true)
    expect(useLiveIndex.getState().connected).toBe(true)
    initial.connection(false)
    initial.checked('offline')
    expect(useLiveIndex.getState().error).toBe('offline')
    initial.checked()
    expect(useLiveIndex.getState().error).toBeNull()
    expect(useLiveIndex.getState().checkedAt).not.toBeNull()
  } finally { useLiveIndex.setState(initial) }
})
