/**
 * 절차적 재질 텍스처 — 나뭇결, 헤링본 마루, 러그, 벽지, 니트, 창밖 풍경, 소품 스프라이트.
 * 시드 Rng 를 받아 그리므로 같은 시드면 같은 방이 나온다.
 */
import * as THREE from 'three';
import { Rng, hash2 } from '../core/rng';
import type { SetId } from '../data/catalog';
import { TITLE_FONT, rgba } from './paint';

type Ctx = CanvasRenderingContext2D;

function canvasOf(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d') as Ctx];
}

export function toTexture(canvas: HTMLCanvasElement, repeat = false): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

function shade(hex: string, amount: number): string {
  const v = parseInt(hex.slice(1), 16);
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((v >> s) & 255) * (1 + amount))));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

/** 나뭇결: 결은 가로(U) 방향으로 흐른다. */
export function woodCanvas(rng: Rng, base: string, grain: string): HTMLCanvasElement {
  const size = 512;
  const [c, ctx] = canvasOf(size, size);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // 판재 띠
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = shade(base, rng.range(-0.07, 0.07));
    ctx.fillRect(0, i * 128, size, 128);
  }
  ctx.strokeStyle = grain;
  for (let i = 0; i < 120; i++) {
    const y = rng.next() * size;
    const amp = rng.range(1.5, 5);
    const freq = rng.range(0.008, 0.025);
    const phase = rng.next() * 6.28;
    ctx.globalAlpha = rng.range(0.05, 0.22);
    ctx.lineWidth = rng.range(0.6, 2.2);
    ctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      // 좌우 끝에서 같은 높이로 만나 이음매가 보이지 않게 한다.
      const yy = y + Math.sin((x / size) * Math.PI * 2 * Math.round(freq * size / 6.28) + phase) * amp;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // 옹이
  for (let i = 0; i < 3; i++) {
    const kx = rng.range(60, size - 60);
    const ky = rng.range(40, size - 40);
    for (let r = 14; r > 2; r -= 3) {
      ctx.globalAlpha = 0.14;
      ctx.beginPath();
      ctx.ellipse(kx, ky, r * 1.8, r, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(40,24,12,0.35)';
  for (let i = 0; i < 4; i++) ctx.fillRect(0, i * 128, size, 2);
  return c;
}

/** 90° 헤링본 마루 (W=32px, L=4W, 256px 주기로 이어진다). */
export function floorCanvas(rng: Rng): HTMLCanvasElement {
  const size = 512;
  const [c, ctx] = canvasOf(size, size);
  const W = 32;
  const n = 4;
  const tones = ['#c2935f', '#b98753', '#cb9d69', '#b17d4b', '#c59761'];
  const plank = (x: number, y: number, w: number, h: number, key: number): void => {
    const tone = tones[Math.floor(hash2(key, 3, 9) * tones.length)];
    ctx.fillStyle = tone;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(70,40,18,0.16)';
    ctx.lineWidth = 1;
    const horizontal = w > h;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      if (horizontal) {
        const yy = y + (h * i) / 5 + (hash2(key, i, 4) - 0.5) * 3;
        ctx.moveTo(x, yy);
        ctx.lineTo(x + w, yy + (hash2(key, i + 9, 4) - 0.5) * 3);
      } else {
        const xx = x + (w * i) / 5 + (hash2(key, i, 4) - 0.5) * 3;
        ctx.moveTo(xx, y);
        ctx.lineTo(xx + (hash2(key, i + 9, 4) - 0.5) * 3, y + h);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(58,32,14,0.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.fillStyle = 'rgba(255,236,200,0.08)';
    ctx.fillRect(x + 1, y + 1, w - 2, horizontal ? 2 : h - 2);
  };
  const periodKey = (v: number): number => ((v % 8) + 8) % 8;
  for (let d = -20; d < 36; d++) {
    for (let m = -3; m < 4; m++) {
      const hx = (d + m * 2 * n) * W;
      const hy = d * W;
      plank(hx, hy, n * W, W, periodKey(d) * 16 + 1);
      plank(hx + n * W, (d - n + 1) * W, W, n * W, periodKey(d) * 16 + 2);
    }
  }
  // 생활 흠집
  ctx.strokeStyle = 'rgba(255,240,210,0.1)';
  for (let i = 0; i < 40; i++) {
    const x = rng.next() * size;
    const y = rng.next() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng.range(-18, 18), y + rng.range(-18, 18));
    ctx.stroke();
  }
  return c;
}

/** 둥근 러그: 동심원 무늬 + 술. 원 밖은 투명. */
export function rugCanvas(rng: Rng): HTMLCanvasElement {
  const size = 768;
  const [c, ctx] = canvasOf(size, size);
  const cx = size / 2;
  const R = size / 2 - 22;
  // 술
  ctx.strokeStyle = '#e9dfc8';
  ctx.lineWidth = 3;
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * Math.PI * 2;
    const len = 14 + rng.next() * 8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (R - 2), cx + Math.sin(a) * (R - 2));
    ctx.lineTo(cx + Math.cos(a + 0.01) * (R + len), cx + Math.sin(a + 0.01) * (R + len));
    ctx.stroke();
  }
  const rings: Array<[number, string]> = [
    [1.0, '#3d5a4c'],
    [0.93, '#e6dcc4'],
    [0.9, '#a8553a'],
    [0.84, '#e6dcc4'],
    [0.8, '#4f7260'],
    [0.5, '#e6dcc4'],
    [0.46, '#c9a24a'],
    [0.42, '#3d5a4c'],
    [0.16, '#e6dcc4'],
  ];
  for (const [k, color] of rings) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cx, R * k, 0, Math.PI * 2);
    ctx.fill();
  }
  // 꽃잎 무늬 띠
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * R * 0.65, cx + Math.sin(a) * R * 0.65);
    ctx.rotate(a + Math.PI / 2);
    // 책이 주인공이라 무늬는 바탕과 비슷한 톤으로 눌러 둔다.
    ctx.fillStyle = i % 2 ? '#5f8570' : '#456755';
    ctx.beginPath();
    ctx.ellipse(0, 0, R * 0.045, R * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.fillStyle = '#4c6e5c';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * R * 0.29, cx + Math.sin(a) * R * 0.29, R * 0.03, 0, Math.PI * 2);
    ctx.fill();
  }
  // 직조 결
  ctx.globalCompositeOperation = 'source-atop';
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = `rgba(0,0,0,${0.03 + hash2(0, y, 3) * 0.05})`;
    ctx.fillRect(0, y, size, 1);
  }
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

