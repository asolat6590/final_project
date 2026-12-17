"use client";

// Неподвижная часть зала: пол, стены, лампы, стеллажи, таблички, кассы, растения.
// Однотипные коробки рисуются одним InstancedMesh на материал — так зал стоит всего десяток вызовов отрисовки.

import { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import {
  CHECKOUTS,
  CHECKOUT_ZONE_X,
  COUNTER,
  HALF_D,
  HALF_W,
  HALL,
  PLANTS,
  RACK,
  SHELF_Y,
} from "./layout";
import { floorTexture, signTexture, softShadowTexture } from "./textures";
import { useInstancedMesh } from "./instancing";

const WOOD = "#d8bf98";
const WOOD_DARK = "#b48f66";
const PANEL = "#efe3cb";
const WALL = "#f1e6d2";
const SAGE = "#b9c8a5";

/** Набор коробок одним мешем. boxes: [{ p: [x,y,z], s: [sx,sy,sz], c: "#hex", r?: rotY }] */
export function BoxInstances({ boxes, basic = false }) {
  const geometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const material = useMemo(
    () => (basic ? new THREE.MeshBasicMaterial({ color: "#ffffff" }) : new THREE.MeshLambertMaterial({ color: "#ffffff" })),
    [basic]
  );
  const items = useMemo(() => boxes.map((b) => ({ ...b, ry: b.r ?? 0 })), [boxes]);
  const mesh = useInstancedMesh(geometry, material, items);
  return <primitive object={mesh} />;
}

function rackBoxes(aisle) {
  const L = RACK.x1 - RACK.x0;
  const cx = (RACK.x0 + RACK.x1) / 2;
  const z = aisle.z;
  const D = RACK.depth;
  const out = [];
  // Цоколь по категориям — цвет категории.
  for (const c of aisle.categories) {
    out.push({ p: [(c.x0 + c.x1) / 2, 0.08, z], s: [c.x1 - c.x0, 0.16, D + 0.02], c: c.color });
  }
  // Спинка, полки, крыша.
  out.push({ p: [cx, RACK.height / 2, z], s: [L, RACK.height, 0.04], c: PANEL });
  for (const y of SHELF_Y.slice(1)) out.push({ p: [cx, y - 0.015, z], s: [L, 0.03, D], c: WOOD });
  out.push({ p: [cx, RACK.height - 0.02, z], s: [L + 0.06, 0.04, D + 0.04], c: WOOD_DARK });
  // Стойки по краям и между местами.
  for (let k = 0; k <= aisle.slots; k++) {
    const x = RACK.x0 + k * aisle.slotW;
    const edge = k === 0 || k === aisle.slots;
    out.push({ p: [x, RACK.height / 2, z], s: [edge ? 0.06 : 0.025, RACK.height, D], c: edge ? WOOD_DARK : WOOD });
  }
  // Бортики полок спереди (на них ценники).
  for (const side of [1, -1]) {
    for (const y of SHELF_Y.slice(1)) out.push({ p: [cx, y - 0.04, z + side * (D / 2)], s: [L, 0.07, 0.015], c: "#f6eedf" });
  }
  return out;
}

function checkoutBoxes() {
  const out = [];
  for (const c of CHECKOUTS) {
    out.push({ p: [c.x, COUNTER.h / 2, c.z], s: [COUNTER.lx, COUNTER.h, COUNTER.lz], c: "#c8623e" });
    out.push({ p: [c.x, COUNTER.h + 0.015, c.z], s: [COUNTER.lx + 0.04, 0.03, COUNTER.lz + 0.04], c: WOOD });
    out.push({ p: [c.x - 0.2, COUNTER.h + 0.035, c.z], s: [1.1, 0.015, 0.42], c: "#3b3430" }); // лента
    out.push({ p: [c.x + 0.6, COUNTER.h + 0.12, c.z + 0.12], s: [0.36, 0.2, 0.3], c: "#4a403a" }); // касса
    out.push({ p: [c.x + 0.6, COUNTER.h + 0.36, c.z + 0.12], s: [0.05, 0.3, 0.05], c: "#4a403a" }); // стойка экрана
    out.push({ p: [c.x + 0.6, COUNTER.h + 0.55, c.z + 0.12], s: [0.04, 0.22, 0.32], c: "#2d2724" }); // экран (корпус)
    out.push({ p: [c.x + 0.578, COUNTER.h + 0.55, c.z + 0.12], s: [0.006, 0.17, 0.27], c: "#a9cbbd" }); // экран
    out.push({ p: [c.x + 0.6, COUNTER.h + 0.07, c.z - 0.2], s: [0.26, 0.04, 0.2], c: "#6d625a" }); // терминал
  }
  return out;
}

function shellBoxes() {
  const t = 0.2;
  const H = HALL.height;
  return [
    { p: [0, H / 2, -HALF_D - t / 2], s: [HALL.width + 2 * t, H, t], c: WALL },
    { p: [0, H / 2, HALF_D + t / 2], s: [HALL.width + 2 * t, H, t], c: WALL },
    { p: [-HALF_W - t / 2, H / 2, 0], s: [t, H, HALL.depth], c: WALL },
    { p: [HALF_W + t / 2, H / 2, 0], s: [t, H, HALL.depth], c: WALL },
    // Панели внизу стен (шалфей) и плинтус.
    { p: [0, 0.5, -HALF_D + 0.02], s: [HALL.width, 1, 0.04], c: SAGE },
    { p: [0, 0.5, HALF_D - 0.02], s: [HALL.width, 1, 0.04], c: SAGE },
    { p: [-HALF_W + 0.02, 0.5, -4.5], s: [0.04, 1, 5], c: SAGE },
    { p: [-HALF_W + 0.02, 0.5, 4.5], s: [0.04, 1, 5], c: SAGE },
    { p: [HALF_W - 0.02, 0.5, 0], s: [0.04, 1, HALL.depth], c: SAGE },
    { p: [0, 1.02, -HALF_D + 0.03], s: [HALL.width, 0.04, 0.06], c: WOOD },
    { p: [0, 1.02, HALF_D - 0.03], s: [HALL.width, 0.04, 0.06], c: WOOD },
    // Рама входа.
    { p: [-HALF_W + 0.04, 1.25, -1.35], s: [0.08, 2.5, 0.12], c: WOOD_DARK },
    { p: [-HALF_W + 0.04, 1.25, 1.35], s: [0.08, 2.5, 0.12], c: WOOD_DARK },
    { p: [-HALF_W + 0.04, 2.52, 0], s: [0.08, 0.1, 2.8], c: WOOD_DARK },
  ];
}

function plantBoxes() {
  return PLANTS.map((p) => ({ p: [p.x, 0.22, p.z], s: [0.5, 0.44, 0.5], c: "#c8623e" }));
}

function Plant({ x, z }) {
  const leaves = [
    [0, 0.85, 0, 0.32],
    [0.16, 1.05, 0.06, 0.24],
    [-0.14, 1.12, -0.05, 0.22],
    [0.02, 1.3, 0.1, 0.2],
  ];
  return (
    <group position={[x, 0, z]}>
      {leaves.map(([lx, ly, lz, r], i) => (
        <mesh key={i} position={[lx, ly - 0.25, lz]}>
          <icosahedronGeometry args={[r, 1]} />
          <meshLambertMaterial color={i % 2 ? "#6f8f58" : "#5d7d49"} flatShading />
        </mesh>
      ))}
    </group>
  );
}

function Sign({ texture, width, height, position, rotationY = 0 }) {
  return (
    <mesh position={position} rotation={[0, rotationY, 0]}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} transparent alphaTest={0.4} toneMapped={false} />
    </mesh>
  );
}

