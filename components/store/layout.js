// Геометрия 3D-зала (метры) и всё, что из неё следует: где стоит каждый товар,
// куда нельзя пройти и как дойти из точки А в точку Б. Без three.js — чистые расчёты.
//
// Оси: x — вдоль зала (20 м, вход на западе x = −10, касса на востоке),
//      z — поперёк (14 м), y — вверх. Ряды стеллажей идут вдоль x.

export const HALL = { width: 20, depth: 14, height: 3.4 };
export const HALF_W = HALL.width / 2;
export const HALF_D = HALL.depth / 2;

export const EYE_HEIGHT = 1.65;
export const PLAYER_RADIUS = 0.3;

export const RACK = { x0: -6, x1: 5, depth: 0.9, height: 1.9 };
export const AISLE_Z = { 1: -4.8, 2: -1.6, 3: 1.6, 4: 4.8 };
// Верх полки 1, 2, 3 (снизу вверх); между полками 0.58 м.
export const SHELF_Y = [0.16, 0.74, 1.32];
export const SHELF_CLEAR = 0.52;

export const CHECKOUTS = [
  { x: 7.9, z: -2.6 },
  { x: 7.9, z: 1.4 },
];
export const COUNTER = { lx: 1.8, lz: 0.7, h: 0.92 };
export const CHECKOUT_ZONE_X = 6.2;

export const START = { x: -8.4, z: 0, yaw: -Math.PI / 2 };

const WALL_PAD = 0.12;

/** Расставить товары по рядам: ряд → место (slot) → полка (shelf). */
export function buildLayout(products, categories) {
  const aisles = [1, 2, 3, 4].map((aisle) => {
    const inAisle = products.filter((p) => p.location.aisle === aisle);
    const slots = Math.max(1, ...inAisle.map((p) => p.location.slot));
    const slotW = (RACK.x1 - RACK.x0) / slots;
    const cats = categories
      .filter((c) => c.aisle === aisle)
      .map((c) => {
        const own = inAisle.filter((p) => p.category.slug === c.slug).map((p) => p.location.slot);
        if (!own.length) return null;
        const a = Math.min(...own);
        const b = Math.max(...own);
        return { ...c, x0: RACK.x0 + (a - 1) * slotW, x1: RACK.x0 + b * slotW };
      })
      .filter(Boolean);
    return { aisle, z: AISLE_Z[aisle], slots, slotW, categories: cats };
  });

  const placements = products.map((product) => {
    const { aisle, shelf, slot } = product.location;
    const a = aisles[aisle - 1];
    const x0 = RACK.x0 + (slot - 1) * a.slotW;
    return {
      product,
      aisle,
      shelf,
      slot,
      x0,
      x1: x0 + a.slotW,
      xc: x0 + a.slotW / 2,
      y: SHELF_Y[shelf - 1],
      z: a.z,
    };
  });

  // Препятствия — прямоугольники в плане (x0, x1, z0, z1).
  const obstacles = [
    ...aisles.map((a) => ({ x0: RACK.x0 - 0.06, x1: RACK.x1 + 0.06, z0: a.z - RACK.depth / 2 - 0.02, z1: a.z + RACK.depth / 2 + 0.02 })),
    ...CHECKOUTS.map((c) => ({ x0: c.x - COUNTER.lx / 2, x1: c.x + COUNTER.lx / 2, z0: c.z - COUNTER.lz / 2, z1: c.z + COUNTER.lz / 2 })),
    ...PLANTS.map((p) => ({ x0: p.x - 0.32, x1: p.x + 0.32, z0: p.z - 0.32, z1: p.z + 0.32 })),
  ];

  // Невидимые «коробки» товаров для прицела и тапа: на каждый товар — по одной с каждой стороны ряда.
  const hitboxes = [];
  for (const pl of placements) {
    for (const side of [1, -1]) {
      const zIn = pl.z + side * 0.02;
      const zOut = pl.z + side * (RACK.depth / 2 + 0.04);
      hitboxes.push({
        placement: pl,
        side,
        min: [pl.x0 + 0.03, pl.y, Math.min(zIn, zOut)],
        max: [pl.x1 - 0.03, pl.y + SHELF_CLEAR, Math.max(zIn, zOut)],
      });
    }
  }

  return { aisles, placements, obstacles, hitboxes, grid: buildGrid(obstacles) };
}

export const PLANTS = [
  { x: -9.2, z: -5.9 },
  { x: -9.2, z: 5.9 },
  { x: 9.2, z: -5.9 },
  { x: 9.2, z: 5.9 },
];

// ---------- Столкновения ----------