/** 벽지: 차분한 초록 바탕에 잔가지 무늬. */
export function wallCanvas(rng: Rng): HTMLCanvasElement {
  const size = 256;
  const [c, ctx] = canvasOf(size, size);
  ctx.fillStyle = '#5f7566';
  ctx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 32) {
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    ctx.fillRect(x, 0, 16, size);
  }
  const sprig = (x: number, y: number, flip: number): void => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(flip, 1);
    ctx.strokeStyle = 'rgba(226,214,170,0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 16);
    ctx.quadraticCurveTo(4, 0, 0, -16);
    ctx.stroke();
    ctx.fillStyle = 'rgba(226,214,170,0.45)';
    for (const [lx, ly, rot] of [[5, 6, 0.7], [-5, -1, -0.7], [5, -8, 0.7]] as const) {
      ctx.beginPath();
      ctx.ellipse(lx, ly, 6, 2.6, rot, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      sprig(col * 64 + (row % 2 ? 48 : 16), row * 64 + 32, (row + col) % 2 ? 1 : -1);
    }
  }
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(0,0,0,${rng.next() * 0.05})`;
    ctx.fillRect(rng.next() * size, rng.next() * size, 2, 2);
  }
  return c;
}

/** 니트 소매 */
export function knitCanvas(): HTMLCanvasElement {
  const [c, ctx] = canvasOf(64, 64);
  ctx.fillStyle = '#c99a3c';
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = 'rgba(96,62,12,0.5)';
  ctx.lineWidth = 2;
  for (let y = -4; y < 68; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 4, y + 6);
      ctx.lineTo(x + 8, y);
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(255,236,170,0.14)';
  for (let x = 0; x < 64; x += 8) ctx.fillRect(x + 3, 0, 2, 64);
  return c;
}

/**
 * 창밖 풍경. 완성한 세트가 창밖에 나타난다:
 * 우체국 → 바다와 등대, 설악 → 단풍 능선, 다방 → 해 질 녘 하늘과 별.
 */
export function paintVista(ctx: Ctx, w: number, h: number, completed: readonly SetId[], t: number): void {
  const cafe = completed.includes('cafe');
  const post = completed.includes('post');
  const seorak = completed.includes('seorak');
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  if (cafe) {
    sky.addColorStop(0, '#2c3f6e');
    sky.addColorStop(0.55, '#d98c6a');
    sky.addColorStop(1, '#f1c690');
  } else {
    sky.addColorStop(0, '#8fb6d4');
    sky.addColorStop(0.6, '#dfe9e2');
    sky.addColorStop(1, '#f1e2bf');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  if (cafe) {
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = `rgba(255,240,190,${0.4 + 0.6 * Math.abs(Math.sin(t * 1.4 + i))})`;
      ctx.fillRect(hash2(i, 1, 81) * w, hash2(i, 2, 81) * h * 0.4, 2.5, 2.5);
    }
  }
  ctx.fillStyle = cafe ? '#ffe6a8' : '#fff9e6';
  ctx.beginPath();
  ctx.arc(w * 0.68, h * 0.24, w * 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,252,244,0.7)';
  for (let i = 0; i < 3; i++) {
    const x = ((hash2(i, 5, 82) + t * 0.01) % 1.3) * w - w * 0.15;
    ctx.beginPath();
    ctx.roundRect(x, h * (0.14 + i * 0.09), w * 0.42, h * 0.035, h * 0.02);
    ctx.fill();
  }

  // 먼 언덕
  ctx.fillStyle = seorak ? '#a3492f' : '#8aa58c';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.62);
  ctx.lineTo(w * 0.22, h * (seorak ? 0.4 : 0.5));
  ctx.lineTo(w * 0.48, h * 0.57);
  ctx.lineTo(w * 0.74, h * (seorak ? 0.36 : 0.48));
  ctx.lineTo(w, h * 0.6);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  if (seorak) {
    ctx.fillStyle = '#d9632e';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.lineTo(w * 0.34, h * 0.52);
    ctx.lineTo(w * 0.62, h * 0.66);
    ctx.lineTo(w, h * 0.5);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  }

  if (post) {
    ctx.fillStyle = '#2b5c86';
    ctx.fillRect(0, h * 0.7, w, h * 0.3);
    ctx.fillStyle = 'rgba(255,240,190,0.55)';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(w * 0.5 + Math.sin(t * 2 + i) * 4, h * (0.73 + i * 0.04), w * (0.34 - i * 0.04), 2.5);
    }
    ctx.fillStyle = '#f3ece0';
    ctx.fillRect(w * 0.16, h * 0.5, w * 0.1, h * 0.2);
    ctx.fillStyle = '#c84b3c';
    ctx.fillRect(w * 0.15, h * 0.47, w * 0.12, h * 0.035);
    ctx.fillStyle = `rgba(255,236,150,${0.6 + 0.4 * Math.sin(t * 3)})`;
    ctx.beginPath();
    ctx.arc(w * 0.21, h * 0.455, w * 0.05, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 동네 지붕
    for (let i = 0; i < 5; i++) {
      const x = (i / 5) * w;
      const hh = h * (0.12 + hash2(i, 1, 83) * 0.1);
      ctx.fillStyle = ['#c9b79a', '#b9a488', '#d6c6ab'][i % 3];
      ctx.fillRect(x, h * 0.86 - hh, w / 5 - 2, hh + h * 0.14);
      ctx.fillStyle = '#9b4c38';
      ctx.beginPath();
      ctx.moveTo(x - 2, h * 0.86 - hh);
      ctx.lineTo(x + w / 10, h * 0.8 - hh);
      ctx.lineTo(x + w / 5, h * 0.86 - hh);
      ctx.closePath();
      ctx.fill();
    }
  }
}

/** 책장 위에 앉은 치즈 고양이 (2.5D 빌보드). */
export function catCanvas(): HTMLCanvasElement {
  const [c, ctx] = canvasOf(256, 256);
  ctx.lineCap = 'round';
  // 꼬리
  ctx.strokeStyle = '#d98a3d';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(190, 214);
  ctx.quadraticCurveTo(240, 196, 222, 150);
  ctx.stroke();
  // 몸
  ctx.fillStyle = '#eba352';
  ctx.beginPath();
  ctx.roundRect(58, 124, 144, 108, 52);
  ctx.fill();
  ctx.fillStyle = '#d98a3d';
  for (const x of [84, 112, 150, 176]) ctx.fillRect(x, 130, 9, 26);
  ctx.fillStyle = '#fff3da';
  ctx.beginPath();
  ctx.ellipse(128, 202, 42, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  // 귀
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#eba352';
    ctx.beginPath();
    ctx.moveTo(128 + s * 54, 110);
    ctx.lineTo(128 + s * 62, 52);
    ctx.lineTo(128 + s * 20, 84);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f5b8a4';
    ctx.beginPath();
    ctx.moveTo(128 + s * 49, 98);
    ctx.lineTo(128 + s * 55, 68);
    ctx.lineTo(128 + s * 30, 87);
    ctx.closePath();
    ctx.fill();
  }
  // 얼굴
  ctx.fillStyle = '#f0aa5a';
  ctx.beginPath();
  ctx.ellipse(128, 114, 60, 49, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c9772e';
  ctx.fillRect(122, 68, 12, 20);
  ctx.fillRect(102, 73, 9, 15);
  ctx.fillRect(145, 73, 9, 15);
  // 감은 눈
  ctx.strokeStyle = '#3a2416';
  ctx.lineWidth = 4;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(128 + s * 24, 112, 11, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
  ctx.fillStyle = '#e07a72';
  ctx.beginPath();
  ctx.moveTo(122, 126);
  ctx.lineTo(134, 126);
  ctx.lineTo(128, 133);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(128, 133);
  ctx.quadraticCurveTo(120, 142, 113, 136);
  ctx.moveTo(128, 133);
  ctx.quadraticCurveTo(136, 142, 143, 136);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,250,240,0.8)';
  for (const s of [-1, 1]) {
    for (const dy of [-4, 4]) {
      ctx.beginPath();
      ctx.moveTo(128 + s * 34, 130 + dy * 0.5);
      ctx.lineTo(128 + s * 74, 126 + dy * 2);
      ctx.stroke();
    }
  }
  return c;
}

/** 화분 / 꽃병 스프라이트 (시드에 따라 모양이 달라진다). */
export function plantCanvas(rng: Rng, flowers: boolean): HTMLCanvasElement {
  const [c, ctx] = canvasOf(192, 256);
  const stems = 5 + rng.int(4);
  ctx.lineCap = 'round';
  for (let i = 0; i < stems; i++) {
    const tipX = 96 + rng.range(-70, 70);
    const tipY = rng.range(24, 110);
    ctx.strokeStyle = ['#4e7a52', '#3f6b46', '#5f8f5e'][i % 3];
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(96, 170);
    ctx.quadraticCurveTo(96 + (tipX - 96) * 0.2, tipY + 40, tipX, tipY);
    ctx.stroke();
    if (flowers) {
      const pr = rng.range(11, 17);
      ctx.fillStyle = ['#fff9ec', '#f6c9c0', '#f2d9ff'][i % 3];
      for (let p = 0; p < 6; p++) {
        const a = (p * Math.PI) / 3;
        ctx.beginPath();
        ctx.arc(tipX + Math.cos(a) * pr * 0.6, tipY + Math.sin(a) * pr * 0.6, pr * 0.44, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f2b949';
      ctx.beginPath();
      ctx.arc(tipX, tipY, pr * 0.36, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = ['#4e7a52', '#5f8f5e', '#3f6b46'][i % 3];
      ctx.save();
      ctx.translate(tipX, tipY);
      ctx.rotate(Math.atan2(tipY - 170, tipX - 96) + Math.PI / 2);
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,40,24,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(0, 26);
      ctx.stroke();
      ctx.restore();
    }
  }
  // 화분
  const pot = flowers ? '#e7dfd0' : ['#b5683f', '#d8cfbd', '#7f9c8e'][rng.int(3)];
  ctx.fillStyle = pot;
  ctx.beginPath();
  if (flowers) {
    ctx.moveTo(70, 164);
    ctx.quadraticCurveTo(44, 204, 62, 250);
    ctx.lineTo(130, 250);
    ctx.quadraticCurveTo(148, 204, 122, 164);
  } else {
    ctx.moveTo(54, 168);
    ctx.lineTo(138, 168);
    ctx.lineTo(126, 250);
    ctx.lineTo(66, 250);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(flowers ? 60 : 54, flowers ? 198 : 168, flowers ? 72 : 84, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(74, 176, 8, 62);
  return c;
}

/** 반짝이 스프라이트 (네 갈래 별). */
export function sparkleCanvas(): HTMLCanvasElement {
  const [c, ctx] = canvasOf(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.2, 'rgba(255,244,200,0.7)');
  g.addColorStop(1, 'rgba(255,220,120,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.moveTo(32, 2);
  ctx.lineTo(35, 29);
  ctx.lineTo(62, 32);
  ctx.lineTo(35, 35);
  ctx.lineTo(32, 62);
  ctx.lineTo(29, 35);
  ctx.lineTo(2, 32);
  ctx.lineTo(29, 29);
  ctx.closePath();
  ctx.fill();
  return c;
}

export function softDotCanvas(): HTMLCanvasElement {
  const [c, ctx] = canvasOf(32, 32);
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return c;
}

/** 창에서 떨어지는 빛줄기용 그라데이션 */
export function shaftCanvas(): HTMLCanvasElement {
  const [c, ctx] = canvasOf(64, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(255,236,190,0.5)');
  g.addColorStop(1, 'rgba(255,236,190,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const side = ctx.createLinearGradient(0, 0, 64, 0);
  side.addColorStop(0, 'rgba(0,0,0,1)');
  side.addColorStop(0.3, 'rgba(0,0,0,0)');
  side.addColorStop(0.7, 'rgba(0,0,0,0)');
  side.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, 64, 256);
  return c;
}

/** 책장 이름표 (황동판 음각). */
export function plateCanvas(text: string): HTMLCanvasElement {
  const [c, ctx] = canvasOf(512, 96);
  const g = ctx.createLinearGradient(0, 0, 0, 96);
  g.addColorStop(0, '#e2c273');
  g.addColorStop(0.5, '#c39a45');
  g.addColorStop(1, '#9c7528');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(2, 2, 508, 92, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,46,10,0.7)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(10, 10, 492, 76, 9);
  ctx.stroke();
  ctx.fillStyle = '#5a3b10';
  for (const x of [26, 486]) {
    ctx.beginPath();
    ctx.arc(x, 48, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#3a260a';
  ctx.font = `700 40px ${TITLE_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 50);
  ctx.fillStyle = 'rgba(255,244,200,0.35)';
  ctx.fillText(text, 256, 52);
  ctx.fillStyle = '#3a260a';
  ctx.fillText(text, 256, 50);
  return c;
}

