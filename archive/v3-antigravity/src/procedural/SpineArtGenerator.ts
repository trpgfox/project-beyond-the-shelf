import * as THREE from 'three';
import {
  PANORAMA_SETS,
  type BookSpec,
  type BookSymbol,
  type PanoramaSetId,
} from '../data/bookCatalog';

/**
 * 100% Procedural Canvas Texture & Living Spine Panorama Engine.
 * Generates wood grains, paper-grain dithered book spines, sliced panorama art
 * for 3 sets × 2 regional editions, 2.5D billboards (cat, vase, window vista),
 * and live-animated unified panorama canvases.
 */
export class SpineArtGenerator {
  private readonly spineCache = new Map<string, THREE.CanvasTexture>();
  private readonly panoramaCanvasCache = new Map<string, HTMLCanvasElement>();

  /** Draw a high-contrast accessible symbol (sun, wave, leaf, star, etc.) */
  private drawSymbol(
    ctx: CanvasRenderingContext2D,
    symbol: BookSymbol,
    cx: number,
    cy: number,
    r: number,
    color: string,
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, r * 0.16);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    switch (symbol) {
      case 'sun': {
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.48, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68);
          ctx.lineTo(Math.cos(a) * r * 1.0, Math.sin(a) * r * 1.0);
          ctx.stroke();
        }
        break;
      }
      case 'wave': {
        for (const dy of [-r * 0.3, r * 0.25]) {
          ctx.beginPath();
          ctx.moveTo(-r * 0.9, dy);
          ctx.quadraticCurveTo(-r * 0.45, dy - r * 0.42, 0, dy);
          ctx.quadraticCurveTo(r * 0.45, dy + r * 0.42, r * 0.9, dy);
          ctx.stroke();
        }
        break;
      }
      case 'leaf':
      case 'pine': {
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.quadraticCurveTo(r * 0.85, -r * 0.1, 0, r);
        ctx.quadraticCurveTo(-r * 0.85, -r * 0.1, 0, -r);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20, 28, 22, 0.55)';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.7);
        ctx.lineTo(0, r * 0.8);
        ctx.stroke();
        break;
      }
      case 'star': {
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
      }
      case 'butterfly': {
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(s * r * 0.48, -r * 0.2, r * 0.45, r * 0.34, s * 0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(s * r * 0.38, r * 0.32, r * 0.34, r * 0.25, -s * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'lp': {
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'coffee': {
        ctx.beginPath();
        ctx.roundRect(-r * 0.65, -r * 0.15, r * 1.1, r * 0.95, r * 0.2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(r * 0.52, r * 0.28, r * 0.32, -Math.PI / 2, Math.PI / 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-r * 0.25, -r * 0.4);
        ctx.lineTo(-r * 0.25, -r * 0.85);
        ctx.moveTo(r * 0.15, -r * 0.45);
        ctx.lineTo(r * 0.15, -r * 0.92);
        ctx.stroke();
        break;
      }
      case 'lighthouse': {
        ctx.beginPath();
        ctx.moveTo(-r * 0.45, r * 0.9);
        ctx.lineTo(-r * 0.22, -r * 0.45);
        ctx.lineTo(r * 0.22, -r * 0.45);
        ctx.lineTo(r * 0.45, r * 0.9);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, -r * 0.65, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'maple': {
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
      }
      case 'snow': {
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(-Math.cos(a) * r, -Math.sin(a) * r);
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }
    ctx.restore();
  }

  /** Subtle Cozy Neo-2.5D ordered paper-grain texture overlay */
  private applyPaperDither(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.save();
    for (let y = 0; y < h; y += 4) {
      for (let x = (y % 8 === 0 ? 0 : 2); x < w; x += 4) {
        const alpha = ((x * 17 + y * 31) % 7) * 0.008;
        ctx.fillStyle = (x + y) % 8 === 0 ? `rgba(255,248,232,${alpha})` : `rgba(20,16,12,${alpha})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    ctx.restore();
  }

  /**
   * Renders a full panorama artwork for a set + edition at animation phase t.
   * When t = 0 it produces the crisp base static artwork; when t > 0 it animates
   * living elements (steam, lighthouse beam, cable car, falling leaves, stars).
   */
  public renderPanoramaToCanvas(
    canvas: HTMLCanvasElement,
    setId: PanoramaSetId,
    editionId: string,
    timeSec: number,
    unified: boolean,
  ): void {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);

    if (setId === 'cafe') {
      const isRain = editionId === 'rain';
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, isRain ? '#162436' : '#2a1615');
      skyGrad.addColorStop(0.58, isRain ? '#2c4a66' : '#6b3320');
      skyGrad.addColorStop(1, isRain ? '#1d2d3d' : '#3a1c15');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Stars & Moon through cafe window
      ctx.fillStyle = isRain ? '#d6f5ff' : '#ffe39b';
      for (let i = 0; i < 24; i++) {
        const sx = ((i * 73 + 29) % (w - 40)) + 20;
        const sy = ((i * 41 + 19) % Math.floor(h * 0.42)) + 16;
        const twinkle = 0.55 + 0.45 * Math.sin(timeSec * 2.4 + i);
        ctx.globalAlpha = twinkle;
        ctx.fillRect(sx, sy, i % 3 === 0 ? 4 : 2, i % 3 === 0 ? 4 : 2);
      }
      ctx.globalAlpha = 1;

      // Glowing crescent moon
      ctx.fillStyle = isRain ? '#d9f4ff' : '#ffd985';
      ctx.beginPath();
      ctx.arc(w * 0.16, h * 0.22, h * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isRain ? '#1e344b' : '#401f18';
      ctx.beginPath();
      ctx.arc(w * 0.16 + h * 0.035, h * 0.2, h * 0.08, 0, Math.PI * 2);
      ctx.fill();

      // Warm pendant lamps across the 4 volumes
      for (const lx of [0.28, 0.54, 0.8]) {
        ctx.strokeStyle = '#d4a65a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(w * lx, 0);
        ctx.lineTo(w * lx, h * 0.17);
        ctx.stroke();

        const glow = ctx.createRadialGradient(w * lx, h * 0.21, 4, w * lx, h * 0.21, h * 0.2);
        glow.addColorStop(0, isRain ? 'rgba(180,240,255,0.55)' : 'rgba(255,214,122,0.7)');
        glow.addColorStop(1, 'rgba(255,214,122,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(w * lx, h * 0.21, h * 0.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#e5a84b';
        ctx.beginPath();
        ctx.arc(w * lx, h * 0.19, h * 0.045, Math.PI, 0);
        ctx.fill();
      }

      // Wooden counter spanning all 4 books continuously
      ctx.fillStyle = isRain ? '#2a3d4f' : '#7b4328';
      ctx.fillRect(0, h * 0.64, w, h * 0.36);
      ctx.fillStyle = isRain ? '#456078' : '#b26e43';
      ctx.fillRect(0, h * 0.64, w, h * 0.05);

      // LP Turntable on vol 2 (x ~ 0.36)
      ctx.fillStyle = '#241815';
      ctx.fillRect(w * 0.29, h * 0.56, w * 0.18, h * 0.08);
      ctx.save();
      ctx.translate(w * 0.37, h * 0.555);
      const lpAngle = unified ? timeSec * 2.2 : timeSec * 0.4;
      ctx.fillStyle = '#141418';
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.065, h * 0.03, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2b85c';
      ctx.beginPath();
      ctx.ellipse(Math.cos(lpAngle) * 3, 0, w * 0.022, h * 0.011, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Steaming Coffee Mug on vol 3 (x ~ 0.62)
      ctx.fillStyle = '#f6ebd4';
      ctx.beginPath();
      ctx.roundRect(w * 0.57, h * 0.5, w * 0.09, h * 0.14, 6);
      ctx.fill();
      ctx.strokeStyle = '#f6ebd4';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(w * 0.66, h * 0.57, h * 0.036, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();

      // Rising pixel steam
      ctx.strokeStyle = 'rgba(255, 250, 240, 0.78)';
      ctx.lineWidth = 4;
      for (let s = 0; s < 3; s++) {
        const rise = ((timeSec * 24 + s * 16) % 48);
        const sx = w * (0.59 + s * 0.024) + Math.sin(timeSec * 3 + s) * 4;
        ctx.globalAlpha = Math.max(0, 1 - rise / 48);
        ctx.beginPath();
        ctx.moveTo(sx, h * 0.48 - rise);
        ctx.lineTo(sx + 3, h * 0.43 - rise);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // OPEN neon sign on vol 4
      const neonPulse = unified ? 0.7 + 0.3 * Math.sin(timeSec * 5) : 0.85;
      ctx.save();
      ctx.globalAlpha = neonPulse;
      ctx.strokeStyle = isRain ? '#8af4ff' : '#ffcf7d';
      ctx.lineWidth = 3;
      ctx.strokeRect(w * 0.78, h * 0.33, w * 0.16, h * 0.11);
      ctx.fillStyle = isRain ? '#b7faff' : '#ffe3a8';
      ctx.font = `bold ${Math.floor(h * 0.062)}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText('OPEN', w * 0.86, h * 0.405);
      ctx.restore();

      // Rain streaks for rain edition
      if (isRain) {
        ctx.strokeStyle = 'rgba(180, 232, 255, 0.45)';
        ctx.lineWidth = 2;
        for (let r = 0; r < 22; r++) {
          const rx = ((r * 47 + 15) % w);
          const ry = ((r * 37 + timeSec * (unified ? 120 : 25)) % (h * 0.62));
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 3, ry + 14);
          ctx.stroke();
        }
      }
    } else if (setId === 'post') {
      const isForest = editionId === 'forest';
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, isForest ? '#0f241c' : '#0f1d38');
      sky.addColorStop(0.55, isForest ? '#234a3a' : '#234878');
      sky.addColorStop(1, isForest ? '#162d22' : '#173459');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Full moon & halo
      const moonX = w * 0.76;
      const moonY = h * 0.24;
      const halo = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, h * 0.24);
      halo.addColorStop(0, 'rgba(255, 245, 200, 0.85)');
      halo.addColorStop(1, 'rgba(255, 245, 200, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(moonX, moonY, h * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff5cf';
      ctx.beginPath();
      ctx.arc(moonX, moonY, h * 0.085, 0, Math.PI * 2);
      ctx.fill();

      // Stars
      ctx.fillStyle = '#fff5d1';
      for (let i = 0; i < 36; i++) {
        const sx = (i * 59 + 17) % w;
        const sy = (i * 29 + 11) % Math.floor(h * 0.45);
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(timeSec * 2 + i);
        ctx.fillRect(sx, sy, 3, 3);
      }
      ctx.globalAlpha = 1;

      if (!isForest) {
        // Sea & shimmering moonlight path across all 6 books
        ctx.fillStyle = '#122949';
        ctx.fillRect(0, h * 0.62, w, h * 0.38);
        ctx.fillStyle = 'rgba(255, 228, 148, 0.55)';
        for (let row = 0; row < 8; row++) {
          const wy = h * 0.65 + row * 12;
          const shift = Math.sin(timeSec * 2.5 + row) * 10;
          ctx.fillRect(moonX - 38 + shift, wy, 76 - row * 4, 4);
        }

        // Lighthouse on vol 1-2 with rotating beam!
        const lx = w * 0.14;
        ctx.fillStyle = '#ebe4d5';
        ctx.beginPath();
        ctx.moveTo(lx - 18, h * 0.66);
        ctx.lineTo(lx - 10, h * 0.32);
        ctx.lineTo(lx + 10, h * 0.32);
        ctx.lineTo(lx + 18, h * 0.66);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#c84b3c';
        ctx.fillRect(lx - 13, h * 0.44, 26, 12);
        ctx.fillRect(lx - 12, h * 0.28, 24, 8);

        // Lighthouse sweeping beam across all 6 books
        const beamSweep = unified ? Math.sin(timeSec * 1.4) * 0.5 + 0.5 : 0.65;
        const beamGrad = ctx.createLinearGradient(lx, h * 0.31, w * (0.4 + beamSweep * 0.55), h * 0.22);
        beamGrad.addColorStop(0, 'rgba(255, 238, 165, 0.72)');
        beamGrad.addColorStop(1, 'rgba(255, 238, 165, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(lx, h * 0.31);
        ctx.lineTo(w, h * (0.12 + beamSweep * 0.16));
        ctx.lineTo(w, h * (0.34 + beamSweep * 0.16));
        ctx.closePath();
        ctx.fill();
      } else {
        // Pine forest silhouette spanning all 6 volumes
        ctx.fillStyle = '#11261c';
        ctx.fillRect(0, h * 0.65, w, h * 0.35);
        for (let t = 0; t < 18; t++) {
          const tx = (t / 17) * w;
          const th = h * (0.24 + ((t * 17) % 10) * 0.018);
          ctx.fillStyle = t % 2 === 0 ? '#183828' : '#1d4732';
          ctx.beginPath();
          ctx.moveTo(tx, h * 0.68 - th);
          ctx.lineTo(tx - 26, h * 0.68);
          ctx.lineTo(tx + 26, h * 0.68);
          ctx.closePath();
          ctx.fill();
        }
        // Fireflies floating across spines
        for (let f = 0; f < 16; f++) {
          const fx = ((f * 67 + Math.sin(timeSec + f) * 18 + w) % w);
          const fy = h * 0.44 + Math.cos(timeSec * 1.7 + f * 2) * (h * 0.14);
          ctx.fillStyle = '#d9ff8f';
          ctx.globalAlpha = 0.45 + 0.55 * Math.sin(timeSec * 3.5 + f);
          ctx.beginPath();
          ctx.arc(fx, fy, unified ? 4.5 : 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // Flying Moon Post Train bridge silhouette crossing books 2 -> 6!
      const trainX = ((timeSec * (unified ? 55 : 14)) % (w + 180)) - 120;
      ctx.strokeStyle = 'rgba(255, 224, 152, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.55);
      ctx.quadraticCurveTo(w * 0.5, h * 0.44, w, h * 0.52);
      ctx.stroke();

      for (let c = 0; c < 4; c++) {
        const cx = trainX - c * 36;
        const cy = h * 0.49 - Math.sin((cx / w) * Math.PI) * (h * 0.05);
        ctx.fillStyle = '#232028';
        ctx.fillRect(cx, cy, 30, 14);
        ctx.fillStyle = '#ffdf85';
        ctx.fillRect(cx + 4, cy + 4, 8, 5);
        ctx.fillRect(cx + 16, cy + 4, 8, 5);
      }

      // Cozy post office cottage on vol 4-5
      ctx.fillStyle = isForest ? '#7d5b42' : '#d8c5a8';
      ctx.fillRect(w * 0.52, h * 0.52, w * 0.13, h * 0.16);
      ctx.fillStyle = '#a83c32';
      ctx.beginPath();
      ctx.moveTo(w * 0.505, h * 0.52);
      ctx.lineTo(w * 0.585, h * 0.42);
      ctx.lineTo(w * 0.665, h * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffdb7d';
      ctx.fillRect(w * 0.555, h * 0.57, w * 0.032, h * 0.045);
      ctx.fillRect(w * 0.6, h * 0.57, w * 0.028, h * 0.045);
    } else {
      // SEORAK: 8-volume grand mountain range panorama
      const isSnow = editionId === 'snow';
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, isSnow ? '#2d4b6e' : '#63281d');
      sky.addColorStop(0.5, isSnow ? '#8db5d4' : '#d67443');
      sky.addColorStop(1, isSnow ? '#e4f0fa' : '#f2bd74');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Sun / Winter moon behind ridge
      ctx.fillStyle = isSnow ? '#f7fbff' : '#ffe3a3';
      ctx.beginPath();
      ctx.arc(w * 0.64, h * 0.25, h * 0.1, 0, Math.PI * 2);
      ctx.fill();

      // Flowing cloud ribbon across all 8 volumes
      ctx.fillStyle = 'rgba(255, 250, 242, 0.55)';
      for (let cl = 0; cl < 5; cl++) {
        const cx = ((cl * 210 + timeSec * (unified ? 18 : 5)) % (w + 160)) - 80;
        const cy = h * (0.28 + (cl % 2) * 0.08);
        ctx.beginPath();
        ctx.roundRect(cx, cy, 110, 16, 8);
        ctx.fill();
      }

      // Far mountain peaks (Ulsanbawi jagged ridge)
      ctx.fillStyle = isSnow ? '#5c7c99' : '#7a3328';
      ctx.beginPath();
      ctx.moveTo(0, h);
      const farPts = [
        [0, 0.62], [0.11, 0.42], [0.2, 0.54], [0.32, 0.26], [0.41, 0.38],
        [0.52, 0.22], [0.64, 0.44], [0.76, 0.28], [0.88, 0.46], [1, 0.36],
      ];
      for (const [px, py] of farPts) ctx.lineTo(w * px, h * py);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Snow caps or autumn ridge highlights
      ctx.fillStyle = isSnow ? '#eef7ff' : '#d9582e';
      ctx.beginPath();
      ctx.moveTo(0, h);
      const midPts = [
        [0, 0.72], [0.14, 0.52], [0.26, 0.64], [0.38, 0.42], [0.5, 0.56],
        [0.62, 0.39], [0.74, 0.58], [0.87, 0.48], [1, 0.62],
      ];
      for (const [px, py] of midPts) ctx.lineTo(w * px, h * py);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Foreground valley & shimmering waterfall on vol 5
      ctx.fillStyle = isSnow ? '#3a546b' : '#4a1f19';
      ctx.fillRect(0, h * 0.76, w, h * 0.24);
      ctx.fillStyle = isSnow ? '#c4e6ff' : '#9be0eb';
      ctx.fillRect(w * 0.54, h * 0.52, 18, h * 0.48);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let wf = 0; wf < 6; wf++) {
        const wy = h * 0.54 + ((wf * 26 + timeSec * 45) % (h * 0.42));
        ctx.fillRect(w * 0.54 + 3, wy, 12, 8);
      }

      // Cable car moving between vol 3 & 6
      ctx.strokeStyle = 'rgba(30,22,18,0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.28, h * 0.42);
      ctx.lineTo(w * 0.74, h * 0.28);
      ctx.stroke();

      const carT = 0.5 + 0.42 * Math.sin(timeSec * (unified ? 0.9 : 0.25));
      const carX = w * (0.28 + carT * 0.46);
      const carY = h * (0.42 - carT * 0.14);
      ctx.fillStyle = '#e84d35';
      ctx.fillRect(carX - 10, carY + 4, 20, 14);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(carX - 7, carY + 7, 14, 5);

      // Maple leaves or snowflakes drifting
      ctx.fillStyle = isSnow ? '#ffffff' : '#ffad42';
      for (let p = 0; p < 20; p++) {
        const px = (p * 53 + Math.sin(timeSec + p) * 20 + w) % w;
        const py = (p * 31 + timeSec * (unified ? 42 : 12)) % h;
        ctx.fillRect(px, py, isSnow ? 4 : 6, isSnow ? 4 : 4);
      }
    }

    this.applyPaperDither(ctx, w, h);
  }

  private getFullPanoramaCanvas(setId: PanoramaSetId, editionId: string): HTMLCanvasElement {
    const key = `${setId}:${editionId}`;
    const existing = this.panoramaCanvasCache.get(key);
    if (existing) return existing;

    const set = PANORAMA_SETS[setId];
    const canvas = document.createElement('canvas');
    canvas.width = set.totalVolumes * 128;
    canvas.height = 512;
    this.renderPanoramaToCanvas(canvas, setId, editionId, 0, false);
    this.panoramaCanvasCache.set(key, canvas);
    return canvas;
  }

  /** Creates or fetches a crisp procedural spine texture for any BookSpec. */
  public getSpineTexture(book: BookSpec, highlightSymbol = false): THREE.CanvasTexture {
    const key = `${book.id}:${highlightSymbol ? 'hi' : 'base'}`;
    const cached = this.spineCache.get(key);
    if (cached) return cached;

    const w = 128;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    if (book.setId) {
      // Slice the exact volume column from the continuous panorama canvas!
      const full = this.getFullPanoramaCanvas(book.setId, book.editionId);
      const sliceW = full.width / book.totalVolumes;
      const sx = (book.volume - 1) * sliceW;
      ctx.drawImage(full, sx, 0, sliceW, full.height, 0, 0, w, h);

      // Top & bottom subtle cloth bookbinding bands
      ctx.fillStyle = book.secondaryHex;
      ctx.globalAlpha = 0.82;
      ctx.fillRect(0, 0, w, 58);
      ctx.fillRect(0, h - 46, w, 46);
      ctx.globalAlpha = 1;

      // Subtle gold binding rule lines
      ctx.fillStyle = book.accentHex;
      ctx.fillRect(0, 56, w, 3);
      ctx.fillRect(0, h - 48, w, 3);

      // Accessible embossed symbol at top + volume numeral at bottom
      this.drawSymbol(ctx, book.symbol, w / 2, 29, highlightSymbol ? 18 : 15, book.accentHex);

      ctx.fillStyle = book.accentHex;
      ctx.font = 'bold 24px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(book.volume), w / 2, h - 22);
    } else {
      // Standalone textured hardcover with accessible symbol + vertical title plate
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, book.secondaryHex);
      grad.addColorStop(0.18, book.colorHex);
      grad.addColorStop(0.82, book.colorHex);
      grad.addColorStop(1, book.secondaryHex);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Classic bookbinding ribs
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (const ry of [62, 118, h - 110, h - 54]) {
        ctx.fillRect(0, ry, w, 5);
      }
      ctx.fillStyle = book.accentHex;
      ctx.fillRect(10, 68, w - 20, 3);
      ctx.fillRect(10, h - 60, w - 20, 3);

      // Accessible symbol medallion
      ctx.fillStyle = highlightSymbol ? 'rgba(255, 240, 175, 0.25)' : 'rgba(0,0,0,0.24)';
      ctx.beginPath();
      ctx.arc(w / 2, 165, 32, 0, Math.PI * 2);
      ctx.fill();
      this.drawSymbol(ctx, book.symbol, w / 2, 165, highlightSymbol ? 22 : 18, book.accentHex);

      // Decorative vertical label plate
      ctx.fillStyle = 'rgba(252, 245, 228, 0.9)';
      ctx.fillRect(24, 228, w - 48, 158);
      ctx.strokeStyle = book.secondaryHex;
      ctx.lineWidth = 3;
      ctx.strokeRect(28, 232, w - 56, 150);

      // Minimal geometric lines representing book typography
      ctx.fillStyle = book.secondaryHex;
      ctx.fillRect(w / 2 - 4, 252, 8, 92);
      ctx.fillRect(w / 2 - 14, 266, 4, 62);
      ctx.fillRect(w / 2 + 10, 266, 4, 62);

      this.applyPaperDither(ctx, w, h);
    }

    // Subtle spine edge shading for crisp 3D separation
    const edge = ctx.createLinearGradient(0, 0, w, 0);
    edge.addColorStop(0, 'rgba(12, 8, 6, 0.34)');
    edge.addColorStop(0.1, 'rgba(255, 248, 232, 0.12)');
    edge.addColorStop(0.9, 'rgba(255, 248, 232, 0.04)');
    edge.addColorStop(1, 'rgba(12, 8, 6, 0.36)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, w, h);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.spineCache.set(key, tex);
    return tex;
  }

  /** Cozy book front cover texture for floor scattered books & right-hand held view */
  public getCoverTexture(book: BookSpec): THREE.CanvasTexture {
    const key = `cover:${book.id}`;
    const cached = this.spineCache.get(key);
    if (cached) return cached;

    const w = 192;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = book.colorHex;
    ctx.fillRect(0, 0, w, h);

    // Cloth spine binding strip on left edge
    ctx.fillStyle = book.secondaryHex;
    ctx.fillRect(0, 0, 22, h);

    // Warm ornamental gold frame
    ctx.strokeStyle = book.accentHex;
    ctx.lineWidth = 3;
    ctx.strokeRect(32, 18, w - 46, h - 36);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(38, 24, w - 58, h - 48);

    // Center emblem
    this.drawSymbol(ctx, book.symbol, w / 2 + 8, h / 2 - 14, 34, book.accentHex);

    // Title band
    ctx.fillStyle = 'rgba(252, 244, 224, 0.88)';
    ctx.fillRect(54, h - 78, w - 92, 28);
    ctx.fillStyle = book.secondaryHex;
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(book.setId ? `VOL.${book.volume}` : 'FOLIO', w / 2 + 8, h - 64);

    this.applyPaperDither(ctx, w, h);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.spineCache.set(key, tex);
    return tex;
  }

  /** Herringbone warm wood floor texture (Reference Shot #1) */
  public createHerringboneFloorTexture(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#bd8c5a';
    ctx.fillRect(0, 0, size, size);

    const tones = ['#c89864', '#b88552', '#c3905b', '#ad7b4a'];
    const step = 32;
    for (let y = -step; y < size + step; y += step) {
      for (let x = -step; x < size + step; x += step * 2) {
        const idx = Math.abs((x / step + y / step) | 0) % tones.length;
        ctx.fillStyle = tones[idx];
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + step, y + step);
        ctx.lineTo(x + step, y + step * 2);
        ctx.lineTo(x, y + step);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(84, 52, 26, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = tones[(idx + 1) % tones.length];
        ctx.beginPath();
        ctx.moveTo(x + step, y + step);
        ctx.lineTo(x + step * 2, y);
        ctx.lineTo(x + step * 2, y + step);
        ctx.lineTo(x + step, y + step * 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    this.applyPaperDither(ctx, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  /** Vintage woven rug texture (Reference Shot #1) */
  public createRugTexture(): THREE.CanvasTexture {
    const w = 512;
    const h = 384;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#e6d8be';
    ctx.fillRect(0, 0, w, h);

    // Outer dusty-rose & sage borders
    ctx.strokeStyle = '#c07a6b';
    ctx.lineWidth = 18;
    ctx.strokeRect(24, 24, w - 48, h - 48);
    ctx.strokeStyle = '#738f7c';
    ctx.lineWidth = 8;
    ctx.strokeRect(46, 46, w - 92, h - 92);

    // Central woven medallion pattern
    ctx.fillStyle = 'rgba(192, 122, 107, 0.25)';
    ctx.beginPath();
    ctx.moveTo(w / 2, 74);
    ctx.lineTo(w - 94, h / 2);
    ctx.lineTo(w / 2, h - 74);
    ctx.lineTo(94, h / 2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#a86b58';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Subtle tassels on short sides
    ctx.fillStyle = '#efe5d1';
    for (let y = 16; y < h - 16; y += 12) {
      ctx.fillRect(0, y, 10, 5);
      ctx.fillRect(w - 10, y, 10, 5);
    }

    this.applyPaperDither(ctx, w, h);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Birch / warm walnut procedural wood grain texture */
  public createWoodTexture(baseHex: string, grainHex: string): THREE.CanvasTexture {
    const w = 512;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = grainHex;
    for (let i = 0; i < 95; i++) {
      const y = (i / 95) * h;
      ctx.globalAlpha = 0.08 + ((i * 13) % 7) * 0.025;
      ctx.lineWidth = 1 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) {
        ctx.lineTo(x, y + Math.sin(x * 0.02 + i * 0.5) * 4);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    this.applyPaperDither(ctx, w, h);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  /** Cozy 2.5D pixel-billboard Cheese Cat Manager sprite */
  public createCatBillboardTexture(): THREE.CanvasTexture {
    const w = 256;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);

    // Shadow under loaf cat
    ctx.fillStyle = 'rgba(30, 20, 12, 0.25)';
    ctx.beginPath();
    ctx.ellipse(128, 224, 82, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tail curled
    ctx.strokeStyle = '#d48237';
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(192, 198);
    ctx.quadraticCurveTo(234, 178, 214, 140);
    ctx.stroke();

    // Loaf body
    ctx.fillStyle = '#e89d4e';
    ctx.beginPath();
    ctx.roundRect(54, 122, 148, 100, 48);
    ctx.fill();

    // Cream chest & paws
    ctx.fillStyle = '#fff2d6';
    ctx.beginPath();
    ctx.ellipse(128, 194, 42, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ears
    ctx.fillStyle = '#e89d4e';
    ctx.beginPath();
    ctx.moveTo(76, 108);
    ctx.lineTo(66, 54);
    ctx.lineTo(110, 86);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(180, 108);
    ctx.lineTo(190, 54);
    ctx.lineTo(146, 86);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f7b5a1';
    ctx.beginPath();
    ctx.moveTo(80, 98);
    ctx.lineTo(74, 68);
    ctx.lineTo(100, 88);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(176, 98);
    ctx.lineTo(182, 68);
    ctx.lineTo(156, 88);
    ctx.closePath();
    ctx.fill();

    // Head
    ctx.fillStyle = '#efa656';
    ctx.beginPath();
    ctx.ellipse(128, 114, 58, 48, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tabby forehead stripes
    ctx.fillStyle = '#bd6b28';
    ctx.fillRect(122, 70, 12, 18);
    ctx.fillRect(102, 75, 10, 15);
    ctx.fillRect(144, 75, 10, 15);

    // Cute half-closed cozy eyes & glasses
    ctx.strokeStyle = '#332218';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(105, 114, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(151, 114, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(119, 114);
    ctx.lineTo(137, 114);
    ctx.stroke();

    ctx.fillStyle = '#2a1c14';
    ctx.beginPath();
    ctx.arc(105, 115, 5, 0, Math.PI * 2);
    ctx.arc(151, 115, 5, 0, Math.PI * 2);
    ctx.fill();

    // Nose & smile
    ctx.fillStyle = '#e07a72';
    ctx.beginPath();
    ctx.moveTo(123, 125);
    ctx.lineTo(133, 125);
    ctx.lineTo(128, 131);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#472c1e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128, 131);
    ctx.quadraticCurveTo(120, 139, 114, 134);
    ctx.moveTo(128, 131);
    ctx.quadraticCurveTo(136, 139, 142, 134);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Cozy 2.5D ceramic flower vase billboard */
  public createVaseBillboardTexture(): THREE.CanvasTexture {
    const w = 160;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);

    // Stems & sage leaves
    ctx.strokeStyle = '#4e7a52';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(80, 148);
    ctx.quadraticCurveTo(54, 96, 46, 56);
    ctx.moveTo(80, 148);
    ctx.quadraticCurveTo(84, 86, 86, 36);
    ctx.moveTo(80, 148);
    ctx.quadraticCurveTo(112, 102, 118, 68);
    ctx.stroke();

    // Cream & yellow chamomile flowers
    for (const [fx, fy, r] of [
      [46, 56, 18],
      [86, 36, 22],
      [118, 68, 16],
    ] as const) {
      ctx.fillStyle = '#fff9ec';
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(a) * r * 0.55, fy + Math.sin(a) * r * 0.55, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f2b949';
      ctx.beginPath();
      ctx.arc(fx, fy, r * 0.36, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ceramic vase
    ctx.fillStyle = '#e7dfd0';
    ctx.beginPath();
    ctx.moveTo(58, 144);
    ctx.quadraticCurveTo(34, 182, 48, 232);
    ctx.lineTo(112, 232);
    ctx.quadraticCurveTo(126, 182, 102, 144);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#8fa89b';
    ctx.fillRect(46, 182, 68, 16);
    ctx.fillStyle = '#cfc3ae';
    ctx.fillRect(54, 138, 52, 10);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Window vista canvas updated dynamically as sets are completed ("책장 너머" world sync!) */
  public renderWindowVista(
    canvas: HTMLCanvasElement,
    completedSets: Set<PanoramaSetId>,
    timeSec: number,
  ): void {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d')!;
    const hasCafe = completedSets.has('cafe');
    const hasPost = completedSets.has('post');
    const hasSeorak = completedSets.has('seorak');

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (hasPost) {
      grad.addColorStop(0, '#274c78');
      grad.addColorStop(0.6, '#d99a6c');
      grad.addColorStop(1, '#26496e');
    } else if (hasSeorak) {
      grad.addColorStop(0, '#4f6d8a');
      grad.addColorStop(0.55, '#e89d6b');
      grad.addColorStop(1, '#7a3f2b');
    } else {
      grad.addColorStop(0, '#8db4cf');
      grad.addColorStop(0.65, '#f2d9b3');
      grad.addColorStop(1, '#b8a98e');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Sun / moon glow
    ctx.fillStyle = hasCafe ? '#fff0bd' : '#fff7df';
    ctx.beginPath();
    ctx.arc(w * 0.7, h * 0.28, 34, 0, Math.PI * 2);
    ctx.fill();

    // Drifting soft clouds
    ctx.fillStyle = 'rgba(255, 250, 242, 0.55)';
    for (let i = 0; i < 3; i++) {
      const cx = ((i * 150 + timeSec * 10) % (w + 120)) - 60;
      ctx.beginPath();
      ctx.roundRect(cx, 50 + i * 36, 95, 22, 11);
      ctx.fill();
    }

    // Seorak autumn ridge appears when Seorak is completed
    if (hasSeorak) {
      ctx.fillStyle = '#9e432b';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.72);
      ctx.lineTo(w * 0.25, h * 0.44);
      ctx.lineTo(w * 0.5, h * 0.58);
      ctx.lineTo(w * 0.78, h * 0.38);
      ctx.lineTo(w, h * 0.62);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
    } else {
      // Gentle town rooftops
      ctx.fillStyle = '#73675b';
      ctx.fillRect(0, h * 0.66, w, h * 0.34);
    }

    // Harbor ocean + lighthouse silhouette appears when Post is completed!
    if (hasPost) {
      ctx.fillStyle = '#1d3c63';
      ctx.fillRect(0, h * 0.68, w, h * 0.32);
      ctx.fillStyle = 'rgba(255,232,162,0.5)';
      ctx.fillRect(w * 0.62, h * 0.74, 48, 5);
      ctx.fillRect(w * 0.65, h * 0.82, 34, 4);
      // Tiny distant lighthouse
      ctx.fillStyle = '#f5ede0';
      ctx.fillRect(w * 0.18, h * 0.52, 12, 42);
      ctx.fillStyle = '#ffe58f';
      ctx.beginPath();
      ctx.arc(w * 0.18 + 6, h * 0.51, 6 + Math.sin(timeSec * 3) * 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm golden particles when Cafe is completed
    if (hasCafe) {
      ctx.fillStyle = '#ffe6a3';
      for (let i = 0; i < 10; i++) {
        const px = (i * 41 + Math.sin(timeSec + i) * 10 + w) % w;
        const py = (i * 33 + h - ((timeSec * 14) % h)) % h;
        ctx.fillRect(px, py, 4, 4);
      }
    }
  }

  public dispose(): void {
    for (const tex of this.spineCache.values()) {
      tex.dispose();
    }
    this.spineCache.clear();
    this.panoramaCanvasCache.clear();
  }
}
