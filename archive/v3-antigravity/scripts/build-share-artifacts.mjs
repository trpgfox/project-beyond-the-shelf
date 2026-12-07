import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';

const projectRoot = process.cwd();
const shareDir = path.join(projectRoot, 'share');
fs.mkdirSync(shareDir, { recursive: true });

// 1) Build 100% offline standalone IIFE bundle (runs cleanly on file:// double-click in ANY browser!)
const standaloneTmp = path.join(projectRoot, 'dist-standalone');
await build({
  root: projectRoot,
  logLevel: 'silent',
  build: {
    outDir: standaloneTmp,
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'assets/app.js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
});

const rawHtml = fs.readFileSync(path.join(standaloneTmp, 'index.html'), 'utf8');
const stCss = fs.readFileSync(path.join(projectRoot, 'src', 'styles.css'), 'utf8');
const stAssetsDir = path.join(standaloneTmp, 'assets');
const stJsFile = fs.readdirSync(stAssetsDir).find((f) => f.endsWith('.js'));
const stJs = fs
  .readFileSync(path.join(stAssetsDir, stJsFile), 'utf8')
  .replace(/<\/script>/gi, '<\\/script>');

// IMPORTANT: Remove <head> script tag and inject IIFE right before </body> so #game-canvas exists!
const standaloneHtml = rawHtml
  .replace(/<link rel="stylesheet"[^>]*>/i, () => `<style>\n${stCss}\n</style>`)
  .replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/i, () => '')
  .replace(/<\/body>/i, () => `<script>\n${stJs}\n</script>\n</body>`);

const standalonePath = path.join(shareDir, 'beyond-the-shelf-demo.html');
fs.writeFileSync(standalonePath, standaloneHtml, 'utf8');
fs.rmSync(standaloneTmp, { recursive: true, force: true });
console.log(
  `Built offline standalone demo: ${standalonePath} (${(Buffer.byteLength(standaloneHtml) / 1024).toFixed(1)} KB)`,
);

// 2) Build ultra-light ES module bundle with `three` externalized to esm.sh for Orca inline visual (< 512 KB)
const inlineOutDir = path.join(projectRoot, 'dist-inline');
await build({
  root: projectRoot,
  logLevel: 'silent',
  build: {
    outDir: inlineOutDir,
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      external: ['three'],
      output: {
        format: 'es',
        paths: {
          three: 'https://esm.sh/three@0.184.0',
        },
      },
    },
  },
});

const inlineAssets = fs.readdirSync(path.join(inlineOutDir, 'assets'));
const inlineCss = stCss;
const inlineJs = fs
  .readFileSync(
    path.join(inlineOutDir, 'assets', inlineAssets.find((f) => f.endsWith('.js'))),
    'utf8',
  )
  .replace(/<\/script>/gi, '<\\/script>');

const bodyMatch = rawHtml.match(/<main id="app">[\s\S]*?<\/main>/i);
if (!bodyMatch) throw new Error('Could not extract <main id="app"> from index.html');
const appMarkup = bodyMatch[0];

