'use client'

import { useMemo, useLayoutEffect, useRef } from 'react'
import { Canvas, type ThreeEvent } from '@react-three/fiber'
import { OrbitControls, Html } from '@react-three/drei'
import * as THREE from 'three'
import type { Graph3DSnapshot } from '@/lib/types'
import type { Repo } from '@/lib/schema'
import { LineSegs, TopLabels } from './three-common'
import { HOT_COLOR, topScenePoints, useScene3D, useSelectPreviewSymbol, type ScenePoint } from './scene3d'

const DISTRICT_W = 5
const DISTRICT_D = 5
const FOOTPRINT_FILL = 0.7

type Building = ScenePoint & { top: THREE.Vector3; size: THREE.Vector3 }

export function ThreeDCity({ graph, repos }: { graph: Graph3DSnapshot; repos: Repo[] }) {
  const select = useSelectPreviewSymbol()
  const scene = useScene3D(graph, 'city', repos)
  const { buildings, skybridges, topLabels } = useMemo(() => {
    const byPoint = new Map<ScenePoint, Building>()
    const buildings = scene.points.map(point => {
      const { x, y: h, z } = point.pos
      const b = {
        ...point,
        pos: new THREE.Vector3(x, h / 2, z),
        top: new THREE.Vector3(x, h + 0.02, z),
        size: new THREE.Vector3(DISTRICT_W / 6 * FOOTPRINT_FILL, h, DISTRICT_D / 5 * FOOTPRINT_FILL),
      }
      byPoint.set(point, b)
      return b
    })
    const pink = new THREE.Color(HOT_COLOR)
    const skybridges = scene.edges.flatMap(({ a, b }) => {
      const from = byPoint.get(a), to = byPoint.get(b)
      return from && to ? [{ a: from.top, b: to.top, color: pink }] : []
    })
    return { buildings, skybridges, topLabels: topScenePoints(buildings, 20) }
  }, [scene])

  const onBuildingClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    const building = e.instanceId === undefined ? undefined : buildings[e.instanceId]
    if (building) select(building)
  }

  return (
    <Canvas
      camera={{ position: [14, 10, 14], fov: 50 }}
      dpr={[1, 1.5]}
      frameloop="demand"
      style={{ width: '100%', height: '100%' }}
    >
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 14, 8]} intensity={0.9} />
      <directionalLight position={[-8, 6, -4]} intensity={0.25} />

      {/* ground */}
      <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[60, 60]} />
        <meshStandardMaterial color="#0f1116" roughness={1} />
      </mesh>

      {/* district tiles */}
      {scene.groups.map((d) => (
        <group key={d.repo} position={[d.origin.x, 0, d.origin.z]}>
          <mesh position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[DISTRICT_W, DISTRICT_D]} />
            <meshBasicMaterial color={d.color} transparent opacity={0.08} depthWrite={false} />
          </mesh>
        </group>
      ))}

      <BuildingInstances buildings={buildings} onClick={onBuildingClick} />

      <LineSegs segments={skybridges} opacity={0.75} />

      {/* district labels */}
      {scene.groups.map((d) => (
        <Html
          key={d.repo}
          position={[d.origin.x - DISTRICT_W / 2, 0.05, d.origin.z - DISTRICT_D / 2 - 0.15]}
          center={false}
          occlude={false}
          style={{ pointerEvents: 'none' }}
        >
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            background: 'var(--bg-1)', color: 'var(--fg-1)',
            border: `1px solid ${d.color}66`, borderRadius: 4,
            padding: '2px 8px',
            font: '10px JetBrains Mono, ui-monospace, monospace',
            whiteSpace: 'nowrap', opacity: 0.92,
          }}>
            <span style={{
              width: 6, height: 6, background: d.color, borderRadius: '50%',
            }} />
            {d.repo}
          </div>
        </Html>
      ))}

      <TopLabels
        items={topLabels.map((b) => ({
          id: b.node.id,
          name: b.node.name,
          pos: new THREE.Vector3(b.top.x, b.top.y + 0.18, b.top.z),
        }))}
      />

      <OrbitControls enablePan enableZoom enableRotate makeDefault target={[0, 1, 0]} />
    </Canvas>
  )
}

function BuildingInstances({
  buildings, onClick,
}: {
  buildings: Building[]
  onClick: (e: ThreeEvent<MouseEvent>) => void
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const pink = useMemo(() => new THREE.Color(HOT_COLOR), [])

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh || buildings.length === 0) return
    const dummy = new THREE.Object3D()
    buildings.forEach((b, i) => {
      dummy.position.copy(b.pos)
      dummy.scale.copy(b.size)
      dummy.rotation.set(0, 0, 0)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      mesh.setColorAt(i, b.hot ? pink : b.color)
    })
    mesh.count = buildings.length
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [buildings, pink])

  if (buildings.length === 0) return null
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, buildings.length]}
      onClick={onClick}
      castShadow={false}
      receiveShadow={false}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial
        roughness={0.6}
        metalness={0.05}
        transparent
        opacity={0.92}
      />
    </instancedMesh>
  )
}
