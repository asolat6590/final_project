"use client";

// Товары на полках через InstancedMesh — по одному мешу на (фигура × картинка).
// Упаковки с фото на белом фоне — вырезанные картинки в реальный размер (как в каталоге),
// свежее мясо — в лотках с фото сверху, фрукты и овощи — горкой в ящиках.
// Плюс ящики для фруктов и короба развеса, ценники одним мешем из атласа.

import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { RACK } from "./layout";
import { TRAY, facingsFor, lookFor } from "./shapes";
import { loadProductImages, priceTagAtlas } from "./textures";
import { BoxInstances } from "./Hall";
import { useInstancedMesh } from "./instancing";

const GEOMETRY = {
  box: () => new THREE.BoxGeometry(1, 1, 1),
  bin: () => new THREE.BoxGeometry(1, 1, 1),
  cylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
  sphere: () => new THREE.SphereGeometry(0.5, 10, 7),
  card: () => new THREE.PlaneGeometry(1, 1),
};
const TEXTURED = new Set(["dairy", "grocery", "drinks", "sweets"]);

function InstancedGroup({ shape, map, cutout, items }) {
  const geometry = useMemo(() => GEOMETRY[shape](), [shape]);
  // Вырезанная упаковка: прозрачный фон отбрасываем (alphaTest), без сортировки прозрачных.
  const material = useMemo(
    () => new THREE.MeshLambertMaterial({ color: "#ffffff", map: map ?? null, alphaTest: cutout ? 0.5 : 0 }),
    [map, cutout]
  );
  const mesh = useInstancedMesh(geometry, material, items);
  return <primitive object={mesh} />;
}

/** Все товары зала. Пересчитывается, если поменялись товары (цены/остатки) или догрузились фото. */
export default function Products({ layout }) {
  const gl = useThree((s) => s.gl);
  const [images, setImages] = useState(null);

  const urls = useMemo(() => [...new Set(layout.placements.map((p) => p.product.imageUrl).filter(Boolean))], [layout]);
  useEffect(() => {
    let alive = true;
    loadProductImages(gl, urls).then((m) => alive && setImages(m));
    return () => {
      alive = false;
    };
  }, [gl, urls]);

  const { groups, crates } = useMemo(() => {
    const groups = new Map();
    const crates = [];
    const tint = new THREE.Color();
    const white = new THREE.Color("#ffffff");
    const group = (shape, kind, map) => {
      const key = `${shape}|${kind}|${map?.uuid ?? ""}`;
      if (!groups.has(key)) groups.set(key, { key, shape, map, cutout: kind === "cut", items: [] });
      return groups.get(key).items;
    };
    for (const pl of layout.placements) {
      const { product } = pl;
      const image = product.imageUrl ? images?.get(product.imageUrl) : null;
      const look = lookFor(product, image);
      const facings = facingsFor(look, pl.x1 - pl.x0, product.stock);

      if (look.shape === "card") {
        // Упаковка как на фото, с объёмом: силуэт повторяется слоями на всю толщину товара.
        // Спереди — само фото, внутренние слои темнее: сбоку они складываются в боковую стенку.
        // У бутылок и пакетов передний и задний слои уже среднего — получается скруглённый бок.
        const list = group("card", "cut", image.cutout.texture);
        const depth = look.size[2];
        const layers = Math.max(5, Math.min(18, Math.round(depth / 0.0055) + 1));
        for (const side of [1, -1]) {
          const front = pl.z + side * (RACK.depth / 2 - 0.03);
          for (const f of facings) {
            // Второй ряд чуть сдвинут вбок — видно, что товар стоит в глубину.
            const shift = f.z ? f.s[0] * 0.18 : 0;
            for (let k = 0; k < layers; k++) {
              const t = k / (layers - 1);
              const width = look.round ? 0.84 + 0.16 * Math.sin(Math.PI * t) : 1;
              const height = look.round ? 0.97 + 0.03 * Math.sin(Math.PI * t) : 1;
              list.push({
                p: [pl.xc + f.x + shift * side, pl.y + (f.s[1] * height) / 2, front - side * (0.02 + f.z + t * depth)],
                s: [f.s[0] * width, f.s[1] * height, 1],
                ry: side > 0 ? 0 : Math.PI,
                c: k === 0 ? (f.z ? "#e9e4dc" : "#ffffff") : k === layers - 1 ? "#d9d2c8" : "#a99f93",
              });
            }
          }
        }
        continue;
      }

      if (look.shape === "tray") {
        // Лоток с мясом, наклонён к покупателю; сверху фото под плёнкой.
        const trays = group("box", "tray");
        const tops = image ? group("card", "photo", image.photo) : null;
        const [w, h, d] = look.size;
        const lift = Math.sin(TRAY.tilt) * (d / 2);
        for (const side of [1, -1]) {
          const front = pl.z + side * (RACK.depth / 2 - 0.03);
          for (const f of facings) {
            const z = front - side * (d / 2 + 0.03);
            const y = pl.y + h / 2 + lift;
            const ry = side > 0 ? 0 : Math.PI;
            trays.push({ p: [pl.xc + f.x, y, z], s: [w, h, d], rx: TRAY.tilt, ry, c: "#f4f1ea" });
            if (tops) {
              // Верх лотка: та же точка, сдвиг на половину высоты по нормали верхней грани.
              const ny = Math.cos(TRAY.tilt) * (h / 2 + 0.002);
              const nz = Math.sin(TRAY.tilt) * (h / 2 + 0.002) * side;
              tops.push({ p: [pl.xc + f.x, y + ny, z + nz], s: [w * 0.9, d * 0.86, 1], rx: TRAY.tilt - Math.PI / 2, ry, c: "#ffffff" });
            } else {
              trays.push({ p: [pl.xc + f.x, y + 0.012, z], s: [w * 0.85, h, d * 0.8], rx: TRAY.tilt, ry, c: look.color });
            }
          }
        }
        continue;
      }

      const textured = TEXTURED.has(product.category.slug) && (look.shape === "box" || look.shape === "cylinder");
      const list = group(look.shape, textured ? "label" : "", textured ? image?.photo : null);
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
  }, [layout, images]);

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
        <InstancedGroup key={g.key} shape={g.shape} items={g.items} map={g.map} cutout={g.cutout} />
      ))}
      <mesh geometry={tags.geometry}>
        <meshBasicMaterial map={tags.texture} toneMapped={false} />
      </mesh>
    </group>
  );
}
