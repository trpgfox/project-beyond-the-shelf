import './styles.css';
import { Game, type GameBoot } from './game';
import { installHooks } from './qa/hooks';
import type { SaveData } from './sim/sim';

interface HotData {
  save?: SaveData;
  muted?: boolean;
}

function start(data: unknown): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const boot = document.getElementById('boot');
  if (!canvas) return;

  const hot = (data ?? {}) as HotData;
  const params = new URLSearchParams(window.location.search);
  const seedParam = params.get('seed');
  const options: GameBoot = {
    save: hot.save ?? null,
    muted: hot.muted ?? false,
    fresh: params.has('fresh'),
    debug: params.has('debug'),
  };
  if (seedParam !== null && Number.isFinite(Number(seedParam))) options.seed = Number(seedParam) >>> 0;

  let game: Game;
  try {
    game = new Game(canvas, options);
  } catch (error) {
    if (boot) boot.textContent = '이 기기에서는 3D 화면(WebGL)을 열 수 없어요.';
    console.error(error);
    return;
  }
  installHooks(game);
  window.claude?.hot?.snapshot?.(() => game.snapshot());
}

const hot = window.claude?.hot;
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
