'use client'

import { useEffect, useMemo } from 'react'
import { Canvas, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls, Html } from '@react-three/drei'
import * as THREE from 'three'
import type { Graph3DSnapshot } from '@/lib/types'
import type { Repo } from '@/lib/schema'
import { LineSegs, PointsCloud, RaycastThreshold, TopLabels, type LineSeg } from './three-common'
import { ACCENT_COLOR, CALL, HOT_COLOR, topScenePoints, useScene3D, useSelectPreviewSymbol, type ScenePoint } from './scene3d'

const PLANE_X = 12
const PLANE_Z = 6
const POINT_SIZE_BASE = 0.07
const POINT_SIZE_K = 0.03
const PICK_THRESHOLD = 0.1

export function ThreeDStrata({ graph, repos }: { graph: Graph3DSnapshot; repos: Repo[] }) {
  const select = useSelectPreviewSymbol()
  const scene = useScene3D(graph, 'strata', repos)
  const { coolNodes, hotNodes, hotEdges, coldEdges, topLabels } = useMemo(() => {
    const pink = new THREE.Color(HOT_COLOR)
    const accent = new THREE.Color(ACCENT_COLOR)
    const hotEdges: LineSeg[] = [], coldEdges: LineSeg[] = []
    for (const { a, b, flags } of scene.edges) {
      const call = (flags & CALL) !== 0
      ;(call ? hotEdges : coldEdges).push({ a: a.pos, b: b.pos, color: call ? pink : accent })
    }
    return { hotEdges, coldEdges, coolNodes: scene.points.filter(p => !p.hot), hotNodes: scene.points.filter(p => p.hot), topLabels: topScenePoints(scene.points, 24) }
  }, [scene])
  const planeEdgesGeom = useMemo(() => {
    const plane = new THREE.PlaneGeometry(PLANE_X, PLANE_Z).rotateX(-Math.PI / 2)
    const edges = new THREE.EdgesGeometry(plane)
    plane.dispose()
    return edges
  }, [])
  useEffect(() => () => planeEdgesGeom.dispose(), [planeEdgesGeom])
  const pick = (list: ScenePoint[]) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    const point = e.index === undefined ? undefined : list[e.index]
    if (point) select(point)
  }

  return (
    <Canvas
      camera={{ position: [11, 3, 14], fov: 55 }}
      dpr={[1, 1.5]}
      frameloop="demand"
      style={{ width: '100%', height: '100%' }}
    >
      <RaycastThreshold threshold={PICK_THRESHOLD} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[6, 10, 8]} intensity={0.4} />

      {scene.groups.map(({ repo, origin: { y }, color }) => (
        <group key={repo}>
          <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[PLANE_X, PLANE_Z]} />
            <meshBasicMaterial
              color={color} transparent opacity={0.07}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          <lineSegments position={[0, y, 0]}>
            <primitive object={planeEdgesGeom} attach="geometry" />
            <lineBasicMaterial color={color} transparent opacity={0.5} />
          </lineSegments>
        </group>
      ))}

      <LineSegs segments={coldEdges} opacity={0.28} />
      <LineSegs segments={hotEdges} opacity={0.85} />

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

      {scene.groups.map(({ repo, details, origin: { y }, color }) => (
        <Html
          key={repo}
          position={[PLANE_X / 2 + 0.4, y, -PLANE_Z / 2 + 0.1]}
          center={false}
          occlude={false}
          style={{ pointerEvents: 'none' }}
        >
          <div style={{
            display: 'inline-flex', flexDirection: 'column', gap: 1,
            background: 'var(--bg-1)', color: 'var(--fg-1)',
            border: `1px solid ${color}66`, borderRadius: 4,
            padding: '3px 8px',
            font: '10px JetBrains Mono, ui-monospace, monospace',
            whiteSpace: 'nowrap', opacity: 0.92,
            transform: 'translate(0, -50%)',
          }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{
                width: 6, height: 6, background: color, borderRadius: '50%',
              }} />
              {repo}
            </div>
            <div style={{ color: 'var(--fg-3)', fontSize: 9 }}>
              {details ? `${details.nodes.toLocaleString()} · ${details.lang}` : ''}
            </div>
          </div>
        </Html>
      ))}

      <TopLabels
        items={topLabels.map((n) => ({
          id: n.node.id,
          name: n.node.name,
          pos: new THREE.Vector3(n.pos.x, n.pos.y + 0.1 + sizeForDegree(n.node.degree), n.pos.z),
        }))}
      />

      <OrbitControls enablePan enableZoom enableRotate makeDefault />
    </Canvas>
  )
}

function sizeForDegree(deg: number): number {
  return POINT_SIZE_BASE + POINT_SIZE_K * Math.log2(deg + 1)
}