/** 벽에 거는 작은 액자 그림 (시드 풍경). */
export function printCanvas(rng: Rng): HTMLCanvasElement {
  const [c, ctx] = canvasOf(160, 200);
  const palettes = [
    ['#f0dcc0', '#d98c6a', '#3d5a4c'],
    ['#dbe7ee', '#6c8ea8', '#254a7c'],
    ['#f4e6c8', '#c9a24a', '#7a3328'],
  ];
  const p = palettes[rng.int(palettes.length)];
  ctx.fillStyle = '#f6efe0';
  ctx.fillRect(0, 0, 160, 200);
  ctx.fillStyle = p[0];
  ctx.fillRect(18, 18, 124, 164);
  ctx.fillStyle = p[1];
  ctx.beginPath();
  ctx.arc(80 + rng.range(-24, 24), 70 + rng.range(-10, 20), rng.range(18, 30), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p[2];
  ctx.beginPath();
  ctx.moveTo(18, 182);
  ctx.lineTo(18, 130 + rng.range(-10, 16));
  for (let x = 40; x <= 142; x += 20) ctx.lineTo(x, 120 + rng.range(-18, 26));
  ctx.lineTo(142, 182);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = rgba('#000000', 0.06);
  for (let y = 18; y < 182; y += 3) ctx.fillRect(18, y, 124, 1);
  return c;
}