function Lamps() {
  const boxes = useMemo(() => {
    const out = [];
    for (const z of [-6.2, -3.2, 0, 3.2, 6.2]) {
      for (let x = -8.4; x <= 8.5; x += 2.8) {
        out.push({ p: [x, HALL.height - 0.03, z], s: [1.5, 0.04, 0.26], c: "#fff7e6" });
      }
    }
    return out;
  }, []);
  const frames = useMemo(() => boxes.map((b) => ({ p: [b.p[0], b.p[1] + 0.005, b.p[2]], s: [1.58, 0.035, 0.34], c: "#d9cdb8" })), [boxes]);
  return (
    <>
      <BoxInstances boxes={frames} />
      <BoxInstances boxes={boxes} basic />
    </>
  );
}

function Windows() {
  // Окна на северной стене — светлые панели без настоящего источника света.
  const boxes = [-7, -2.5, 2, 6.5].map((x) => ({ p: [x, 1.95, -HALF_D + 0.03], s: [2.6, 1.3, 0.02], c: "#fbf3df" }));
  const frames = [-7, -2.5, 2, 6.5].flatMap((x) => [
    { p: [x, 1.95, -HALF_D + 0.05], s: [2.7, 0.06, 0.04], c: WOOD },
    { p: [x, 1.28, -HALF_D + 0.05], s: [2.7, 0.06, 0.06], c: WOOD },
    { p: [x, 2.62, -HALF_D + 0.05], s: [2.7, 0.06, 0.04], c: WOOD },
    { p: [x, 1.95, -HALF_D + 0.05], s: [0.05, 1.36, 0.04], c: WOOD },
  ]);
  return (
    <>
      <BoxInstances boxes={boxes} basic />
      <BoxInstances boxes={frames} />
    </>
  );
}

