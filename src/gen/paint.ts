/**
 * 절차적 2D 아트 — 책등 파노라마, 책등/표지, 장서표 문양, 텍스처 아틀라스.
 * 외부 이미지 0장. 모든 그림은 Canvas 2D 드로잉이고, 좌표는 캔버스 비율(0~1)로 적어
 * 해상도와 무관하다. 위치 난수는 hash2(정수 격자 해시)로 고정되어 있어 매번 같은 그림이 나온다.
 */
import { hash2 } from '../core/rng';
import { DESIGNS, SETS, type BookSpec, type BookSymbol, type SetId } from '../data/catalog';

type Ctx = CanvasRenderingContext2D;

export const TITLE_FONT = '"Gowun Batang", "Noto Serif KR", "Apple SD Gothic Neo", "Malgun Gothic", serif';

export function rgba(hex: string, alpha: number): string {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${alpha})`;
}

export function mix(a: string, b: string, t: number): string {
  const va = parseInt(a.slice(1), 16);
  const vb = parseInt(b.slice(1), 16);
  const ch = (shift: number) =>
    Math.round(((va >> shift) & 255) * (1 - t) + ((vb >> shift) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// ------------------------------------------------------------ 장서표 문양

/** 색맹 대응 이중 코딩: 색마다 고대비 문양을 함께 각인한다. */
export function drawSymbol(ctx: Ctx, symbol: BookSymbol, x: number, y: number, r: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, r * 0.16);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (symbol) {
    case 'sun':
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.stroke();
      }
      break;
    case 'wave':
      for (const oy of [-r * 0.36, r * 0.26]) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.92, oy);
        ctx.quadraticCurveTo(-r * 0.46, oy - r * 0.46, 0, oy);
        ctx.quadraticCurveTo(r * 0.46, oy + r * 0.46, r * 0.92, oy);
        ctx.stroke();
      }
      break;
    case 'leaf':
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.9, -r * 0.1, 0, r);
      ctx.quadraticCurveTo(-r * 0.9, -r * 0.1, 0, -r);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,28,22,0.5)';
      ctx.lineWidth = Math.max(1, r * 0.08);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.7);
      ctx.lineTo(0, r * 0.82);
      ctx.stroke();
      break;
    case 'pine':
      for (let i = 0; i < 3; i++) {
        const top = -r + i * r * 0.5;
        const half = r * (0.42 + i * 0.2);
        ctx.beginPath();
        ctx.moveTo(0, top);
        ctx.lineTo(half, top + r * 0.72);
        ctx.lineTo(-half, top + r * 0.72);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillRect(-r * 0.1, r * 0.66, r * 0.2, r * 0.34);
      break;
    case 'star':
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r : r * 0.42;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      break;
    case 'butterfly':
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(s * r * 0.48, -r * 0.22, r * 0.46, r * 0.34, s * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(s * r * 0.38, r * 0.34, r * 0.33, r * 0.25, -s * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'lp':
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'coffee':
      ctx.beginPath();
      ctx.roundRect(-r * 0.68, -r * 0.12, r * 1.1, r * 0.94, r * 0.2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(r * 0.5, r * 0.3, r * 0.3, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.3, -r * 0.4);
      ctx.lineTo(-r * 0.3, -r * 0.88);
      ctx.moveTo(r * 0.1, -r * 0.44);
      ctx.lineTo(r * 0.1, -r * 0.94);
      ctx.stroke();
      break;
    case 'lighthouse':
      ctx.beginPath();
      ctx.moveTo(-r * 0.44, r * 0.92);
      ctx.lineTo(-r * 0.22, -r * 0.42);
      ctx.lineTo(r * 0.22, -r * 0.42);
      ctx.lineTo(r * 0.44, r * 0.92);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -r * 0.66, r * 0.27, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'maple':
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.26, -r * 0.35);
      ctx.lineTo(r * 0.92, -r * 0.35);
      ctx.lineTo(r * 0.42, r * 0.08);
      ctx.lineTo(r * 0.66, r * 0.72);
      ctx.lineTo(0, r * 0.36);
      ctx.lineTo(-r * 0.66, r * 0.72);
      ctx.lineTo(-r * 0.42, r * 0.08);
      ctx.lineTo(-r * 0.92, -r * 0.35);
      ctx.lineTo(-r * 0.26, -r * 0.35);
      ctx.closePath();
      ctx.fill();
      break;
    case 'snow':
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(-Math.cos(a) * r, -Math.sin(a) * r);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
  }
  ctx.restore();
}

/** 종이 섬유 디더링: 정적 텍스처에만 쓴다 (프레임마다 그리지 않음). */
function paperGrain(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number, strength = 0.05): void {
  ctx.save();
  for (let py = 0; py < h; py += 3) {
    for (let px = (py / 3) % 2 === 0 ? 0 : 2; px < w; px += 4) {
      const n = hash2(px, py, seed);
      if (n < 0.45) continue;
      ctx.fillStyle = n > 0.72 ? `rgba(255,248,232,${(n - 0.6) * strength * 2})` : `rgba(20,14,10,${n * strength})`;
      ctx.fillRect(x + px, y + py, 2, 2);
    }
  }
  ctx.restore();
}

// -------------------------------------------------------------- 파노라마

function stars(ctx: Ctx, w: number, h: number, count: number, maxY: number, color: string, t: number, seed: number): void {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const x = hash2(i, 1, seed) * w;
    const y = hash2(i, 2, seed) * h * maxY;
    const size = Math.max(1, h * (0.004 + hash2(i, 3, seed) * 0.006));
    ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(t * (1.2 + hash2(i, 4, seed) * 2) + i));
    ctx.fillRect(x, y, size, size);
    if (hash2(i, 5, seed) > 0.82) {
      ctx.fillRect(x - size, y + size * 0.25, size * 3, size * 0.5);
      ctx.fillRect(x + size * 0.25, y - size, size * 0.5, size * 3);
    }
  }
  ctx.globalAlpha = 1;
}

function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** 《별이 내리는 심야 다방》 — 창밖 초승달, 펜던트 등, LP, 머그잔 김, OPEN 네온 */
function paintCafe(ctx: Ctx, w: number, h: number, ed: 0 | 1, t: number, alive: boolean): void {
  const rain = ed === 1;
  const wall = ctx.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, rain ? '#15202f' : '#2b1614');
  wall.addColorStop(0.6, rain ? '#2a4660' : '#6a321f');
  wall.addColorStop(1, rain ? '#1b2a3a' : '#3a1c15');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, h);

  // 판자 벽
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = Math.max(1, w * 0.002);
  for (let i = 1; i < 16; i++) {
    ctx.beginPath();
    ctx.moveTo((w * i) / 16, 0);
    ctx.lineTo((w * i) / 16, h * 0.64);
    ctx.stroke();
  }

  // 창 (1권)
  const wx = w * 0.035;
  const wy = h * 0.1;
  const ww = w * 0.2;
  const wh = h * 0.46;
  const sky = ctx.createLinearGradient(0, wy, 0, wy + wh);
  sky.addColorStop(0, rain ? '#0d1a2b' : '#101832');
  sky.addColorStop(1, rain ? '#28435c' : '#3b2a52');
  ctx.fillStyle = sky;
  ctx.fillRect(wx, wy, ww, wh);
  ctx.save();
  ctx.beginPath();
  ctx.rect(wx, wy, ww, wh);
  ctx.clip();
  ctx.translate(wx, wy);
  stars(ctx, ww, wh, 14, 0.95, rain ? '#d6f5ff' : '#ffe9ad', t, 12);
  ctx.translate(-wx, -wy);
  // 초승달
  ctx.fillStyle = rain ? '#d9f4ff' : '#ffdc8a';
  ctx.beginPath();
  ctx.arc(wx + ww * 0.42, wy + wh * 0.3, h * 0.085, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = rain ? '#15263a' : '#1a1d3c';
  ctx.beginPath();
  ctx.arc(wx + ww * 0.42 + h * 0.036, wy + wh * 0.3 - h * 0.02, h * 0.076, 0, Math.PI * 2);
  ctx.fill();
  // 별똥별
  const shoot = alive ? (t * 0.35) % 1 : 0.42;
  ctx.strokeStyle = rgba('#fff3c4', 0.85 * (1 - shoot));
  ctx.lineWidth = Math.max(1, h * 0.006);
  ctx.beginPath();
  ctx.moveTo(wx + ww * (0.95 - shoot * 0.7), wy + wh * (0.08 + shoot * 0.5));
  ctx.lineTo(wx + ww * (1.07 - shoot * 0.7), wy + wh * (0.0 + shoot * 0.5));
  ctx.stroke();
  if (rain) {
    ctx.strokeStyle = 'rgba(190,236,255,0.5)';
    ctx.lineWidth = Math.max(1, h * 0.004);
    for (let i = 0; i < 16; i++) {
      const rx = wx + hash2(i, 7, 5) * ww;
      const ry = wy + ((hash2(i, 8, 5) + t * (alive ? 0.9 : 0)) % 1) * wh;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - h * 0.008, ry + h * 0.04);
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.strokeStyle = rain ? '#5d7c96' : '#8a5230';
  ctx.lineWidth = Math.max(2, h * 0.014);
  ctx.strokeRect(wx, wy, ww, wh);
  ctx.beginPath();
  ctx.moveTo(wx + ww / 2, wy);
  ctx.lineTo(wx + ww / 2, wy + wh);
  ctx.moveTo(wx, wy + wh * 0.5);
  ctx.lineTo(wx + ww, wy + wh * 0.5);
  ctx.stroke();

  // 벽 선반과 병
  ctx.fillStyle = rain ? '#3f5a72' : '#8a4e2c';
  ctx.fillRect(w * 0.3, h * 0.395, w * 0.4, h * 0.022);
  for (let i = 0; i < 9; i++) {
    const bx = w * (0.315 + i * 0.042);
    const bh = h * (0.07 + hash2(i, 1, 31) * 0.07);
    const bw = w * 0.022;
    ctx.fillStyle = [rain ? '#7fb2c9' : '#d99a4a', rain ? '#35556f' : '#5a2a1b', rain ? '#b9e0ea' : '#f0cf86'][i % 3];
    ctx.beginPath();
    ctx.roundRect(bx, h * 0.395 - bh, bw, bh, bw * 0.3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(bx + bw * 0.2, h * 0.395 - bh * 0.9, bw * 0.16, bh * 0.7);
  }

  // 펜던트 등
  for (const lx of [0.3, 0.52, 0.74]) {
    ctx.strokeStyle = '#1a100c';
    ctx.lineWidth = Math.max(1, h * 0.006);
    ctx.beginPath();
    ctx.moveTo(w * lx, 0);
    ctx.lineTo(w * lx, h * 0.16);
    ctx.stroke();
    glow(ctx, w * lx, h * 0.24, h * 0.3, rain ? '#b4f0ff' : '#ffd67a', 0.55 + (alive ? 0.08 * Math.sin(t * 2 + lx * 9) : 0));
    ctx.fillStyle = rain ? '#8fb7c9' : '#e5a84b';
    ctx.beginPath();
    ctx.moveTo(w * lx - h * 0.06, h * 0.21);
    ctx.quadraticCurveTo(w * lx, h * 0.12, w * lx + h * 0.06, h * 0.21);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff6da';
    ctx.beginPath();
    ctx.ellipse(w * lx, h * 0.215, h * 0.03, h * 0.012, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 카운터
  ctx.fillStyle = rain ? '#253645' : '#74401f';
  ctx.fillRect(0, h * 0.64, w, h * 0.36);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let i = 0; i < 24; i++) ctx.fillRect((w * i) / 24, h * 0.7, w * 0.004, h * 0.3);
  ctx.fillStyle = rain ? '#4c6a84' : '#b9743f';
  ctx.fillRect(0, h * 0.64, w, h * 0.05);
  ctx.fillStyle = 'rgba(255,240,200,0.22)';
  ctx.fillRect(0, h * 0.64, w, h * 0.012);

  // 턴테이블 (2권)
  const tx = w * 0.385;
  ctx.fillStyle = '#231613';
  ctx.beginPath();
  ctx.roundRect(tx - w * 0.085, h * 0.565, w * 0.17, h * 0.08, h * 0.012);
  ctx.fill();
  ctx.fillStyle = '#0e0e12';
  ctx.beginPath();
  ctx.ellipse(tx - w * 0.012, h * 0.56, w * 0.062, h * 0.03, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  for (const k of [0.75, 0.52]) {
    ctx.beginPath();
    ctx.ellipse(tx - w * 0.012, h * 0.56, w * 0.062 * k, h * 0.03 * k, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  const spin = alive ? t * 2.4 : 0.6;
  ctx.fillStyle = rain ? '#9be7f2' : '#f2b85c';
  ctx.beginPath();
  ctx.ellipse(tx - w * 0.012, h * 0.56, w * 0.02, h * 0.01, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#231613';
  ctx.beginPath();
  ctx.ellipse(tx - w * 0.012 + Math.cos(spin) * w * 0.011, h * 0.56 + Math.sin(spin) * h * 0.005, w * 0.004, h * 0.003, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d8c7a4';
  ctx.lineWidth = Math.max(1.5, h * 0.008);
  ctx.beginPath();
  ctx.moveTo(tx + w * 0.066, h * 0.535);
  ctx.lineTo(tx + w * 0.02, h * 0.558);
  ctx.stroke();
  // 음표
  if (alive) {
    ctx.fillStyle = rain ? '#c7f4ff' : '#ffe3a1';
    ctx.font = `${Math.round(h * 0.07)}px serif`;
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.32 + i / 3) % 1;
      ctx.globalAlpha = Math.sin(k * Math.PI) * 0.9;
      ctx.fillText(i % 2 ? '♪' : '♫', tx + Math.sin(k * 5 + i * 2) * w * 0.02 - w * 0.01, h * (0.5 - k * 0.24));
    }
    ctx.globalAlpha = 1;
  }

  // 머그잔 (3권)
  const mx = w * 0.615;
  ctx.fillStyle = '#f6ebd4';
  ctx.beginPath();
  ctx.roundRect(mx - w * 0.04, h * 0.51, w * 0.08, h * 0.135, h * 0.016);
  ctx.fill();
  ctx.strokeStyle = '#f6ebd4';
  ctx.lineWidth = Math.max(2, h * 0.014);
  ctx.beginPath();
  ctx.arc(mx + w * 0.042, h * 0.575, h * 0.034, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.fillStyle = rain ? '#3c5a74' : '#9c522b';
  ctx.fillRect(mx - w * 0.04, h * 0.565, w * 0.08, h * 0.02);
  ctx.strokeStyle = 'rgba(255,250,240,0.75)';
  ctx.lineWidth = Math.max(1.5, h * 0.01);
  for (let i = 0; i < 3; i++) {
    const k = alive ? (t * 0.45 + i / 3) % 1 : 0.3 + i * 0.2;
    const sx = mx + (i - 1) * w * 0.02 + Math.sin(k * 6 + i) * w * 0.006;
    ctx.globalAlpha = Math.max(0, 0.9 - k);
    ctx.beginPath();
    ctx.moveTo(sx, h * (0.49 - k * 0.16));
    ctx.quadraticCurveTo(sx + w * 0.012, h * (0.46 - k * 0.16), sx, h * (0.43 - k * 0.16));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // OPEN 네온 (4권)
  const neon = rain ? '#8af4ff' : '#ffcf7d';
  const flick = alive ? 0.72 + 0.28 * Math.sin(t * 5.2) * Math.sin(t * 1.7) : 0.9;
  glow(ctx, w * 0.875, h * 0.36, h * 0.2, neon, 0.28 * flick);
  ctx.save();
  ctx.globalAlpha = flick;
  ctx.strokeStyle = neon;
  ctx.lineWidth = Math.max(2, h * 0.012);
  ctx.beginPath();
  ctx.roundRect(w * 0.795, h * 0.3, w * 0.16, h * 0.12, h * 0.02);
  ctx.stroke();
  ctx.fillStyle = rain ? '#d2fbff' : '#ffe9bd';
  ctx.font = `700 ${Math.round(h * 0.07)}px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OPEN', w * 0.875, h * 0.364);
  ctx.restore();
  // 커피링 코스터 (빗방울 판본)
  if (rain) {
    ctx.strokeStyle = 'rgba(155,231,242,0.6)';
    ctx.lineWidth = Math.max(1.5, h * 0.008);
    ctx.beginPath();
    ctx.ellipse(w * 0.87, h * 0.66, w * 0.035, h * 0.012, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** 《달빛 우체국》 — 보름달, 우체국, 빨간 우체통, 등대(항구) / 침엽수와 반딧불이(산림), 종이비행기 */
function paintPost(ctx: Ctx, w: number, h: number, ed: 0 | 1, t: number, alive: boolean): void {
  const forest = ed === 1;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, forest ? '#0c1f18' : '#0d1a34');
  sky.addColorStop(0.55, forest ? '#235040' : '#27508a');
  sky.addColorStop(0.75, forest ? '#3a6b4f' : '#c68a6e');
  sky.addColorStop(1, forest ? '#152b21' : '#173459');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  stars(ctx, w, h, 60, 0.46, '#fff5d1', t, 21);

  const mx = w * 0.77;
  const my = h * 0.23;
  glow(ctx, mx, my, h * 0.34, '#fff1bf', 0.5);
  ctx.fillStyle = '#fff5cf';
  ctx.beginPath();
  ctx.arc(mx, my, h * 0.095, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(214,196,150,0.5)';
  for (const [cx, cy, cr] of [[-0.03, -0.02, 0.022], [0.035, 0.03, 0.016], [0.0, 0.045, 0.012]] as const) {
    ctx.beginPath();
    ctx.arc(mx + h * cx, my + h * cy, h * cr, 0, Math.PI * 2);
    ctx.fill();
  }

  if (forest) {
    for (let layer = 0; layer < 3; layer++) {
      ctx.fillStyle = ['#1e4a36', '#173b2a', '#10261b'][layer];
      const base = h * (0.66 + layer * 0.05);
      const n = 26 - layer * 6;
      for (let i = 0; i <= n; i++) {
        const tx = (i / n) * w + (hash2(i, layer, 41) - 0.5) * w * 0.03;
        const th = h * (0.16 + hash2(i, layer + 5, 41) * 0.16) * (1 - layer * 0.12);
        const tw = th * 0.34;
        ctx.beginPath();
        ctx.moveTo(tx, base - th);
        ctx.lineTo(tx + tw, base + h * 0.02);
        ctx.lineTo(tx - tw, base + h * 0.02);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillRect(0, base, w, h - base);
    }
    for (let i = 0; i < 22; i++) {
      const fx = (hash2(i, 1, 43) * w + Math.sin(t * 0.7 + i) * w * 0.02 + w) % w;
      const fy = h * (0.42 + hash2(i, 2, 43) * 0.4) + Math.cos(t * 1.1 + i * 2) * h * 0.03;
      const a = alive ? 0.35 + 0.65 * Math.abs(Math.sin(t * 2.4 + i * 1.7)) : 0.5 + hash2(i, 3, 43) * 0.4;
      glow(ctx, fx, fy, h * 0.03, '#d9ff8f', a * 0.9);
      ctx.fillStyle = rgba('#f4ffd0', a);
      ctx.fillRect(fx - 1, fy - 1, Math.max(2, h * 0.008), Math.max(2, h * 0.008));
    }
  } else {
    // 바다와 달빛 윤슬
    ctx.fillStyle = '#12294b';
    ctx.fillRect(0, h * 0.64, w, h * 0.36);
    for (let i = 0; i < 12; i++) {
      const gy = h * (0.66 + i * 0.027);
      const gw = h * (0.2 - i * 0.012) * (0.75 + 0.25 * Math.sin(t * 2.4 + i * 1.3));
      ctx.fillStyle = `rgba(255,228,148,${0.62 - i * 0.04})`;
      ctx.fillRect(mx - gw / 2 + Math.sin(t * 1.6 + i) * h * 0.012, gy, gw, Math.max(1.5, h * 0.008));
    }
    ctx.strokeStyle = 'rgba(160,200,240,0.28)';
    ctx.lineWidth = Math.max(1, h * 0.005);
    for (let i = 0; i < 9; i++) {
      const y = h * (0.7 + i * 0.033);
      ctx.beginPath();
      for (let x = 0; x <= w; x += w / 24) {
        const yy = y + Math.sin(x * 0.03 + t * 1.5 + i * 2) * h * 0.006;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    // 등대 (1권)
    const lx = w * 0.085;
    const beam = alive ? 0.5 + 0.5 * Math.sin(t * 1.3) : 0.62;
    const bg = ctx.createLinearGradient(lx, h * 0.3, w * (0.4 + beam * 0.5), h * 0.22);
    bg.addColorStop(0, 'rgba(255,238,165,0.7)');
    bg.addColorStop(1, 'rgba(255,238,165,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(lx, h * 0.3);
    ctx.lineTo(w * (0.55 + beam * 0.45), h * (0.1 + beam * 0.14));
    ctx.lineTo(w * (0.55 + beam * 0.45), h * (0.32 + beam * 0.14));
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a3f4c';
    ctx.beginPath();
    ctx.moveTo(lx - w * 0.06, h * 0.7);
    ctx.quadraticCurveTo(lx, h * 0.6, lx + w * 0.07, h * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ece5d6';
    ctx.beginPath();
    ctx.moveTo(lx - h * 0.045, h * 0.66);
    ctx.lineTo(lx - h * 0.028, h * 0.33);
    ctx.lineTo(lx + h * 0.028, h * 0.33);
    ctx.lineTo(lx + h * 0.045, h * 0.66);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c84b3c';
    ctx.fillRect(lx - h * 0.037, h * 0.45, h * 0.074, h * 0.045);
    ctx.fillRect(lx - h * 0.034, h * 0.285, h * 0.068, h * 0.03);
    ctx.fillStyle = '#fff3b0';
    ctx.fillRect(lx - h * 0.02, h * 0.305, h * 0.04, h * 0.03);
  }

  // 부두/길
  ctx.fillStyle = forest ? '#2a2018' : '#3b3340';
  ctx.fillRect(w * 0.26, h * 0.7, w * 0.5, h * 0.035);

  // 우체국 (3~4권)
  const bx = w * 0.43;
  const bw = w * 0.2;
  ctx.fillStyle = forest ? '#7d5b42' : '#d8c5a8';
  ctx.fillRect(bx, h * 0.5, bw, h * 0.2);
  ctx.fillStyle = '#a83c32';
  ctx.beginPath();
  ctx.moveTo(bx - w * 0.015, h * 0.5);
  ctx.lineTo(bx + bw / 2, h * 0.385);
  ctx.lineTo(bx + bw + w * 0.015, h * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2b1f1c';
  ctx.fillRect(bx + bw * 0.44, h * 0.59, bw * 0.14, h * 0.11);
  const lit = alive ? 0.8 + 0.2 * Math.sin(t * 3) : 0.92;
  for (const k of [0.1, 0.72]) {
    glow(ctx, bx + bw * (k + 0.09), h * 0.6, h * 0.08, '#ffd978', 0.5 * lit);
    ctx.fillStyle = rgba('#ffdf85', lit);
    ctx.fillRect(bx + bw * k, h * 0.56, bw * 0.18, h * 0.075);
    ctx.strokeStyle = '#5b3a2a';
    ctx.lineWidth = Math.max(1, h * 0.006);
    ctx.strokeRect(bx + bw * k, h * 0.56, bw * 0.18, h * 0.075);
  }
  ctx.fillStyle = '#fff5d1';
  ctx.font = `700 ${Math.round(h * 0.05)}px ${TITLE_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('우체국', bx + bw / 2, h * 0.528);

  // 빨간 우체통 (2권)
  const px = w * 0.3;
  ctx.fillStyle = '#c23b2e';
  ctx.beginPath();
  ctx.roundRect(px - h * 0.04, h * 0.55, h * 0.08, h * 0.15, [h * 0.04, h * 0.04, 0, 0]);
  ctx.fill();
  ctx.fillStyle = '#2b1210';
  ctx.fillRect(px - h * 0.026, h * 0.6, h * 0.052, h * 0.012);
  ctx.fillStyle = '#8a2a21';
  ctx.fillRect(px - h * 0.048, h * 0.69, h * 0.096, h * 0.018);
  const blink = alive ? 0.4 + 0.6 * Math.abs(Math.sin(t * 2.6)) : 0.85;
  glow(ctx, px, h * 0.535, h * 0.06, '#ffe58f', 0.8 * blink);
  ctx.fillStyle = rgba('#fff0b0', blink);
  ctx.beginPath();
  ctx.arc(px, h * 0.535, h * 0.014, 0, Math.PI * 2);
  ctx.fill();

  // 줄전구
  ctx.strokeStyle = 'rgba(30,22,18,0.7)';
  ctx.lineWidth = Math.max(1, h * 0.005);
  ctx.beginPath();
  ctx.moveTo(bx + bw, h * 0.47);
  ctx.quadraticCurveTo(w * 0.8, h * 0.56, w * 0.95, h * 0.44);
  ctx.stroke();
  ctx.fillStyle = '#3a2a22';
  ctx.fillRect(w * 0.948, h * 0.44, w * 0.006, h * 0.27);
  for (let i = 0; i < 7; i++) {
    const k = (i + 0.5) / 7;
    const lx2 = bx + bw + (w * 0.95 - bx - bw) * k;
    const ly2 = h * (0.47 + (0.44 - 0.47) * k) + Math.sin(k * Math.PI) * h * 0.06;
    const a = alive ? 0.5 + 0.5 * Math.abs(Math.sin(t * 2 + i * 0.9)) : 0.85;
    glow(ctx, lx2, ly2, h * 0.035, forest ? '#c8f593' : '#ffd978', a * 0.8);
    ctx.fillStyle = rgba('#fff7dc', a);
    ctx.beginPath();
    ctx.arc(lx2, ly2, h * 0.009, 0, Math.PI * 2);
    ctx.fill();
  }

  // 종이비행기
  const fly = alive ? (t * 0.09) % 1.25 : 0.24;
  const ax = w * (fly - 0.1);
  const ay = h * (0.36 - Math.sin(fly * Math.PI) * 0.16);
  ctx.setLineDash([h * 0.012, h * 0.016]);
  ctx.strokeStyle = 'rgba(255,245,220,0.5)';
  ctx.lineWidth = Math.max(1, h * 0.004);
  ctx.beginPath();
  ctx.moveTo(ax - w * 0.1, ay + h * 0.045);
  ctx.quadraticCurveTo(ax - w * 0.05, ay + h * 0.04, ax, ay);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#fffaf0';
  ctx.beginPath();
  ctx.moveTo(ax + h * 0.06, ay - h * 0.012);
  ctx.lineTo(ax - h * 0.03, ay - h * 0.03);
  ctx.lineTo(ax - h * 0.012, ay);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d9cdb6';
  ctx.beginPath();
  ctx.moveTo(ax + h * 0.06, ay - h * 0.012);
  ctx.lineTo(ax - h * 0.012, ay);
  ctx.lineTo(ax - h * 0.02, ay + h * 0.024);
  ctx.closePath();
  ctx.fill();
}

function ridge(ctx: Ctx, w: number, h: number, base: number, amp: number, seed: number, jag: number): void {
  ctx.beginPath();
  ctx.moveTo(0, h);
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const y =
      base -
      amp *
        (0.55 * Math.sin(u * 5.1 + seed) +
          0.3 * Math.sin(u * 11.7 + seed * 2.3) +
          jag * (hash2(i, seed | 0, 77) - 0.5) +
          0.5);
    ctx.lineTo(u * w, h * y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

/** 《설악산 사계》 — 겹겹의 능선, 케이블카, 폭포, 사계절 숲(단풍) / 설경, 정자 */
function paintSeorak(ctx: Ctx, w: number, h: number, ed: 0 | 1, t: number, alive: boolean): void {
  const snow = ed === 1;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, snow ? '#2d4b6e' : '#5e2a22');
  sky.addColorStop(0.45, snow ? '#8db5d4' : '#d6744a');
  sky.addColorStop(0.8, snow ? '#e4f0fa' : '#f4c27c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const sx = w * 0.64;
  glow(ctx, sx, h * 0.24, h * 0.36, snow ? '#ffffff' : '#ffe9b0', 0.6);
  ctx.fillStyle = snow ? '#f7fbff' : '#ffe3a3';
  ctx.beginPath();
  ctx.arc(sx, h * 0.24, h * 0.085, 0, Math.PI * 2);
  ctx.fill();

  // 구름
  ctx.fillStyle = 'rgba(255,250,242,0.55)';
  for (let i = 0; i < 6; i++) {
    const cx = ((hash2(i, 1, 51) * 1.3 + t * (alive ? 0.012 + i * 0.002 : 0)) % 1.3) * w - w * 0.15;
    const cy = h * (0.16 + hash2(i, 2, 51) * 0.2);
    const cw = w * (0.07 + hash2(i, 3, 51) * 0.06);
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, h * 0.035, h * 0.018);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(cx + cw * 0.2, cy - h * 0.018, cw * 0.5, h * 0.035, h * 0.018);
    ctx.fill();
  }

  // 먼 능선
  ctx.fillStyle = snow ? '#7f9fbb' : '#9a4a36';
  ridge(ctx, w, h, 0.56, 0.2, 1.7, 0.1);
  // 울산바위 같은 암봉
  ctx.fillStyle = snow ? '#5c7c99' : '#7a3328';
  ridge(ctx, w, h, 0.62, 0.24, 4.2, 0.28);
  if (snow) {
    ctx.fillStyle = 'rgba(245,250,255,0.75)';
    ridge(ctx, w, h, 0.5, 0.11, 4.2, 0.28);
    ctx.fillStyle = '#5c7c99';
    ridge(ctx, w, h, 0.66, 0.2, 4.2, 0.2);
  }

  // 케이블카
  const c0x = w * 0.2;
  const c0y = h * 0.46;
  const c1x = w * 0.74;
  const c1y = h * 0.27;
  ctx.strokeStyle = 'rgba(30,22,18,0.65)';
  ctx.lineWidth = Math.max(1, h * 0.005);
  ctx.beginPath();
  ctx.moveTo(c0x, c0y);
  ctx.lineTo(c1x, c1y);
  ctx.stroke();
  const ck = alive ? 0.5 + 0.45 * Math.sin(t * 0.5) : 0.42;
  const cx2 = c0x + (c1x - c0x) * ck;
  const cy2 = c0y + (c1y - c0y) * ck;
  ctx.fillStyle = '#e84d35';
  ctx.beginPath();
  ctx.roundRect(cx2 - h * 0.03, cy2 + h * 0.012, h * 0.06, h * 0.042, h * 0.008);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(cx2 - h * 0.022, cy2 + h * 0.02, h * 0.044, h * 0.014);

  // 가까운 능선
  ctx.fillStyle = snow ? '#dfeaf4' : '#c9532c';
  ridge(ctx, w, h, 0.76, 0.2, 7.9, 0.08);
  ctx.fillStyle = snow ? '#3a546b' : '#4a1f19';
  ctx.fillRect(0, h * 0.84, w, h * 0.16);

  // 폭포
  ctx.fillStyle = snow ? '#c4e6ff' : '#bfeef5';
  ctx.fillRect(w * 0.545, h * 0.6, w * 0.012, h * 0.26);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 6; i++) {
    const fy = h * 0.6 + (((i / 6 + t * (alive ? 0.5 : 0)) % 1) * h * 0.26);
    ctx.fillRect(w * 0.547, fy, w * 0.008, h * 0.018);
  }

  // 사계절 숲: 왼쪽부터 봄 → 여름 → 가을 → 겨울
  const seasons = [
    ['#f3b6c4', '#9ccf8f', '#f7d7de'],
    ['#3f7d4c', '#5c9a5d', '#2f6340'],
    ['#e2632d', '#f0a23a', '#b83c22'],
    ['#eef5fb', '#b9cfe0', '#ffffff'],
  ];
  for (let i = 0; i < 46; i++) {
    const u = (i + hash2(i, 1, 61) * 0.7) / 46;
    const band = snow ? 3 : Math.min(3, Math.floor(u * 4));
    const col = seasons[band][Math.floor(hash2(i, 2, 61) * 3)];
    const tx = u * w;
    const ty = h * (0.8 + hash2(i, 3, 61) * 0.07);
    const r = h * (0.03 + hash2(i, 4, 61) * 0.022);
    ctx.fillStyle = '#3a2418';
    ctx.fillRect(tx - h * 0.004, ty, h * 0.008, r * 1.3);
    ctx.fillStyle = col;
    if (band === 3 || hash2(i, 5, 61) > 0.6) {
      ctx.beginPath();
      ctx.moveTo(tx, ty - r * 1.8);
      ctx.lineTo(tx + r, ty + r * 0.4);
      ctx.lineTo(tx - r, ty + r * 0.4);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(tx, ty - r * 0.3, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 정자 (8권)
  const gx = w * 0.9;
  ctx.fillStyle = '#2a1712';
  ctx.fillRect(gx - h * 0.045, h * 0.74, h * 0.012, h * 0.1);
  ctx.fillRect(gx + h * 0.033, h * 0.74, h * 0.012, h * 0.1);
  ctx.beginPath();
  ctx.moveTo(gx - h * 0.085, h * 0.745);
  ctx.quadraticCurveTo(gx, h * 0.66, gx + h * 0.085, h * 0.745);
  ctx.closePath();
  ctx.fill();

  // 낙엽 / 눈
  const flakes = alive ? 42 : 20;
  for (let i = 0; i < flakes; i++) {
    const fx = (hash2(i, 1, 71) * w + Math.sin(t * 0.9 + i) * w * 0.02 + w) % w;
    const fy = ((hash2(i, 2, 71) + t * (alive ? 0.07 + hash2(i, 3, 71) * 0.06 : 0)) % 1) * h;
    if (snow) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(fx, fy, Math.max(1, h * (0.004 + hash2(i, 4, 71) * 0.006)), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = ['#ffad42', '#e84d35', '#ffd067'][i % 3];
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(t * 1.5 + i);
      ctx.fillRect(-h * 0.008, -h * 0.005, h * 0.016, h * 0.01);
      ctx.restore();
    }
  }
}

/** 세트 전체가 한 장으로 이어지는 책등 풍경. alive=true 면 완성 후 '살아 움직이는' 버전. */
export function paintPanorama(ctx: Ctx, w: number, h: number, setId: SetId, ed: 0 | 1, t: number, alive: boolean): void {
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  if (setId === 'cafe') paintCafe(ctx, w, h, ed, t, alive);
  else if (setId === 'post') paintPost(ctx, w, h, ed, t, alive);
  else paintSeorak(ctx, w, h, ed, t, alive);
  ctx.restore();
}

// ---------------------------------------------------------- 책등 / 표지

function verticalTitle(ctx: Ctx, text: string, cx: number, top: number, bottom: number, size: number, color: string): void {
  const chars = [...text.replace(/\s+/g, '')];
  const step = Math.min(size * 1.12, (bottom - top) / chars.length);
  const fontSize = Math.min(size, step * 0.94);
  ctx.fillStyle = color;
  ctx.font = `700 ${fontSize.toFixed(1)}px ${TITLE_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const start = top + ((bottom - top) - step * chars.length) / 2 + step / 2;
  chars.forEach((ch, i) => ctx.fillText(ch, cx, start + i * step));
}

function spineShade(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, 'rgba(10,6,4,0.42)');
  g.addColorStop(0.12, 'rgba(255,248,232,0.14)');
  g.addColorStop(0.5, 'rgba(255,248,232,0)');
  g.addColorStop(0.9, 'rgba(10,6,4,0.08)');
  g.addColorStop(1, 'rgba(10,6,4,0.4)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

function paintSetSpine(ctx: Ctx, x: number, y: number, w: number, h: number, spec: BookSpec, pano: HTMLCanvasElement): void {
  const sliceW = pano.width / spec.totalVolumes;
  ctx.drawImage(pano, (spec.volume - 1) * sliceW, 0, sliceW, pano.height, x, y, w, h);
  // 위·아래 띠: 판본 색 + 문양 + 권차
  ctx.fillStyle = rgba(spec.secondaryHex, 0.86);
  ctx.fillRect(x, y, w, h * 0.115);
  ctx.fillRect(x, y + h * 0.905, w, h * 0.095);
  ctx.fillStyle = spec.accentHex;
  ctx.fillRect(x, y + h * 0.115, w, Math.max(2, h * 0.006));
  ctx.fillRect(x, y + h * 0.899, w, Math.max(2, h * 0.006));
  drawSymbol(ctx, spec.symbol, x + w / 2, y + h * 0.058, h * 0.034, spec.accentHex);
  ctx.fillStyle = spec.accentHex;
  ctx.font = `700 ${Math.round(h * 0.06)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(spec.volume), x + w / 2, y + h * 0.955);
  spineShade(ctx, x, y, w, h);
}

function paintStandaloneSpine(ctx: Ctx, x: number, y: number, w: number, h: number, spec: BookSpec, seed: number): void {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, spec.secondaryHex);
  g.addColorStop(0.2, spec.colorHex);
  g.addColorStop(0.8, spec.colorHex);
  g.addColorStop(1, spec.secondaryHex);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  paperGrain(ctx, x, y, w, h, seed, 0.09);
  // 등 띠
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  for (const k of [0.1, 0.2, 0.8, 0.9]) ctx.fillRect(x, y + h * k, w, h * 0.012);
  ctx.fillStyle = spec.accentHex;
  for (const k of [0.118, 0.218, 0.786, 0.886]) ctx.fillRect(x + w * 0.1, y + h * k, w * 0.8, Math.max(1, h * 0.004));
  // 문양 메달
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h * 0.15, w * 0.3, 0, Math.PI * 2);
  ctx.fill();
  drawSymbol(ctx, spec.symbol, x + w / 2, y + h * 0.15, w * 0.2, spec.accentHex);
  // 세로 제목 라벨
  ctx.fillStyle = 'rgba(252,245,228,0.93)';
  ctx.fillRect(x + w * 0.2, y + h * 0.25, w * 0.6, h * 0.5);
  ctx.strokeStyle = spec.secondaryHex;
  ctx.lineWidth = Math.max(1, w * 0.02);
  ctx.strokeRect(x + w * 0.23, y + h * 0.258, w * 0.54, h * 0.484);
  verticalTitle(ctx, spec.title, x + w / 2, y + h * 0.27, y + h * 0.73, w * 0.36, spec.secondaryHex);
  drawSymbol(ctx, spec.symbol, x + w / 2, y + h * 0.845, w * 0.1, spec.accentHex);
  spineShade(ctx, x, y, w, h);
}

function wrapTitle(ctx: Ctx, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function paintCover(ctx: Ctx, x: number, y: number, w: number, h: number, spec: BookSpec, pano: HTMLCanvasElement | null, seed: number): void {
  ctx.fillStyle = spec.colorHex;
  ctx.fillRect(x, y, w, h);
  paperGrain(ctx, x, y, w, h, seed, 0.08);
  // 책등 쪽 홈
  ctx.fillStyle = spec.secondaryHex;
  ctx.fillRect(x, y, w * 0.1, h);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x + w * 0.1, y, w * 0.016, h);
  // 이중 테두리
  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = Math.max(1.5, w * 0.016);
  ctx.strokeRect(x + w * 0.17, y + h * 0.05, w * 0.76, h * 0.9);
  ctx.lineWidth = Math.max(1, w * 0.007);
  ctx.strokeRect(x + w * 0.2, y + h * 0.07, w * 0.7, h * 0.86);

  const cx = x + w * 0.55;
  // 표지는 책마다 가로세로 비가 달라 글자가 늘어나지 않게 보정한다.
  const stretch = (w / h) / (spec.depth / spec.height);
  if (pano && spec.setId) {
    const sliceW = pano.width / spec.totalVolumes;
    const aw = w * 0.6;
    const ah = h * 0.42;
    ctx.drawImage(pano, (spec.volume - 1) * sliceW, pano.height * 0.08, sliceW, pano.height * 0.8, cx - aw / 2, y + h * 0.12, aw, ah);
    ctx.strokeStyle = spec.accentHex;
    ctx.lineWidth = Math.max(1, w * 0.01);
    ctx.strokeRect(cx - aw / 2, y + h * 0.12, aw, ah);
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(cx, y + h * 0.32, w * 0.24, (w * 0.24) / stretch, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(cx, y + h * 0.32);
    ctx.scale(1, 1 / stretch);
    drawSymbol(ctx, spec.symbol, 0, 0, w * 0.17, spec.accentHex);
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(252,244,224,0.92)';
  ctx.fillRect(x + w * 0.24, y + h * 0.6, w * 0.62, h * 0.24);
  ctx.save();
  ctx.translate(cx, y + h * 0.72);
  ctx.scale(stretch, 1);
  const size = h * 0.066;
  ctx.font = `700 ${size.toFixed(1)}px ${TITLE_FONT}`;
  ctx.fillStyle = spec.secondaryHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const title = spec.setId ? SETS[spec.setId].title : spec.title;
  const lines = wrapTitle(ctx, title, (w * 0.56) / stretch);
  lines.forEach((line, i) => ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * size * 1.18));
  ctx.restore();

  ctx.save();
  ctx.translate(cx, y + h * 0.895);
  ctx.scale(stretch, 1);
  ctx.fillStyle = spec.accentHex;
  ctx.font = `700 ${(h * 0.05).toFixed(1)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.setId ? `VOL. ${spec.volume}` : 'FOLIO', 0, 0);
  ctx.restore();
}

function paintPages(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = '#efe6cf';
  ctx.fillRect(x, y, w, h);
  // 낱장 결은 세로 줄 (표지와 나란한 방향)
  ctx.fillStyle = 'rgba(120,96,64,0.22)';
  for (let i = 0; i < w; i += 3) ctx.fillRect(x + i, y, 1, h);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 1; i < w; i += 9) ctx.fillRect(x + i, y, 1, h);
}

// ---------------------------------------------------------------- 아틀라스

export const ATLAS_SIZE = 2048;
const CELL_W = 256;
const CELL_H = 340;
const COLS = 8;

/** 셀 안의 면별 영역 (px). 한 권 = 한 셀: 표지 + 책등 + 종이 단면 */
export const FACE = {
  cover: { x: 3, y: 3, w: 144, h: 204 },
  spine: { x: 153, y: 3, w: 100, h: 334 },
  pages: { x: 3, y: 215, w: 144, h: 120 },
  /** 뒤표지: 표지의 무늬 없는 천 부분만 쓴다 */
  back: { x: 4, y: 20, w: 8, h: 170 },
} as const;

const panoCache = new Map<string, HTMLCanvasElement>();

/** 판본별 정적 파노라마 (책등 조각의 원본). */
export function staticPanorama(setId: SetId, ed: 0 | 1): HTMLCanvasElement {
  const key = `${setId}:${ed}`;
  let c = panoCache.get(key);
  if (!c) {
    const set = SETS[setId];
    c = makeCanvas(set.totalVolumes * 128, 420);
    const ctx = c.getContext('2d') as Ctx;
    paintPanorama(ctx, c.width, c.height, setId, ed, 0, false);
    paperGrain(ctx, 0, 0, c.width, c.height, 7, 0.05);
    panoCache.set(key, c);
  }
  return c;
}

export function clearPanoramaCache(): void {
  panoCache.clear();
}

export function cellOrigin(design: number): { x: number; y: number } {
  return { x: (design % COLS) * CELL_W, y: Math.floor(design / COLS) * CELL_H };
}

/** 48개 디자인을 한 장의 텍스처로 굽는다 → 책 전체가 드로콜 1번. */
export function buildAtlas(target?: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = target ?? makeCanvas(ATLAS_SIZE, ATLAS_SIZE);
  const ctx = canvas.getContext('2d') as Ctx;
  ctx.fillStyle = '#efe6cf';
  ctx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
  DESIGNS.forEach((spec, index) => {
    const o = cellOrigin(index);
    const pano = spec.setId ? staticPanorama(spec.setId, spec.editionIndex) : null;
    paintCover(ctx, o.x + FACE.cover.x, o.y + FACE.cover.y, FACE.cover.w, FACE.cover.h, spec, pano, index + 3);
    if (pano) paintSetSpine(ctx, o.x + FACE.spine.x, o.y + FACE.spine.y, FACE.spine.w, FACE.spine.h, spec, pano);
    else paintStandaloneSpine(ctx, o.x + FACE.spine.x, o.y + FACE.spine.y, FACE.spine.w, FACE.spine.h, spec, index + 9);
    paintPages(ctx, o.x + FACE.pages.x, o.y + FACE.pages.y, FACE.pages.w, FACE.pages.h);
  });
  return canvas;
}

/** HUD 용 책등 썸네일 (data URL). */
export function spineThumb(design: number): string {
  const spec = DESIGNS[design];
  const c = makeCanvas(40, 120);
  const ctx = c.getContext('2d') as Ctx;
  if (spec.setId) paintSetSpine(ctx, 0, 0, 40, 120, spec, staticPanorama(spec.setId, spec.editionIndex));
  else paintStandaloneSpine(ctx, 0, 0, 40, 120, spec, design + 9);
  return c.toDataURL('image/png');
}
