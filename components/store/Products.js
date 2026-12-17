"use client";

// Товары на полках: тысячи простых фигур через InstancedMesh — по одному мешу на (фигура × этикетка).
// Плюс ящики для фруктов и короба развеса, ценники одним мешем из атласа.

import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { RACK } from "./layout";
import { facingsFor, shapeFor } from "./shapes";
import { loadLabelTextures, priceTagAtlas } from "./textures";
import { BoxInstances } from "./Hall";
import { useInstancedMesh } from "./instancing";

const GEOMETRY = {
  box: () => new THREE.BoxGeometry(1, 1, 1),
  bin: () => new THREE.BoxGeometry(1, 1, 1),
  cylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
  sphere: () => new THREE.SphereGeometry(0.5, 10, 7),
};
const TEXTURED = new Set(["dairy", "grocery", "drinks", "sweets"]);

function InstancedGroup({ shape, map, items }) {
  const geometry = useMemo(() => GEOMETRY[shape](), [shape]);
  const material = useMemo(() => new THREE.MeshLambertMaterial({ color: "#ffffff", map: map ?? null }), [map]);
  const mesh = useInstancedMesh(geometry, material, items);
  return <primitive object={mesh} />;
}

/** Все товары зала. Пересчитывается, только если поменялись товары (цены/остатки). */
export default function Products({ layout }) {
  const gl = useThree((s) => s.gl);
  const [labels, setLabels] = useState(null);

  const urls = useMemo(() => [...new Set(layout.placements.map((p) => p.product.imageUrl).filter(Boolean))], [layout]);
  useEffect(() => {
    let alive = true;
    loadLabelTextures(gl, urls).then((m) => alive && setLabels(m));
    return () => {
      alive = false;
    };
  }, [gl, urls]);

  const { groups, crates } = useMemo(() => {
    const groups = new Map();
    const crates = [];
    const tint = new THREE.Color();
    const white = new THREE.Color("#ffffff");
    for (const pl of layout.placements) {
      const { product } = pl;
      const look = shapeFor(product);
      const textured = TEXTURED.has(product.category.slug) && (look.shape === "box" || look.shape === "cylinder");
      const key = `${look.shape}|${textured ? product.imageUrl : ""}`;
      if (!groups.has(key)) groups.set(key, { shape: look.shape, url: textured ? product.imageUrl : null, items: [] });
      const list = groups.get(key).items;
      const facings = facingsFor(look, pl.x1 - pl.x0, product.stock);
      const baseColor = textured ? tint.set(look.color).lerp(white, 0.08).getHexString() : look.color.replace("#", "");

      for (const side of [1, -1]) {
        const front = pl.z + side * (RACK.depth / 2 - 0.03); // передний край полки
        if (look.shape === "sphere" || look.shape === "bin") {
          // Ящик под фрукты / короб развеса.
          const depth = look.shape === "sphere" ? 0.34 : look.size[2] + 0.03;
          const zc = front - side * (depth / 2 + 0.02);
          if (look.shape === "sphere") {
            crates.push({ p: [pl.xc, pl.y + 0.03, zc], s: [pl.x1 - pl.x0 - 0.1, 0.06, depth], c: "#c49a6c" });
            crates.push({ p: [pl.xc, pl.y + 0.06, zc + side * (depth / 2)], s: [pl.x1 - pl.x0 - 0.1, 0.12, 0.015], c: "#b78a5c" });
          }
          for (const f of facings) {
            const isBin = look.shape === "bin";
            if (isBin) {
              crates.push({ p: [pl.xc + f.x, pl.y + 0.09, zc], s: [f.s[0] + 0.03, 0.18, f.s[2] + 0.03], c: "#c49a6c" });
            }
            const shade = isBin ? 0 : (f.jitter ?? 0) / 17;
            const c = new THREE.Color(`#${baseColor}`).offsetHSL(0, 0, (shade - 0.5) * 0.08).getHexString();
            list.push({
              p: [pl.xc + f.x, pl.y + (isBin ? 0.1 : f.y), zc + side * f.z],
              s: isBin ? [f.s[0], 0.2, f.s[2]] : f.s,
              ry: ((f.jitter ?? 0) / 17) * Math.PI,
              c: `#${c}`,
            });
          }
          continue;
        }
        for (const f of facings) {
          const depth = look.lying ? look.size[2] : f.s[2];
          list.push({
            p: [pl.xc + f.x, pl.y + f.y, front - side * (depth / 2 + 0.02 + f.z)],
            s: f.s,
            ry: side > 0 ? 0 : Math.PI,
            rz: f.lying ? Math.PI / 2 : 0,
            c: `#${baseColor}`,
          });
        }
      }
    }
    return { groups: [...groups.values()], crates };
  }, [layout]);

  // Ценники: один меш, у каждого прямоугольника свои UV в атласе.
  const tags = useMemo(() => {
    const products = layout.placements.map((p) => p.product);
    const { texture, cells } = priceTagAtlas(gl, products);
    const W = 0.3;
    const H = W * (168 / 400);
    const positions = [];
    const uvs = [];
    const index = [];
    let n = 0;
    for (const pl of layout.placements) {
      const cell = cells.get(pl.product.id);
      const y = pl.shelf === 1 ? 0.085 : pl.y - 0.045;
      for (const side of [1, -1]) {
        const z = pl.z + side * (RACK.depth / 2 + 0.012);
        const x = pl.xc;
        // Плоскость смотрит наружу (+side по z); для −side меняем порядок по x, чтобы текст не был зеркальным.
        const xl = x - (side * W) / 2;
        const xr = x + (side * W) / 2;
        positions.push(xl, y - H / 2, z, xr, y - H / 2, z, xr, y + H / 2, z, xl, y + H / 2, z);
        uvs.push(cell.u0, cell.v0, cell.u1, cell.v0, cell.u1, cell.v1, cell.u0, cell.v1);
        // При side < 0 x идут в обратную сторону — тот же порядок вершин уже смотрит на −z.
        index.push(n, n + 1, n + 2, n, n + 2, n + 3);
        n += 4;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(index);
    return { geometry, texture };
  }, [gl, layout]);

  return (
    <group>
      <BoxInstances boxes={crates} />
      {groups.map((g) => (
        <InstancedGroup key={`${g.shape}|${g.url}`} shape={g.shape} items={g.items} map={g.url ? labels?.get(g.url) : null} />
      ))}
      <mesh geometry={tags.geometry}>
        <meshBasicMaterial map={tags.texture} toneMapped={false} />
      </mesh>
    </group>
  );
}
