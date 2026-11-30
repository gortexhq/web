'use client'

import { useEffect, useMemo, useState } from 'react'
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls, Html } from '@react-three/drei'
import * as THREE from 'three'
import { useInspector } from '@/lib/inspector'
import type { ConstellationSnapshot, ConstellationNode } from '@/lib/types'
import type { Repo } from '@/lib/schema'
import {
  EmptyState, LineSegs, PointsCloud, RaycastThreshold, TopLabels,
  normalizeCssColor, type LineSeg,
} from './three-common'

const WORLD_W = 22
const WORLD_H = 13
// Orthographic → point sizes are pixels. size(deg) = BASE + K·log2(deg+1).
const POINT_PX_BASE = 3.5
const POINT_PX_K = 2.2
const HOVER_RING_WORLD = 0.22
const HOT_COLOR = '#f7768e'
const PICK_THRESHOLD = 0.09
const TOP_LABEL_COUNT = 32

type CNode = {
  pos: THREE.Vector3
  color: THREE.Color
  repo: string
  degree: number
  hot: boolean
  id: string
  node: ConstellationNode
}

export function GraphConstellation({
  graph, repos,
}: {
  graph: ConstellationSnapshot | null
  repos: Repo[]
}) {
  const setSym = useInspector((s) => s.setSym)
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)

  const { coolNodes, hotNodes, edges, allNodes, neighborsByIdx, topLabels } = useMemo(() => {
    const empty = {
      coolNodes: [] as CNode[],
      hotNodes: [] as CNode[],
      edges: [] as LineSeg[],
      allNodes: [] as CNode[],
      neighborsByIdx: new Map<number, Set<number>>(),
      topLabels: [] as CNode[],
    }
    if (!graph) return empty

    const repoColorByPrefix = new Map<string, string>()
    for (const r of repos) {
      repoColorByPrefix.set(r.id, normalizeCssColor(r.color))
      if (r.owner) repoColorByPrefix.set(`${r.owner}/${r.id}`, normalizeCssColor(r.color))
    }

    const maxDeg = Math.max(1, ...graph.nodes.map(n => n.degree))
    const hotThreshold = Math.max(8, maxDeg * 0.6)
    const allNodes: CNode[] = graph.nodes.map(n => {
      const prefix = n.repo_prefix || ''
      const repoKey = repoColorByPrefix.has(prefix) ? prefix : (prefix.split('/').pop() ?? prefix)
      return {
        pos: new THREE.Vector3(n.x / 1000, n.y / 1000, 0),
        color: new THREE.Color(repoColorByPrefix.get(repoKey) ?? '#9ece6a'),
        repo: repoKey,
        degree: n.degree,
        hot: n.degree >= hotThreshold,
        id: n.id,
        node: n,
      }
    })
    const coolNodes: CNode[] = []
    const hotNodes: CNode[] = []
    for (const n of allNodes) (n.hot ? hotNodes : coolNodes).push(n)

    const pink = new THREE.Color(HOT_COLOR)
    const neighborsByIdx = new Map<number, Set<number>>()
    const edges: LineSeg[] = []
    for (const [from, to, cross] of graph.edges) {
      const a = allNodes[from], b = allNodes[to]
      if (!a || !b) continue
      edges.push({ a: a.pos, b: b.pos, color: cross ? pink : a.color })
      if (!neighborsByIdx.has(from)) neighborsByIdx.set(from, new Set())
      if (!neighborsByIdx.has(to)) neighborsByIdx.set(to, new Set())
      neighborsByIdx.get(from)!.add(to)
      neighborsByIdx.get(to)!.add(from)
    }

    const topLabels = [...allNodes]
      .sort((a, b) => b.degree - a.degree)
      .slice(0, TOP_LABEL_COUNT)
    return { coolNodes, hotNodes, edges, allNodes, neighborsByIdx, topLabels }
  }, [graph, repos])

  const pick = (list: CNode[]) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    const idx = e.index
    if (idx === undefined) return
    const n = list[idx]
    if (!n) return
    setSym({
      id: n.node.id,
      kind: n.node.kind,
      name: n.node.name,
      repo: n.repo,
      file: n.node.file_path ?? '',
      sig: '', callers: 0, callees: 0, community: '', caveats: [],
    })
  }

  const onHover = (list: CNode[]) => (e: ThreeEvent<PointerEvent>) => {
    const idx = e.index
    if (idx === undefined) return
    const n = list[idx]
    if (!n) return
    const globalIdx = allNodes.indexOf(n)
    setHoveredIdx(globalIdx)
  }
  const onHoverOut = () => setHoveredIdx(null)

  const hovered = hoveredIdx !== null ? allNodes[hoveredIdx] : null
  const highlightEdges = useMemo<LineSeg[]>(() => {
    if (hoveredIdx === null || !allNodes[hoveredIdx]) return []
    const nbrs = neighborsByIdx.get(hoveredIdx)
    if (!nbrs || nbrs.size === 0) return []
    const src = allNodes[hoveredIdx]
    const white = new THREE.Color('#ffffff')
    return Array.from(nbrs).map((j) => ({ a: src.pos, b: allNodes[j].pos, color: white }))
  }, [hoveredIdx, neighborsByIdx, allNodes])

  if (!graph || allNodes.length === 0) {
    return <EmptyState message="No graph data — run `gortex index .` to populate." />
  }

  return (
    <Canvas
      orthographic
      camera={{ position: [0, 0, 10], zoom: 1, near: 0.1, far: 100 }}
      dpr={[1, 2]}
      style={{ width: '100%', height: '100%' }}
      onPointerMissed={onHoverOut}
    >
      <FitConstellation />
      <RaycastThreshold threshold={PICK_THRESHOLD} />

      <LineSegs segments={edges} opacity={0.25} />
      {highlightEdges.length > 0 && (
        <LineSegs segments={highlightEdges} opacity={0.9} />
      )}

      <PointsCloud
        nodes={coolNodes}
        sizes={(i) => sizeForDegree(coolNodes[i].degree)}
        sizeAttenuation={false}
        onClick={pick(coolNodes)}
      />
      <PointsCloud
        nodes={hotNodes}
        sizes={(i) => sizeForDegree(hotNodes[i].degree)}
        sizeAttenuation={false}
        onClick={pick(hotNodes)}
        forceColor={HOT_COLOR}
      />

      {/* Invisible hover probes: two points meshes reused from the visible
          ones but with a larger pick radius by setting raycast threshold.
          We instead re-attach pointer handlers to the same clouds — here
          we render transparent duplicates for dedicated hover events. */}
      <HoverLayer nodes={coolNodes} onHover={onHover(coolNodes)} onOut={onHoverOut} />
      <HoverLayer nodes={hotNodes}  onHover={onHover(hotNodes)}  onOut={onHoverOut} />

      {hovered && (
        <>
          <mesh position={hovered.pos}>
            <ringGeometry args={[HOVER_RING_WORLD * 0.9, HOVER_RING_WORLD * 1.15, 24]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.85} />
          </mesh>
          <Html
            position={[hovered.pos.x, hovered.pos.y + HOVER_RING_WORLD * 1.6, 0]}
            center
            occlude={false}
            style={{ pointerEvents: 'none' }}
          >
            <div style={{
              background: 'var(--bg-1)', color: 'var(--fg-1)',
              border: `1px solid ${cssColor(hovered.color)}`,
              borderRadius: 4, padding: '3px 8px',
              font: '11px JetBrains Mono, ui-monospace, monospace',
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
            }}>
              <div>{hovered.node.name}</div>
              <div style={{ color: 'var(--fg-3)', fontSize: 9.5, marginTop: 1 }}>
                {hovered.node.kind} · {hovered.repo} · deg {hovered.degree}
              </div>
            </div>
          </Html>
        </>
      )}

      <TopLabels
        items={topLabels.map((n) => ({
          id: n.id,
          name: n.node.name,
          pos: new THREE.Vector3(n.pos.x, n.pos.y + sizeForDegreeWorld(n.degree), 0),
        }))}
      />

      <OrbitControls
        makeDefault
        enableRotate={false}
        enablePan
        enableZoom
        mouseButtons={{
          LEFT: THREE.MOUSE.PAN,
          MIDDLE: THREE.MOUSE.DOLLY,
          RIGHT: THREE.MOUSE.PAN,
        }}
        touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN }}
        zoomSpeed={1.1}
        panSpeed={1.2}
      />
    </Canvas>
  )
}

