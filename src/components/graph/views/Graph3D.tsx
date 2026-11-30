'use client'

import { useEffect, useState } from 'react'
import type { Repo } from '@/lib/schema'
import type { Graph3DMode, Graph3DSnapshot } from '@/lib/types'
import { EmptyState } from './three-common'
import { ThreeDStrata } from './Strata'
import { ThreeDGalaxies } from './Galaxies'
import { ThreeDCity } from './City'
import { ThreeDThumb } from './ThreeDThumb'

export type ThreeDMode = Graph3DMode

const MODES: { id: ThreeDMode; label: string; hint: string }[] = [
  { id: 'galaxies', label: 'Galaxies', hint: 'Repository clusters · links between symbols' },
  { id: 'strata',   label: 'Strata',   hint: 'Repos as planes · cross-repo rain' },
  { id: 'city',     label: 'City',     hint: 'Buildings = symbols · skybridges = cross-repo calls' },
]

export function Graph3D({
  graph, repos, loading,
}: {
  graph: Graph3DSnapshot | null
  repos: Repo[]
  loading: boolean
}) {
  const [sub, setSub] = useState<ThreeDMode>('galaxies')

  useEffect(() => {
    const stored = localStorage.getItem('gortex:3d') as ThreeDMode | null
    if (stored && MODES.some((m) => m.id === stored)) setSub(stored)
  }, [])

  const setMode = (mode: ThreeDMode) => {
    setSub(mode)
    localStorage.setItem('gortex:3d', mode)
  }

  const mode = MODES.find((m) => m.id === sub) ?? MODES[0]
  const scene = graph?.[sub]
  const count = scene?.groups.reduce((sum, group) => sum + group.points.length, 0) ?? 0

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div className="threeD-picker">
        <div className="threeD-picker-title">3D representation</div>
        <div className="threeD-picker-row">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`threeD-chip ${sub === m.id ? 'active' : ''}`}
              aria-pressed={sub === m.id}
              onClick={() => setMode(m.id)}
            >
              <ThreeDThumb mode={m.id} />
              <div className="threeD-chip-label">{m.label}</div>
            </button>
          ))}
        </div>
        <div className="threeD-picker-hint">{mode.hint}</div>
        {scene && <div className="threeD-picker-hint">{count.toLocaleString()} symbols · {scene.edges.length.toLocaleString()} links in preview</div>}
      </div>
      <div style={{ width: '100%', height: '100%' }}>
        {!graph || !count
          ? <EmptyState message={loading ? 'Loading 3D preview…' : 'No symbols in this preview.'} />
          : sub === 'strata' ? <ThreeDStrata graph={graph} repos={repos} />
          : sub === 'city' ? <ThreeDCity graph={graph} repos={repos} />
          : <ThreeDGalaxies graph={graph} repos={repos} />}
      </div>
    </div>
  )
}
