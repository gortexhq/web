import type { NodeKind } from '@/lib/types'
import type { Repo } from '@/lib/schema'

// Returns a map repo_prefix -> Repo for quick lookup during rendering.
export function reposByPrefix(repos: Repo[]): Map<string, Repo> {
  const m = new Map<string, Repo>()
  for (const r of repos) {
    const key = r.owner ? `${r.owner}/${r.id}` : r.id
    m.set(key, r)
    m.set(r.id, r)
  }
  return m
}

// Deterministic fallback colour derived from the repo prefix. Mirrors the
// server-side paletteFor() so UI-only callers (lone nodes with an unknown
// repo) stay consistent.
const FALLBACK_COLORS = [
  '#7aa2f7', '#9ece6a', '#bb9af7', '#f7768e', '#e0af68',
  '#73daca', '#ff9e64', '#7dcfff', '#b4f9f8', '#c0caf5',
]
export function fallbackRepoColor(prefix: string): string {
  let h = 0
  for (let i = 0; i < prefix.length; i++) h = (h * 31 + prefix.charCodeAt(i)) >>> 0
  return FALLBACK_COLORS[h % FALLBACK_COLORS.length]
}

export function repoColor(prefix: string, index: Map<string, Repo>): string {
  return index.get(prefix)?.color ?? fallbackRepoColor(prefix)
}

export function kindColorVar(k?: NodeKind | string): string {
  switch (k) {
    case 'function':  return 'var(--k-function)'
    case 'method':    return 'var(--k-method)'
    case 'type':      return 'var(--k-type)'
    case 'interface': return 'var(--k-interface)'
    case 'variable':  return 'var(--k-variable)'
    case 'contract':  return 'var(--k-contract)'
    case 'file':      return 'var(--fg-3)'
    default:          return 'var(--fg-2)'
  }
}
