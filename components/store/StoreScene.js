"use client";

// Содержимое <Canvas>: свет, зал, товары, игрок, подсветка товаров.

import { forwardRef, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { HALL, RACK, nearestTarget } from "./layout";
import Hall from "./Hall";
import Products from "./Products";
import Player from "./Player";

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const edges = new THREE.EdgesGeometry(unitBox);

function Outline({ hitbox, color, pulse = false }) {
  const ref = useRef();
  const fill = useRef();
  const [cx, cy, cz] = hitbox.min.map((v, i) => (v + hitbox.max[i]) / 2);
  const [sx, sy, sz] = hitbox.min.map((v, i) => hitbox.max[i] - v + 0.02);
  useFrame(({ clock }) => {
    if (!pulse) return;
    const k = Math.sin(clock.elapsedTime * 5);
    if (ref.current) ref.current.material.opacity = 0.6 + k * 0.35;
    if (fill.current) fill.current.material.opacity = 0.16 + k * 0.1;
  });
  return (
    <group position={[cx, cy, cz]} scale={[sx, sy, sz]}>
      <lineSegments ref={ref} geometry={edges}>
        <lineBasicMaterial color={color} transparent opacity={0.95} toneMapped={false} />
      </lineSegments>
      <mesh ref={fill} geometry={unitBox} renderOrder={2}>
        <meshBasicMaterial color={color} transparent opacity={pulse ? 0.2 : 0.1} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Стрелка над рядом, указывающая на подсвеченный товар (видна издалека, поверх стеллажей). */
function Beacon({ x, z }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.position.y = 2.25 + Math.sin(clock.elapsedTime * 3) * 0.08;
    ref.current.rotation.y = clock.elapsedTime * 1.5;
  });
  return (
    <group ref={ref} position={[x, 2.25, z]}>
      <mesh rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.16, 0.34, 4]} />
        <meshBasicMaterial color="#c8623e" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.27, 0]}>
        <sphereGeometry args={[0.07, 12, 8]} />
        <meshBasicMaterial color="#eca45e" toneMapped={false} />
      </mesh>
    </group>
  );
}

// Шеврон «›», лежащий на полу и смотрящий вдоль +x.
const chevron = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.12, -0.16);
  s.lineTo(0.02, -0.16);
  s.lineTo(0.16, 0);
  s.lineTo(0.02, 0.16);
  s.lineTo(-0.12, 0.16);
  s.lineTo(0.02, 0);
  s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2); // на пол: форма в плоскости xz, «вперёд» = +x
  return g;
})();
const MAX_CHEVRONS = 80;
const STEP = 0.55;

/** Дорожка из стрелок на полу от игрока к ближайшему подсвеченному товару. Бегущая анимация. */
function Trail({ placements, playerRef }) {
  const ref = useRef(null);
  const route = useRef({ points: null, at: -1, from: null });
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }), []);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const player = playerRef.current?.position();
    if (!player || !placements.length) {
      mesh.count = 0;
      return;
    }
    const t = clock.elapsedTime;
    const r = route.current;
    // Путь пересчитываем не чаще 3 раз в секунду и только если игрок сдвинулся.
    if (t - r.at > 0.33 && (!r.from || Math.hypot(player.x - r.from.x, player.z - r.from.z) > 0.15 || !r.points)) {
      r.at = t;
      r.from = player;
      const best = nearestTarget(playerRef.current.grid(), player, placements);
      r.points = best && best.length > 0.8 ? [player, ...best.path] : null;
    }
    if (!r.points) {
      mesh.count = 0;
      return;
    }
    // Расставляем шевроны вдоль ломаной с бегущим сдвигом.
    const pts = [player, ...r.points.slice(1)];
    const phase = (t * 1.1) % STEP;
    let n = 0;
    let carried = 0.7 + phase; // первый шеврон — чуть впереди игрока
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    let walked = 0;
    for (let i = 1; i < pts.length && n < MAX_CHEVRONS; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 1e-3) continue;
      const dx = (b.x - a.x) / len;
      const dz = (b.z - a.z) / len;
      tmp.q.setFromAxisAngle(tmp.up, Math.atan2(-dz, dx));
      while (carried <= len && n < MAX_CHEVRONS) {
        const left = total - (walked + carried);
        const fade = Math.min(1, left / 0.8, (walked + carried) / 1.2);
        const k = 0.55 + 0.45 * Math.max(0, fade);
        tmp.m.compose(tmp.p.set(a.x + dx * carried, 0.014, a.z + dz * carried), tmp.q, tmp.s.set(k, 1, k));
        mesh.setMatrixAt(n++, tmp.m);
        carried += STEP;
      }
      carried -= len;
      walked += len;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[chevron, undefined, MAX_CHEVRONS]} count={0} frustumCulled={false} renderOrder={1}>
      <meshBasicMaterial color="#c8623e" transparent opacity={0.85} depthWrite={false} toneMapped={false} />
    </instancedMesh>
  );
}

/** /store?fps — открыть рендерер для замеров из консоли (window.__bzDebug). */
function Debug() {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("fps")) return;
    window.__bzDebug = { gl, scene, camera };
    return () => {
      delete window.__bzDebug;
    };
  }, [gl, scene, camera]);
  return null;
}

const StoreScene = forwardRef(function StoreScene({ layout, mode, active, events, aim, selected, highlightedIds }, playerRef) {
  const guidePlacements = useMemo(
    () => layout.placements.filter((pl) => highlightedIds.includes(pl.product.id)),
    [layout, highlightedIds]
  );
  const highlighted = useMemo(
    () => layout.hitboxes.filter((hb) => highlightedIds.includes(hb.placement.product.id)),
    [layout, highlightedIds]
  );

  return (
    <>
      <color attach="background" args={["#f4ead7"]} />
      <fog attach="fog" args={["#f4ead7", 14, 34]} />
      {/* Свет: небо/пол + одно «солнце» без теней. Лампы на потолке — просто светящиеся панели. */}
      <hemisphereLight args={["#fff8ec", "#d9c6a5", 1.55]} />
      <ambientLight intensity={0.35} color="#fff3e0" />
      <directionalLight position={[-6, HALL.height + 6, 4]} intensity={1.1} color="#fff1dc" />
      <directionalLight position={[8, 5, -6]} intensity={0.35} color="#f6e7d0" />

      <Hall layout={layout} />
      <Products layout={layout} />

      {aim && <Outline hitbox={aim} color="#eca45e" />}
      {selected && selected !== aim && <Outline hitbox={selected} color="#eca45e" />}
      {highlighted.map((hb) => (
        <Outline key={`h${hb.placement.product.id}${hb.side}`} hitbox={hb} color="#c8623e" pulse />
      ))}
      {[...new Set(highlighted.map((hb) => hb.placement))].map((pl) => (
        <Beacon key={pl.product.id} x={Math.min(RACK.x1 - 0.2, Math.max(RACK.x0 + 0.2, pl.xc))} z={pl.z} />
      ))}

      <Trail placements={guidePlacements} playerRef={playerRef} />
      <Debug />
      <Player ref={playerRef} layout={layout} mode={mode} active={active} events={events} />
    </>
  );
});

export default StoreScene;
