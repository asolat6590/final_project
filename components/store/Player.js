"use client";

// Игрок: камера на высоте глаз, плавная ходьба с разгоном и торможением, столкновения,
// прицел по товарам. Два режима:
//  • "lock"  — компьютер: WASD/стрелки + мышь через PointerLockControls;
//  • "free"  — телефон (и компьютер без захвата мыши): тап по полу = идти туда, свайп = поворот головы.

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { PointerLockControls } from "@react-three/drei";
import {
  CHECKOUT_ZONE_X,
  EYE_HEIGHT,
  HALF_D,
  HALF_W,
  START,
  findPath,
  moveWithCollision,
  nearestTarget,
  rayBox,
  standPointFor,
  zoneLabel,
} from "./layout";

const WALK = 2.3; // м/с
const RUN = 4.0;
const TURN = 1.9; // рад/с стрелками
const MAX_PITCH = 1.35;
const AIM_DISTANCE = 2.5; // товар «под прицелом», если ближе 2,5 м
const TAP_DISTANCE = 6;
const LOOK_TOUCH = 0.0048; // рад на пиксель свайпа
const LOOK_MOUSE = 0.0036;

const MOVE_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight"]);
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function isTyping(target) {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

const Player = forwardRef(function Player({ layout, mode, active, events }, ref) {
  const { camera, gl, raycaster } = useThree();
  const controls = useRef(null);
  const s = useRef({
    x: START.x,
    z: START.z,
    vx: 0,
    vz: 0,
    yawVel: 0,
    keys: new Set(),
    look: { dx: 0, dy: 0 }, // накопленный свайп с прошлого кадра
    path: null,
    face: null, // куда повернуться в конце пути { yaw, pitch }
    userTurned: false,
    aimKey: null,
    zone: "",
    zoneAt: 0,
    near: false,
  }).current;
  const marker = useRef(null);
  const eventsRef = useRef(events);
  useEffect(() => {
    eventsRef.current = events;
  });

  // Стартовая позиция и порядок углов YXZ (сначала поворот, потом наклон головы).
  useEffect(() => {
    camera.rotation.order = "YXZ";
    camera.rotation.set(-0.05, START.yaw, 0);
    camera.position.set(START.x, EYE_HEIGHT, START.z);
  }, [camera]);

  // Команды снаружи: захват мыши, «проводить к товару».
  useImperativeHandle(ref, () => ({
    // Захват мыши напрямую через canvas: PointerLockControls слушает pointerlockchange и сам включится.
    // Возвращает Promise<boolean>: false — браузер отказал (например, страница во встроенном окне).
    async lock() {
      const el = gl.domElement;
      if (!el.requestPointerLock) return false;
      try {
        await el.requestPointerLock();
        return true;
      } catch {
        return false;
      }
    },
    unlock: () => controls.current?.unlock(),
    goTo(placement) {
      const stand = standPointFor(placement, s);
      const path = findPath(layout.grid, s, stand);
      if (!path) return false;
      s.path = path;
      s.face = { yaw: stand.yaw, pitch: stand.pitch };
      s.userTurned = false;
      return true;
    },
    /** Отвести к ближайшему (по пути) товару из списка. Возвращает выбранное место или null. */
    goToNearest(placements) {
      const best = nearestTarget(layout.grid, s, placements);
      if (!best) return null;
      s.path = best.path;
      s.face = { yaw: best.stand.yaw, pitch: best.stand.pitch };
      s.userTurned = false;
      s.keys.clear();
      return best.placement;
    },
    /** Экранные стрелки: нажата/отпущена виртуальная клавиша. */
    setKey(code, down) {
      if (down) {
        s.keys.add(code);
        s.path = null;
        s.face = null;
      } else {
        s.keys.delete(code);
      }
    },
    /** Точка сцены → координаты в окне (для анимации «товар летит в корзину»). */
    screenOf([x, y, z]) {
      const v = new THREE.Vector3(x, y, z).project(camera);
      const rect = gl.domElement.getBoundingClientRect();
      return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height, visible: v.z < 1 };
    },
    position: () => ({ x: s.x, z: s.z }),
    grid: () => layout.grid,
  }));

  // Клавиатура: работает, пока в зале (и пользователь не печатает в чате).
  useEffect(() => {
    const down = (e) => {
      if (!active || isTyping(e.target)) return;
      if (MOVE_KEYS.has(e.code)) {
        s.keys.add(e.code);
        s.path = null;
        s.face = null;
        e.preventDefault();
      }
      if (e.code === "KeyE" || e.code === "Space") {
        eventsRef.current.onUse?.();
        e.preventDefault();
      }
      if (e.code === "Enter") eventsRef.current.onEnter?.();
      if (e.code === "KeyG") eventsRef.current.onGuide?.();
      if (e.code === "KeyI") eventsRef.current.onInfo?.();
    };
    const up = (e) => s.keys.delete(e.code);
    const clear = () => s.keys.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
      s.keys.clear();
    };
  }, [active, s]);

  // Клик при захваченной мыши — взять товар под прицелом.
  useEffect(() => {
    if (mode !== "lock") return;
    const click = (e) => {
      if (document.pointerLockElement && e.button === 0) eventsRef.current.onUse?.();
    };
    window.addEventListener("mousedown", click);
    return () => window.removeEventListener("mousedown", click);
  }, [mode]);

  // Свайпы и тапы (режим free).
  useEffect(() => {
    if (mode !== "free" || !active) return;
    const el = gl.domElement;
    let down = null;
    const onDown = (e) => {
      if (down) return; // второй палец игнорируем
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), moved: false, type: e.pointerType };
      try {
        el.setPointerCapture?.(e.pointerId);
      } catch {
        // указатель уже отпущен — не страшно
      }
    };
    const onMove = (e) => {
      if (!down || e.pointerId !== down.id) return;
      const k = down.type === "touch" ? LOOK_TOUCH : LOOK_MOUSE;
      if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) down.moved = true;
      if (down.moved) {
        s.look.dx += (e.clientX - down.lx) * k;
        s.look.dy += (e.clientY - down.ly) * k;
        s.userTurned = true;
      }
      down.lx = e.clientX;
      down.ly = e.clientY;
    };
    const onUp = (e) => {
      if (!down || e.pointerId !== down.id) return;
      const tap = !down.moved && performance.now() - down.t < 500;
      down = null;
      if (tap) handleTap(e);
    };
    const handleTap = (e) => {
      const rect = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const o = raycaster.ray.origin.toArray();
      const d = raycaster.ray.direction.toArray();
      // Сначала товар (если ближе 8 м), иначе пол.
      let best = null;
      for (const hb of layout.hitboxes) {
        const t = rayBox(o, d, hb.min, hb.max);
        if (t != null && t < TAP_DISTANCE && (!best || t < best.t)) best = { t, hb };
      }
      const floorT = d[1] < -1e-4 ? -o[1] / d[1] : Infinity;
      if (best && best.t < floorT) {
        eventsRef.current.onSelect?.(best.hb);
        return;
      }
      if (!Number.isFinite(floorT)) return;
      const x = o[0] + d[0] * floorT;
      const z = o[2] + d[2] * floorT;
      if (Math.abs(x) > HALF_W || Math.abs(z) > HALF_D) return;
      const path = findPath(layout.grid, s, { x, z });
      if (path) {
        s.path = path;
        s.face = null;
        s.userTurned = false;
        if (marker.current) marker.current.position.set(path[path.length - 1].x, 0.012, path[path.length - 1].z);
      }
      eventsRef.current.onSelect?.(null);
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
    };
  }, [mode, active, gl, camera, raycaster, layout, s]);

  const forward = new THREE.Vector3();

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    let yaw = camera.rotation.y;
    let pitch = camera.rotation.x;

    // Поворот: свайп (сразу, без задержки — так «чётко»), стрелки — с плавным разгоном.
    if (s.look.dx || s.look.dy) {
      yaw += s.look.dx;
      pitch += s.look.dy;
      s.look.dx = 0;
      s.look.dy = 0;
    }
    const k = s.keys;
    const turnInput = (k.has("ArrowLeft") ? 1 : 0) - (k.has("ArrowRight") ? 1 : 0);
    s.yawVel += (turnInput * TURN - s.yawVel) * damp(12, dt);
    yaw += s.yawVel * dt;

    // Движение: желаемая скорость из клавиш или из пути.
    const f = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    const r = (k.has("KeyD") ? 1 : 0) - (k.has("KeyA") ? 1 : 0);
    let tx = 0;
    let tz = 0;
    if (active && (f || r)) {
      const speed = k.has("ShiftLeft") || k.has("ShiftRight") ? RUN : WALK;
      const len = Math.hypot(f, r);
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      tx = ((-sin * f + cos * r) / len) * speed;
      tz = ((-cos * f - sin * r) / len) * speed;
    } else if (s.path) {
      const target = s.path[0];
      const dx = target.x - s.x;
      const dz = target.z - s.z;
      const dist = Math.hypot(dx, dz);
      let remaining = dist;
      for (let i = 1; i < s.path.length; i++) remaining += Math.hypot(s.path[i].x - s.path[i - 1].x, s.path[i].z - s.path[i - 1].z);
      if (dist < (s.path.length > 1 ? 0.35 : 0.05)) {
        s.path.shift();
        if (!s.path.length) s.path = null;
      } else {
        const speed = Math.min(WALK, 0.25 + remaining * 1.8); // мягкая остановка у цели
        tx = (dx / dist) * speed;
        tz = (dz / dist) * speed;
        // Голова сама поворачивается по ходу, пока пользователь не повернул её сам.
        if (!s.userTurned && remaining > 0.6) {
          const want = Math.atan2(-tx, -tz);
          yaw += wrapAngle(want - yaw) * damp(4.5, dt);
          pitch += (-0.06 - pitch) * damp(3, dt);
        }
      }
    }
    if (!s.path && s.face) {
      // Дошли до товара — плавно смотрим на полку.
      const dy = wrapAngle(s.face.yaw - yaw);
      yaw += dy * damp(5, dt);
      pitch += (s.face.pitch - pitch) * damp(5, dt);
      if (Math.abs(dy) < 0.01 && Math.abs(s.face.pitch - pitch) < 0.01) s.face = null;
    }

    const accel = tx || tz ? 9 : 11;
    s.vx += (tx - s.vx) * damp(accel, dt);
    s.vz += (tz - s.vz) * damp(accel, dt);
    if (Math.abs(s.vx) < 1e-4) s.vx = 0;
    if (Math.abs(s.vz) < 1e-4) s.vz = 0;
    if (s.vx || s.vz) {
      const moved = moveWithCollision(layout.obstacles, s, s.vx * dt, s.vz * dt);
      if (moved.hit) {
        // Упёрлись — гасим скорость в сторону препятствия, чтобы не «залипать».
        if (Math.abs(moved.x - s.x) < Math.abs(s.vx * dt) * 0.5) s.vx *= 0.3;
        if (Math.abs(moved.z - s.z) < Math.abs(s.vz * dt) * 0.5) s.vz *= 0.3;
      }
      s.x = moved.x;
      s.z = moved.z;
    }

    pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch));
    camera.rotation.set(pitch, yaw, 0);
    camera.position.set(s.x, EYE_HEIGHT, s.z);

    // Метка цели на полу.
    if (marker.current) {
      marker.current.visible = Boolean(s.path);
      if (s.path) {
        const pulse = 1 + Math.sin(state.clock.elapsedTime * 6) * 0.08;
        marker.current.scale.set(pulse, pulse, pulse);
      }
    }

    // Прицел: товар в центре экрана ближе 2,5 м (и на компьютере, и на телефоне).
    {
      camera.getWorldDirection(forward);
      const o = [s.x, EYE_HEIGHT, s.z];
      const d = [forward.x, forward.y, forward.z];
      let best = null;
      for (const hb of layout.hitboxes) {
        const t = rayBox(o, d, hb.min, hb.max);
        if (t != null && t < AIM_DISTANCE && (!best || t < best.t)) best = { t, hb };
      }
      const key = best ? `${best.hb.placement.product.id}:${best.hb.side}` : null;
      if (key !== s.aimKey) {
        s.aimKey = key;
        eventsRef.current.onAim?.(best ? best.hb : null);
      }
    }

    // Где мы — подпись и касса (не чаще 4 раз в секунду).
    if (state.clock.elapsedTime - s.zoneAt > 0.25) {
      s.zoneAt = state.clock.elapsedTime;
      const zone = zoneLabel(layout, s.x, s.z);
      if (zone !== s.zone) {
        s.zone = zone;
        eventsRef.current.onZone?.(zone);
      }
      const near = s.x > CHECKOUT_ZONE_X - 0.3;
      if (near !== s.near) {
        s.near = near;
        eventsRef.current.onNearCheckout?.(near);
      }
    }
  });

  return (
    <>
      {mode === "lock" && (
        <PointerLockControls
          ref={controls}
          selector="#bz-no-autolock"
          pointerSpeed={0.9}
          minPolarAngle={Math.PI / 2 - MAX_PITCH}
          maxPolarAngle={Math.PI / 2 + MAX_PITCH}
          onLock={() => eventsRef.current.onLockChange?.(true)}
          onUnlock={() => eventsRef.current.onLockChange?.(false)}
        />
      )}
      <mesh ref={marker} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.16, 0.24, 32]} />
        <meshBasicMaterial color="#c8623e" transparent opacity={0.85} depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  );
});

export default Player;