const scopedGameCss = inlineCss
  .replace(/:root\s*\{/g, '.bts-phone-frame {')
  .replace(/html,\s*body,\s*#app\s*\{[\s\S]*?\}/g, '')
  .replace(/#app\s*\{/g, '.bts-phone-frame #app {');

const orcaScratchDir =
  'C:\\Users\\tinyg\\AppData\\Roaming\\orca\\chat-scratch\\81c1c37263e1fcabeefd27a719ea427c';
fs.mkdirSync(orcaScratchDir, { recursive: true });

const inlineFileName = 'beyond-the-shelf-v3-8c4a.html';
const inlineVisualHtml = `<!doctype html>
<html lang="ko">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>책장 너머 — 인터랙티브 1인칭 3D 데모</title>
<style>
  html, body {
    margin: 0;
    padding: 0;
    background: var(--background, #ffffff);
    color: var(--foreground, #171717);
    font-family: var(--font-sans, 'Pretendard', system-ui, sans-serif);
  }
  .bts-layout {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    align-items: flex-start;
  }
  .bts-phone-shell {
    flex: 0 0 360px;
    width: 360px;
    height: 660px;
    border-radius: var(--radius, 14px);
    overflow: hidden;
    border: 2px solid var(--border, #d6cfc2);
    background: #231a12;
    position: relative;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
  }
  .bts-phone-frame {
    width: 100%;
    height: 100%;
    position: relative;
    overflow: hidden;
    color: #2a1e15;
    touch-action: none;
  }
  .bts-phone-frame #app {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #231a12;
  }
  .bts-side {
    flex: 1 1 240px;
    min-width: 240px;
    padding: 16px;
    border-radius: var(--radius, 12px);
    background: var(--card, #f8f6f2);
    color: var(--card-foreground, #1e1915);
    border: 1px solid var(--border, #e2ddd4);
  }
  .bts-side h3 {
    margin: 0 0 6px;
    font-size: 15px;
    font-weight: 800;
  }
  .bts-side p {
    margin: 0 0 12px;
    font-size: 12.5px;
    line-height: 1.5;
    color: var(--muted-foreground, #5a5248);
  }
  .bts-steps {
    margin: 0 0 14px;
    padding-left: 18px;
    font-size: 12px;
    line-height: 1.65;
  }
  .bts-steps li {
    margin-bottom: 4px;
  }
  .bts-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .bts-chip {
    font-size: 11px;
    font-weight: 600;
    padding: 4px 9px;
    border-radius: 999px;
    background: var(--secondary, #ede8df);
    color: var(--secondary-foreground, #2a2118);
    border: 1px solid var(--border, #dcd5c9);
  }
  ${scopedGameCss}
</style>
</head>
<body>
  <div class="bts-layout">
    <div class="bts-phone-shell">
      <div class="bts-phone-frame">
        ${appMarkup}
      </div>
    </div>
    <aside class="bts-side">
      <h3>《책장 너머》 v3 — 도토리 중심 + 클리커형 시점·정리</h3>
      <p>둠 HUD 요소를 걷어내고, <strong>터치 회전 감도 2.3배 + 관성</strong>과 함께 드래그 없이도 편하게 즐길 수 있는 <strong>클리커형 원탭 버튼([⟲ 90°/90° ⟳] · [✨ 가까운 책 줍기] · [📖 오른손 책 꽂기] · 사다리 ▲▼)</strong>을 추가했습니다.</p>
      <ol class="bts-steps">
        <li><strong>바닥 줍기:</strong> 터치로 시원하게 360° 돌리거나 <em>[⟲/⟳] · [✨ 가까운 책 줍기]</em> 연타로 클리커처럼 적재</li>
        <li><strong>폰 작업목록 책장 넘기기:</strong> <em>책장목록 🗂️</em>에서 4채의 3D 책장을 스와이프·버튼으로 넘겨 선택</li>
        <li><strong>색·크기·파노라마 정리:</strong> <em>[📖 오른손 책 꽂기]</em>와 사다리 <em>▲▼</em>로 정리 — 마지막 1권 꽂는 순간 그림 즉시 연결!</li>
        <li><strong>무료 배송 & 편의성 해금:</strong> 15초마다 무료 책 1권 자동 배송 + 색/크기 정렬 수익으로 3권 연속 줍기·일괄 꽂기 해금</li>
      </ol>
      <div class="bts-chips">
        <span class="bts-chip">Pitch 0° 직교 1인칭</span>
        <span class="bts-chip">절차적 책등 3세트</span>
        <span class="bts-chip">Web Audio ASMR</span>
        <span class="bts-chip">앱 스위처 & 180° 피벗</span>
      </div>
    </aside>
  </div>
  <script type="module">
${inlineJs}
  </script>
</body>
</html>`;

const inlineVisualPath = path.join(orcaScratchDir, inlineFileName);
fs.writeFileSync(inlineVisualPath, inlineVisualHtml, 'utf8');
fs.rmSync(inlineOutDir, { recursive: true, force: true });

console.log(
  `Built Orca inline playable visual: ${inlineVisualPath} (${(Buffer.byteLength(inlineVisualHtml) / 1024).toFixed(1)} KB)`,
);
