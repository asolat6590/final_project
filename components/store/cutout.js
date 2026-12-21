// Вырезаем товар с однотонного светлого фона (фото упаковки «пэкшот», как в каталоге),
// чтобы в зале стояла настоящая форма товара. Без DOM: работает с RGBA-массивом (ImageData.data).

const LIGHT = 185; // фон светлее этого по всем каналам
const GRAY = 28; // и почти без цвета
const TOLERANCE = 26; // насколько пиксель может отличаться от фона, чтобы считаться фоном
const MIN_SHARE = 0.7; // доля рамки, похожей на фон: меньше — это не пэкшот (фото на столе, в ящике…)

/**
 * data — RGBA (изменяется на месте: фон становится прозрачным), w×h — размер.
 * Возвращает null, если фото не похоже на товар на однотонном фоне,
 * иначе { x, y, w, h } — рамку товара.
 */
export function cutOutProduct(data, w, h) {
  const border = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);

  // Цвет фона — среднее светлых серых пикселей рамки.
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (const i of border) {
    const R = data[i * 4];
    const G = data[i * 4 + 1];
    const B = data[i * 4 + 2];
    const lo = Math.min(R, G, B);
    if (lo > LIGHT && Math.max(R, G, B) - lo < GRAY) {
      r += R;
      g += G;
      b += B;
      n++;
    }
  }
  if (n / border.length < MIN_SHARE) return null;
  r /= n;
  g /= n;
  b /= n;
  const isBg = (i) => Math.max(Math.abs(data[i * 4] - r), Math.abs(data[i * 4 + 1] - g), Math.abs(data[i * 4 + 2] - b)) < TOLERANCE;

  // Заливка фона от краёв.
  const bg = new Uint8Array(w * h);
  const stack = [];
  for (const i of border) {
    if (!bg[i] && isBg(i)) {
      bg[i] = 1;
      stack.push(i);
    }
  }
  while (stack.length) {
    const i = stack.pop();
    const x = i % w;
    const y = (i - x) / w;
    if (x > 0 && !bg[i - 1] && isBg(i - 1)) (bg[i - 1] = 1), stack.push(i - 1);
    if (x < w - 1 && !bg[i + 1] && isBg(i + 1)) (bg[i + 1] = 1), stack.push(i + 1);
    if (y > 0 && !bg[i - w] && isBg(i - w)) (bg[i - w] = 1), stack.push(i - w);
    if (y < h - 1 && !bg[i + w] && isBg(i + w)) (bg[i + w] = 1), stack.push(i + w);
  }

  // Белая упаковка на белом фоне: заливка «затекает» внутрь товара.
  // Возвращаем пиксели, которые внутри контура и по строке, и по столбцу.
  const rowMin = new Int32Array(h).fill(w);
  const rowMax = new Int32Array(h).fill(-1);
  const colMin = new Int32Array(w).fill(h);
  const colMax = new Int32Array(w).fill(-1);
  for (let i = 0; i < w * h; i++) {
    if (bg[i]) continue;
    const x = i % w;
    const y = (i - x) / w;
    if (x < rowMin[y]) rowMin[y] = x;
    if (x > rowMax[y]) rowMax[y] = x;
    if (y < colMin[x]) colMin[x] = y;
    if (y > colMax[x]) colMax[x] = y;
  }
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  let solid = 0;
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    const y = (i - x) / w;
    if (bg[i] && x > rowMin[y] && x < rowMax[y] && y > colMin[x] && y < colMax[x]) bg[i] = 0;
    if (bg[i]) continue;
    solid++;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  if (solid < w * h * 0.05) return null;

  // Прозрачный фон; край — полупрозрачный, а цвет фона заменяем цветом соседнего края,
  // чтобы при уменьшении текстуры (mipmap) вокруг товара не было белой каймы.
  for (let i = 0; i < w * h; i++) if (bg[i]) data[i * 4 + 3] = 0;
  for (let pass = 0; pass < 3; pass++) {
    const fill = [];
    for (let i = 0; i < w * h; i++) {
      if (data[i * 4 + 3] !== 0) continue;
      const x = i % w;
      const j = x > 0 && data[(i - 1) * 4 + 3] ? i - 1 : x < w - 1 && data[(i + 1) * 4 + 3] ? i + 1 : i >= w && data[(i - w) * 4 + 3] ? i - w : i < w * (h - 1) && data[(i + w) * 4 + 3] ? i + w : -1;
      if (j >= 0) fill.push(i, j);
    }
    for (let k = 0; k < fill.length; k += 2) {
      const [i, j] = [fill[k], fill[k + 1]];
      data[i * 4] = data[j * 4];
      data[i * 4 + 1] = data[j * 4 + 1];
      data[i * 4 + 2] = data[j * 4 + 2];
      data[i * 4 + 3] = 1; // почти прозрачный: дальше не расползается в этом проходе через alpha=0
    }
  }
  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 3] === 1) data[i * 4 + 3] = 0;
    else if (!bg[i]) {
      const x = i % w;
      const edge = (x > 0 && bg[i - 1]) || (x < w - 1 && bg[i + 1]) || (i >= w && bg[i - w]) || (i < w * (h - 1) && bg[i + w]);
      if (edge) data[i * 4 + 3] = 150;
    }
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
