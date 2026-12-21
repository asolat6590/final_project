"use client";

// Готовый InstancedMesh: матрицы и цвета заполняются сразу при создании меша,
// поэтому пересоздание (новая текстура, StrictMode) никогда не оставляет экземпляры в начале координат.

import { useEffect, useMemo } from "react";
import * as THREE from "three";

const tmp = {
  m: new THREE.Matrix4(),
  q: new THREE.Quaternion(),
  e: new THREE.Euler(),
  p: new THREE.Vector3(),
  s: new THREE.Vector3(),
  c: new THREE.Color(),
};

/** items: [{ p: [x,y,z], s: [sx,sy,sz], c: "#hex", rx?, ry?, rz? }] — наклон rx в своих осях, затем поворот ry. */
export function useInstancedMesh(geometry, material, items) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(geometry, material, Math.max(items.length, 1));
    m.count = items.length;
    items.forEach((it, i) => {
      tmp.q.setFromEuler(tmp.e.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0, "YXZ"));
      tmp.m.compose(tmp.p.set(...it.p), tmp.q, tmp.s.set(...it.s));
      m.setMatrixAt(i, tmp.m);
      m.setColorAt(i, tmp.c.set(it.c));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    return m;
  }, [geometry, material, items]);
  useEffect(() => () => mesh.dispose(), [mesh]);
  return mesh;
}