function FitConstellation() {
  const { camera, size } = useThree()
  useEffect(() => {
    if (!(camera instanceof THREE.OrthographicCamera)) return
    camera.zoom = 0.9 * Math.min(size.width / WORLD_W, size.height / WORLD_H)
    camera.updateProjectionMatrix()
  }, [camera, size.width, size.height])
  return null
}

function HoverLayer({
  nodes, onHover, onOut,
}: {
  nodes: CNode[]
  onHover: (e: ThreeEvent<PointerEvent>) => void
  onOut: () => void
}) {
  // Re-emits pointer events from a transparent points mesh co-located with
  // the visible cloud. Separate from PointsCloud so click handlers on
  // visible clouds stay focused on selection.
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry()
    if (nodes.length === 0) return g
    const positions = new Float32Array(nodes.length * 3)
    nodes.forEach((n, i) => {
      positions[i * 3] = n.pos.x
      positions[i * 3 + 1] = n.pos.y
      positions[i * 3 + 2] = n.pos.z
    })
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    return g
  }, [nodes])

  if (nodes.length === 0) return null
  return (
    <points onPointerMove={onHover} onPointerOut={onOut}>
      <primitive object={geom} attach="geometry" />
      <pointsMaterial size={0.2} sizeAttenuation transparent opacity={0} depthWrite={false} />
    </points>
  )
}

function cssColor(c: THREE.Color): string {
  return `#${c.getHexString()}`
}

function sizeForDegree(deg: number): number {
  return POINT_PX_BASE + POINT_PX_K * Math.log2(deg + 1)
}

// Approximate vertical offset in world units so labels sit just above the
// hub's visible radius instead of overlapping the dot.
function sizeForDegreeWorld(deg: number): number {
  return 0.06 + 0.025 * Math.log2(deg + 1)
}