function blockedBy(obstacles, x, z, r) {
  if (x < -HALF_W + WALL_PAD + r || x > HALF_W - WALL_PAD - r) return true;
  if (z < -HALF_D + WALL_PAD + r || z > HALF_D - WALL_PAD - r) return true;
  for (const o of obstacles) {
    if (x > o.x0 - r && x < o.x1 + r && z > o.z0 - r && z < o.z1 + r) return true;
  }
  return false;
}

/** Сдвинуть игрока с учётом стен и стеллажей: по осям отдельно, чтобы скользить вдоль препятствий. */
export function moveWithCollision(obstacles, pos, dx, dz, r = PLAYER_RADIUS) {
  // Длинный шаг режем на куски, чтобы не «проскочить» тонкое препятствие.
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1));
  const sx = dx / steps;
  const sz = dz / steps;
  let { x, z } = pos;
  let hit = false;
  for (let i = 0; i < steps; i++) {
    if (!blockedBy(obstacles, x + sx, z, r)) x += sx;
    else hit = true;
    if (!blockedBy(obstacles, x, z + sz, r)) z += sz;
    else hit = true;
  }
  return { x, z, hit };
}

// ---------- Поиск пути (для «тап по полу = иди туда») ----------

const CELL = 0.25;
const COLS = Math.round(HALL.width / CELL);
const ROWS = Math.round(HALL.depth / CELL);
const cellX = (i) => -HALF_W + (i + 0.5) * CELL;
const cellZ = (j) => -HALF_D + (j + 0.5) * CELL;

function buildGrid(obstacles) {
  const free = new Uint8Array(COLS * ROWS);
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      free[j * COLS + i] = blockedBy(obstacles, cellX(i), cellZ(j), PLAYER_RADIUS + 0.04) ? 0 : 1;
    }
  }
  return { free, obstacles };
}

const toCell = (x, z) => [
  Math.min(COLS - 1, Math.max(0, Math.floor((x + HALF_W) / CELL))),
  Math.min(ROWS - 1, Math.max(0, Math.floor((z + HALF_D) / CELL))),
];

function nearestFree(grid, i, j) {
  if (grid.free[j * COLS + i]) return [i, j];
  for (let r = 1; r < 24; r++) {
    let best = null;
    let bestD = Infinity;
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const a = i + di;
        const b = j + dj;
        if (a < 0 || b < 0 || a >= COLS || b >= ROWS || !grid.free[b * COLS + a]) continue;
        const d = di * di + dj * dj;
        if (d < bestD) {
          bestD = d;
          best = [a, b];
        }
      }
    }
    if (best) return best;
  }
  return null;
}

function lineIsFree(grid, ax, az, bx, bz) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1);
  for (let k = 1; k <= n; k++) {
    const t = k / n;
    if (blockedBy(grid.obstacles, ax + (bx - ax) * t, az + (bz - az) * t, PLAYER_RADIUS + 0.02)) return false;
  }
  return true;
}

/** Путь из (from) в (to): массив точек {x, z}, уже сглаженный. null — дойти нельзя. */
export function findPath(grid, from, to) {
  const start = nearestFree(grid, ...toCell(from.x, from.z));
  const goal = nearestFree(grid, ...toCell(to.x, to.z));
  if (!start || !goal) return null;
  const goalPoint = grid.free[toCell(to.x, to.z)[1] * COLS + toCell(to.x, to.z)[0]] && !blockedBy(grid.obstacles, to.x, to.z, PLAYER_RADIUS)
    ? { x: to.x, z: to.z }
    : { x: cellX(goal[0]), z: cellZ(goal[1]) };

  if (lineIsFree(grid, from.x, from.z, goalPoint.x, goalPoint.z)) return [goalPoint];

  // A* по сетке 25 см, 8 направлений, без срезания углов.
  const N = COLS * ROWS;
  const g = new Float32Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const s = start[1] * COLS + start[0];
  const t = goal[1] * COLS + goal[0];
  const h = (k) => {
    const dx = Math.abs((k % COLS) - goal[0]);
    const dz = Math.abs(Math.floor(k / COLS) - goal[1]);
    return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz);
  };
  const open = [[h(s), s]];
  g[s] = 0;
  const push = (item) => {
    open.push(item);
    let i = open.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (open[p][0] <= open[i][0]) break;
      [open[p], open[i]] = [open[i], open[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = open[0];
    const last = open.pop();
    if (open.length) {
      open[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < open.length && open[l][0] < open[m][0]) m = l;
        if (r < open.length && open[r][0] < open[m][0]) m = r;
        if (m === i) break;
        [open[m], open[i]] = [open[i], open[m]];
        i = m;
      }
    }
    return top;
  };

  while (open.length) {
    const [, k] = pop();
    if (closed[k]) continue;
    if (k === t) break;
    closed[k] = 1;
    const ci = k % COLS;
    const cj = Math.floor(k / COLS);
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = ci + di;
        const b = cj + dj;
        if (a < 0 || b < 0 || a >= COLS || b >= ROWS) continue;
        const n = b * COLS + a;
        if (!grid.free[n] || closed[n]) continue;
        if (di && dj && (!grid.free[cj * COLS + a] || !grid.free[b * COLS + ci])) continue;
        const cost = g[k] + (di && dj ? 1.4142 : 1);
        if (cost < g[n]) {
          g[n] = cost;
          came[n] = k;
          push([cost + h(n), n]);
        }
      }
    }
  }
  if (came[t] === -1 && s !== t) return null;

  const cells = [];
  for (let k = t; k !== -1; k = came[k]) cells.push({ x: cellX(k % COLS), z: cellZ(Math.floor(k / COLS)) });
  cells.reverse();
  cells[cells.length - 1] = goalPoint;

  // Сглаживание: выкидываем точки, если до следующей видно напрямую.
  const out = [];
  let anchor = { x: from.x, z: from.z };
  let i = 0;
  while (i < cells.length) {
    let far = i;
    for (let k = cells.length - 1; k > i; k--) {
      if (lineIsFree(grid, anchor.x, anchor.z, cells[k].x, cells[k].z)) {
        far = k;
        break;
      }
    }
    out.push(cells[far]);
    anchor = cells[far];
    i = far + 1;
  }
  return out;
}

