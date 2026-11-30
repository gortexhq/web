import { useMemo } from 'react'
import * as THREE from 'three'
import { useInspector } from '@/lib/inspector'
import type { Graph3DMode, Graph3DSnapshot, GraphPreviewNode } from '@/lib/types'
import type { Repo } from '@/lib/schema'
import { fallbackRepoColor } from './layout'
import { normalizeCssColor } from './three-common'

export const CROSS_REPO = 1
export const CALL = 2
export const HOT_COLOR = '#f7768e'
export const ACCENT_COLOR = '#9ece6a'

export type ScenePoint = {
  pos: THREE.Vector3
  color: THREE.Color
  hot: boolean
  repo: string
  node: GraphPreviewNode
}

// Decode only the selected scene. The server has already picked and placed
// all points and edges; the browser just prepares Three.js render objects.
export function useScene3D(graph: Graph3DSnapshot, mode: Graph3DMode, repos: Repo[]) {
  return useMemo(() => {
    const info = new Map(repos.map(r => [r.owner ? `${r.owner}/${r.id}` : r.id, r]))
    const scene = graph[mode]
    const byIndex = new Map<number, ScenePoint>()
    const groups = scene.groups.map(({ repo, origin, points }) => {
      const details = info.get(repo)
      const color = normalizeCssColor(details?.color ?? fallbackRepoColor(repo))
      const threeColor = new THREE.Color(color)
      return {
        repo, details, color,
        origin: new THREE.Vector3(...origin).multiplyScalar(0.001),
        points: points.map(([idx, x, y, z, hot]) => {
          const point = {
            pos: new THREE.Vector3(x / 1000, y / 1000, z / 1000),
            color: threeColor, hot: hot === 1, repo, node: graph.nodes[idx],
          }
          byIndex.set(idx, point)
          return point
        }),
      }
    })
    const edges = scene.edges.flatMap(([from, to, flags]) => {
      const a = byIndex.get(from)
      const b = byIndex.get(to)
      return a && b ? [{ a, b, flags }] : []
    })
    const points = groups.flatMap(g => g.points)
    return { groups, edges, points }
  }, [graph, mode, repos])
}

export function topScenePoints<T extends { node: GraphPreviewNode }>(points: T[], limit: number): T[] {
  return [...points].sort((a, b) => b.node.degree - a.node.degree).slice(0, limit)
}

export function useSelectPreviewSymbol() {
  const setSym = useInspector(s => s.setSym)
  return ({ node }: { node: GraphPreviewNode }) => setSym({
    id: node.id, kind: node.kind, name: node.name,
    repo: node.repo_prefix ?? '', file: node.file_path ?? '',
    sig: '', callers: 0, callees: 0, community: '', caveats: [],
  })
}
