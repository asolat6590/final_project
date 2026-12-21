// Текстуры, нарисованные на <canvas>: пол, таблички, ценники, фото товаров из image_url.
// Шрифты — те же, что на сайте (Onest и Literata), без загрузки шрифтов для three.js.

import * as THREE from "three";
import { formatUzs } from "@/lib/tools/pricing";
import { cutOutProduct } from "./cutout";

export function siteFonts() {
  const style = getComputedStyle(document.body);
  const display = style.getPropertyValue("--font-literata").trim();
  return { sans: style.fontFamily || "sans-serif", display: display ? `${display}, Georgia, serif` : "Georgia, serif" };
}

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}

function finish(c, gl, { repeat, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = gl ? Math.min(8, gl.capabilities.getMaxAnisotropy()) : 1;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Плитка пола: светлая, тёплая, 60 см. Одна картинка = 2×2 плитки. */
export function floorTexture(gl, hallW, hallD) {
  const [c, ctx] = canvas(512, 512);
  const tones = ["#f4ecdc", "#f1e7d4", "#f2e9d8", "#f5eee0"];
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = tones[i * 2 + j];
      ctx.fillRect(i * 256, j * 256, 256, 256);
      // лёгкая «каменная» неоднородность
      for (let k = 0; k < 40; k++) {
        ctx.fillStyle = `rgba(160,130,90,${0.012 + ((k * 37) % 10) / 900})`;
        ctx.beginPath();
        ctx.arc(i * 256 + ((k * 53) % 256), j * 256 + ((k * 97) % 256), 6 + (k % 7) * 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.strokeStyle = "#ddcfb5";
  ctx.lineWidth = 4;
  for (const p of [0, 256, 512]) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }
  return finish(c, gl, { repeat: [hallW / 1.2, hallD / 1.2] });
}

/** Мягкая «тень» под стеллажом — прозрачный градиент. */
export function softShadowTexture() {
  const [c, ctx] = canvas(128, 64);
  const g = ctx.createRadialGradient(64, 32, 4, 64, 32, 64);
  g.addColorStop(0, "rgba(70,45,25,0.32)");
  g.addColorStop(0.6, "rgba(70,45,25,0.14)");
  g.addColorStop(1, "rgba(70,45,25,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 64);
  return finish(c, null, {});
}

/** Табличка: цветная плашка со скруглением и надписью. */
export function signTexture(gl, { title, subtitle, bg = "#4b6340", fg = "#fffbf3", w = 1024, h = 224 }) {
  const fonts = siteFonts();
  const [c, ctx] = canvas(w, h);
  ctx.clearRect(0, 0, w, h);
  roundRect(ctx, 6, 6, w - 12, h - 12, h * 0.22);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "rgba(255,251,243,0.55)";
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let size = subtitle ? h * 0.4 : h * 0.5;
  ctx.font = `600 ${size}px ${fonts.display}`;
  while (ctx.measureText(title).width > w - 80 && size > 20) {
    size -= 4;
    ctx.font = `600 ${size}px ${fonts.display}`;
  }
  ctx.fillText(title, w / 2, subtitle ? h * 0.4 : h / 2);
  if (subtitle) {
    ctx.globalAlpha = 0.85;
    let sub = h * 0.17;
    ctx.font = `500 ${sub}px ${fonts.sans}`;
    while (ctx.measureText(subtitle).width > w - 60 && sub > 12) {
      sub -= 2;
      ctx.font = `500 ${sub}px ${fonts.sans}`;
    }
    ctx.fillText(subtitle, w / 2, h * 0.75);
    ctx.globalAlpha = 1;
  }
  return finish(c, gl);
}

// Ценники всех товаров — в одной картинке-атласе, чтобы рисовать их одним мешем.
export const TAG = { w: 400, h: 168, cols: 5 };

export function priceTagAtlas(gl, products) {
  const fonts = siteFonts();
  const rows = Math.ceil(products.length / TAG.cols);
  const [c, ctx] = canvas(TAG.w * TAG.cols, TAG.h * rows);
  const cells = new Map();
  // Фон атласа — цвет бортика полки: прозрачные уголки ценника не станут чёрными.
  ctx.fillStyle = "#f6eedf";
  ctx.fillRect(0, 0, c.width, c.height);
  products.forEach((p, n) => {
    const x = (n % TAG.cols) * TAG.w;
    const y = Math.floor(n / TAG.cols) * TAG.h;
    cells.set(p.id, { u0: x / c.width, u1: (x + TAG.w) / c.width, v0: 1 - (y + TAG.h) / c.height, v1: 1 - y / c.height });
    ctx.save();
    ctx.translate(x, y);
    roundRect(ctx, 4, 4, TAG.w - 8, TAG.h - 8, 14);
    // Скидка — жёлтый ценник, как в магазине.
    ctx.fillStyle = p.discount ? "#f7d44c" : "#fffbf3";
    ctx.fill();
    ctx.fillStyle = p.discount ? "#c8623e" : "#7f9a6b";
    ctx.fillRect(4, 4, 10, TAG.h - 8);
    if (p.discount) {
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#e0b52a";
      roundRect(ctx, 6, 6, TAG.w - 12, TAG.h - 12, 13);
      ctx.stroke();
    }
    ctx.fillStyle = "#3a2b20";
    ctx.textBaseline = "top";
    ctx.font = `600 28px ${fonts.sans}`;
    const name = p.name.length > 30 ? `${p.name.slice(0, 29)}…` : p.name;
    ctx.fillText(name, 26, 16, TAG.w - 44);
    ctx.font = `500 21px ${fonts.sans}`;
    ctx.fillStyle = p.discount ? "#6b5520" : "#8b7360";
    if (p.discount && p.stock > 0) {
      // Старая цена, перечёркнутая.
      const old = formatUzs(p.priceUzs);
      ctx.fillText(old, 26, 54, TAG.w - 44);
      const ow = ctx.measureText(old).width;
      ctx.strokeStyle = "#a3391b";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(24, 66);
      ctx.lineTo(28 + ow, 64);
      ctx.stroke();
    } else {
      ctx.fillText(p.stock > 0 ? `${p.brand || ""}`.slice(0, 32) : "Нет в наличии", 26, 52, TAG.w - 44);
    }
    ctx.font = `700 44px ${fonts.sans}`;
    ctx.fillStyle = p.discount ? "#a3391b" : "#3a2b20";
    const price = formatUzs(p.finalPriceUzs);
    ctx.fillText(price, 26, 94, TAG.w - 140);
    const pw = Math.min(ctx.measureText(price).width, TAG.w - 140);
    ctx.font = `500 22px ${fonts.sans}`;
    ctx.fillStyle = "#8b7360";
    ctx.fillText(`/ ${p.unit}`, 34 + pw, 112);
    if (p.discount) {
      ctx.fillStyle = "#c8623e";
      roundRect(ctx, TAG.w - 104, 92, 84, 48, 24);
      ctx.fill();
      ctx.fillStyle = "#fffbf3";
      ctx.font = `700 26px ${fonts.sans}`;
      ctx.textAlign = "center";
      ctx.fillText(`−${p.discount.percent}%`, TAG.w - 62, 102);
      ctx.textAlign = "left";
    }
    ctx.restore();
  });
  return { texture: finish(c, gl), cells };
}

const PHOTO = 256; // фото товара целиком (обёртка старых фигур, верх лотка с мясом)
const CUT = 384; // вырезанный товар: в зале подходим близко

/**
 * Фото товаров из image_url → текстуры.
 * Map url → { photo: Texture, cutout: { texture, aspect } | null }.
 * cutout есть, если на фото товар на однотонном светлом фоне (как в каталоге): тогда фон прозрачный.
 */
export function loadProductImages(gl, urls) {
  return Promise.all(
    urls.map(
      (url) =>
        new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            const [pc, pctx] = canvas(PHOTO, PHOTO);
            pctx.drawImage(img, 0, 0, PHOTO, PHOTO);
            let cutout = null;
            if (!url.endsWith(".svg")) {
              const [cc, cctx] = canvas(CUT, CUT);
              cctx.drawImage(img, 0, 0, CUT, CUT);
              const data = cctx.getImageData(0, 0, CUT, CUT);
              const box = cutOutProduct(data.data, CUT, CUT);
              if (box) {
                cctx.putImageData(data, 0, 0);
                const [oc, octx] = canvas(box.w, box.h);
                octx.drawImage(cc, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
                cutout = { texture: finish(oc, gl), aspect: box.w / box.h };
              }
            }
            resolve([url, { photo: finish(pc, gl), cutout }]);
          };
          img.onerror = () => resolve([url, null]);
          img.src = url;
        })
    )
  ).then((pairs) => new Map(pairs.filter(([, t]) => t)));
}