/** Точка в проходе перед товаром (с ближней к игроку стороны ряда) и направление взгляда на полку. */
export function standPointFor(placement, from) {
  const side = from && from.z < placement.z ? -1 : 1;
  // Середина прохода между рядами (проход 2,3 м) — полку видно целиком.
  const z = placement.z + side * (RACK.depth / 2 + 1.15);
  const x = Math.min(RACK.x1 - 0.3, Math.max(RACK.x0 + 0.3, placement.xc));
  // Смотрим на полку: вдоль −side по z.
  const yaw = side > 0 ? 0 : Math.PI;
  return { x, z, yaw, pitch: placement.shelf === 1 ? -0.55 : placement.shelf === 2 ? -0.32 : -0.08 };
}

/** Где сейчас игрок — для подписи в углу экрана. */
export function zoneLabel(layout, x, z) {
  if (x > CHECKOUT_ZONE_X) return "Кассовая зона";
  if (x < RACK.x0 - 0.8) return "У входа";
  if (x > RACK.x1 + 0.6) return "Конец рядов";
  const sorted = [...layout.aisles].sort((a, b) => a.z - b.z);
  const label = (a) => {
    const cat = a.categories.find((c) => x >= c.x0 && x <= c.x1) ?? a.categories[0];
    return `Ряд ${a.aisle}${cat ? ` · ${cat.name}` : ""}`;
  };
  if (z <= sorted[0].z) return label(sorted[0]);
  if (z >= sorted[sorted.length - 1].z) return label(sorted[sorted.length - 1]);
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (z > a.z && z < b.z) {
      // Близко к одному ряду — называем его, посередине — оба.
      const t = (z - a.z) / (b.z - a.z);
      if (t < 0.35) return label(a);
      if (t > 0.65) return label(b);
      return `Проход между рядами ${Math.min(a.aisle, b.aisle)} и ${Math.max(a.aisle, b.aisle)}`;
    }
  }
  return "";
}

/** Пересечение луча с коробкой (slab-метод). Возвращает расстояние или null. */
export function rayBox(o, d, min, max) {
  let tmin = -Infinity;
  let tmax = Infinity;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-9) {
      if (o[k] < min[k] || o[k] > max[k]) return null;
    } else {
      let t1 = (min[k] - o[k]) / d[k];
      let t2 = (max[k] - o[k]) / d[k];
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  return tmax < 0 ? null : Math.max(tmin, 0);
}

/** Длина ломаной от from через точки path. */
export function pathLength(from, path) {
  let len = 0;
  let prev = from;
  for (const p of path) {
    len += Math.hypot(p.x - prev.x, p.z - prev.z);
    prev = p;
  }
  return len;
}

/**
 * Ближайший по пешему пути товар из списка: { placement, stand, path, length } или null.
 * Для каждого товара пробуем обе стороны ряда и берём короткий путь.
 */
export function nearestTarget(grid, from, placements) {
  let best = null;
  for (const placement of placements) {
    for (const side of [-1, 1]) {
      const probe = { x: from.x, z: placement.z + side };
      const stand = standPointFor(placement, probe);
      const path = findPath(grid, from, stand);
      if (!path) continue;
      const length = pathLength(from, path);
      if (!best || length < best.length) best = { placement, stand, path, length };
    }
  }
  return best;
}
