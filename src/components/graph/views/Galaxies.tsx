'use client'

import { useMemo } from 'react'
import { Canvas, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls, Html } from '@react-three/drei'
import * as THREE from 'three'
import type { Graph3DSnapshot } from '@/lib/types'
import type { Repo } from '@/lib/schema'
import { LineSegs, PointsCloud, RaycastThreshold, TopLabels } from './three-common'
import { ACCENT_COLOR, CALL, CROSS_REPO, HOT_COLOR, topScenePoints, useScene3D, useSelectPreviewSymbol, type ScenePoint } from './scene3d'

const GALAXY_RADIUS = 2.2
const POINT_SIZE_BASE = 0.05
const POINT_SIZE_K = 0.025
const PICK_THRESHOLD = 0.09

export function ThreeDGalaxies({ graph, repos }: { graph: Graph3DSnapshot; repos: Repo[] }) {
  const select = useSelectPreviewSymbol()
  const scene = useScene3D(graph, 'galaxies', repos)
  const { coolNodes, hotNodes, edges, topLabels } = useMemo(() => {
    const pink = new THREE.Color(HOT_COLOR)
    const accent = new THREE.Color(ACCENT_COLOR)
    return {
      coolNodes: scene.points.filter(p => !p.hot),
      hotNodes: scene.points.filter(p => p.hot),
      edges: scene.edges.map(({ a, b, flags }) => ({
        a: a.pos, b: b.pos,
        color: (flags & (CROSS_REPO | CALL)) === (CROSS_REPO | CALL) ? pink : a.repo === b.repo ? a.color : accent,
      })),
      topLabels: topScenePoints(scene.points, 20),
    }
  }, [scene])
  const pick = (list: ScenePoint[]) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    const point = e.index === undefined ? undefined : list[e.index]
    if (point) select(point)
  }

  return (
    <Canvas
      camera={{ position: [0, 4.5, 14], fov: 55 }}
      dpr={[1, 1.5]}
      frameloop="demand"
      style={{ width: '100%', height: '100%' }}
    >
      <RaycastThreshold threshold={PICK_THRESHOLD} />
      <ambientLight intensity={0.6} />

      {scene.groups.map((g) => (
        <mesh key={g.repo} position={g.origin}>
          <sphereGeometry args={[GALAXY_RADIUS * 1.1, 24, 24]} />
          <meshBasicMaterial
            color={g.color} transparent opacity={0.045}
            depthWrite={false}
          />
        </mesh>
      ))}

      <LineSegs segments={edges} opacity={0.45} />
      <PointsCloud
        nodes={coolNodes}
        sizes={(i) => sizeForDegree(coolNodes[i].node.degree)}
        onClick={pick(coolNodes)}
      />
      <PointsCloud
        nodes={hotNodes}
        sizes={(i) => sizeForDegree(hotNodes[i].node.degree)}
        onClick={pick(hotNodes)}
        forceColor={HOT_COLOR}
      />

      {scene.groups.map((g) => (
        <Html
          key={g.repo}
          position={[g.origin.x, g.origin.y + GALAXY_RADIUS + 0.35, g.origin.z]}
          center
          occlude={false}
          style={{ pointerEvents: 'none' }}
        >
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            background: 'var(--bg-1)', color: 'var(--fg-1)',
            border: `1px solid ${g.color}80`, borderRadius: 9,
            padding: '2px 8px',
            font: '10px JetBrains Mono, ui-monospace, monospace',
            whiteSpace: 'nowrap', opacity: 0.9,
          }}>
            <span style={{
              width: 6, height: 6, background: g.color, borderRadius: '50%',
            }} />
            {g.repo}
          </div>
        </Html>
      ))}

      <TopLabels
        items={topLabels.map((n) => ({
          id: n.node.id,
          name: n.node.name,
          pos: new THREE.Vector3(n.pos.x, n.pos.y + 0.12 + sizeForDegree(n.node.degree), n.pos.z),
        }))}
      />

      <OrbitControls enablePan enableZoom enableRotate makeDefault />
    </Canvas>
  )
}

function sizeForDegree(deg: number): number {
  return POINT_SIZE_BASE + POINT_SIZE_K * Math.log2(deg + 1)
}