export default function Hall({ layout }) {
  const gl = useThree((s) => s.gl);
  const floor = useMemo(() => floorTexture(gl, HALL.width, HALL.depth), [gl]);
  const shadow = useMemo(() => softShadowTexture(), []);

  const solid = useMemo(
    () => [...layout.aisles.flatMap(rackBoxes), ...checkoutBoxes(), ...shellBoxes(), ...plantBoxes()],
    [layout]
  );

  const signs = useMemo(() => {
    const out = [];
    for (const a of layout.aisles) {
      // Над рядом — табличка каждой категории (по её участку ряда), видна с обеих сторон.
      for (const c of a.categories) {
        const texture = signTexture(gl, { title: c.name, subtitle: `Ряд ${a.aisle}`, bg: c.color });
        const width = Math.min(3.4, c.x1 - c.x0 - 0.3);
        const xc = (c.x0 + c.x1) / 2;
        for (const side of [1, -1]) {
          out.push({ key: `${c.slug}${side}`, texture, width, height: width * (224 / 1024), position: [xc, 2.62, a.z + side * 0.012], rotationY: side > 0 ? 0 : Math.PI });
        }
      }
      // Торцы ряда: номер и категории — видно от входа и от касс.
      const names = a.categories.map((c) => c.name).join(" · ");
      const end = signTexture(gl, { title: `Ряд ${a.aisle}`, subtitle: names, bg: "#4b6340", h: 300 });
      out.push({ key: `end-w-${a.aisle}`, texture: end, width: 0.95, height: 0.95 * (300 / 1024) * (1024 / 1024), position: [RACK.x0 - 0.035, 2.12, a.z], rotationY: -Math.PI / 2 });
      out.push({ key: `end-e-${a.aisle}`, texture: end, width: 0.95, height: 0.95 * (300 / 1024), position: [RACK.x1 + 0.035, 2.12, a.z], rotationY: Math.PI / 2 });
    }
    const kassa = signTexture(gl, { title: "Касса", subtitle: "Оплата картой", bg: "#c8623e" });
    for (const c of CHECKOUTS) out.push({ key: `k${c.z}`, texture: kassa, width: 1.5, height: 1.5 * (224 / 1024), position: [c.x - 0.2, 2.55, c.z], rotationY: -Math.PI / 2 });
    const wallKassa = signTexture(gl, { title: "Касса", bg: "#c8623e", w: 1024, h: 260 });
    out.push({ key: "kwall", texture: wallKassa, width: 3, height: 3 * (260 / 1024), position: [HALF_W - 0.06, 2.45, -0.6], rotationY: -Math.PI / 2 });
    const enter = signTexture(gl, { title: "Bazaar3D", subtitle: "Добро пожаловать", bg: "#4b6340" });
    out.push({ key: "enter", texture: enter, width: 2.4, height: 2.4 * (224 / 1024), position: [-HALF_W + 0.09, 2.95, 0], rotationY: Math.PI / 2 });
    return out;
  }, [gl, layout]);

  // Тросы табличек над рядами.
  const wires = useMemo(
    () =>
      layout.aisles.flatMap((a) =>
        a.categories.flatMap((c) => {
          const w = Math.min(3.4, c.x1 - c.x0 - 0.3);
          const xc = (c.x0 + c.x1) / 2;
          return [-1, 1].map((k) => ({ p: [xc + (k * w) / 2.4, (2.62 + HALL.height) / 2 + 0.2, a.z], s: [0.012, HALL.height - 2.62 - 0.4 + 0.2, 0.012], c: "#8a7a6a" }));
        })
      ),
    [layout]
  );

  return (
    <group>
      {/* Пол и потолок */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[HALL.width, HALL.depth]} />
        <meshLambertMaterial map={floor} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, HALL.height, 0]}>
        <planeGeometry args={[HALL.width, HALL.depth]} />
        <meshLambertMaterial color="#f8f1e3" />
      </mesh>
      {/* Кассовая зона — коврик другого тона */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(CHECKOUT_ZONE_X + HALF_W) / 2, 0.004, -0.6]}>
        <planeGeometry args={[HALF_W - CHECKOUT_ZONE_X - 0.4, 9.4]} />
        <meshLambertMaterial color="#ecd7bf" />
      </mesh>
      {/* Коврик у входа */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-HALF_W + 0.9, 0.004, 0]}>
        <planeGeometry args={[1.4, 2.4]} />
        <meshLambertMaterial color="#9fb38c" />
      </mesh>
      {/* Двери входа (стекло) */}
      <mesh position={[-HALF_W + 0.02, 1.25, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[2.6, 2.45]} />
        <meshBasicMaterial color="#e6efe9" />
      </mesh>
      {/* Мягкие тени под стеллажами и кассами */}
      {layout.aisles.map((a) => (
        <mesh key={a.aisle} rotation={[-Math.PI / 2, 0, 0]} position={[(RACK.x0 + RACK.x1) / 2, 0.006, a.z]}>
          <planeGeometry args={[RACK.x1 - RACK.x0 + 0.9, RACK.depth + 0.9]} />
          <meshBasicMaterial map={shadow} transparent depthWrite={false} />
        </mesh>
      ))}

      <BoxInstances boxes={solid} />
      <BoxInstances boxes={wires} />
      <Lamps />
      <Windows />
      {PLANTS.map((p) => (
        <Plant key={`${p.x}${p.z}`} {...p} />
      ))}
      {signs.map(({ key, ...s }) => (
        <Sign key={key} {...s} />
      ))}
    </group>
  );
}
