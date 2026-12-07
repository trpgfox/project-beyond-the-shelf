/**
 * Claude 아티팩트용 단일 HTML 을 만든다.
 * - three 는 번들에 넣지 않고 jsDelivr 의 고정 버전 ESM 을 가져온다.
 * - 아티팩트 뷰어가 문서 골격(doctype/html/head/body)을 감싸므로 내용만 내보낸다.
 * - 같은 내용을 골격에 넣은 미리보기 파일도 함께 만들어 Playwright 로 검증한다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.js';
const FONT_URL = 'https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&family=Gowun+Dodum&display=swap';

const root = process.cwd();
const shareDir = path.join(root, 'share');
const tmpDir = path.join(root, 'dist-artifact');
fs.mkdirSync(shareDir, { recursive: true });

await build({
  root,
  logLevel: 'warn',
  build: {
    outDir: tmpDir,
    emptyOutDir: true,
    sourcemap: false,
    minify: true,
    modulePreload: false,
    rollupOptions: {
      external: ['three'],
      output: { format: 'es', paths: { three: THREE_URL } },
    },
  },
});

const assetsDir = path.join(tmpDir, 'assets');
const assets = fs.readdirSync(assetsDir);
const jsFiles = assets.filter((file) => file.endsWith('.js'));
const cssFiles = assets.filter((file) => file.endsWith('.css'));
if (jsFiles.length !== 1) throw new Error(`expected one JS chunk, got ${jsFiles.join(', ')}`);

const js = fs.readFileSync(path.join(assetsDir, jsFiles[0]), 'utf8').replace(/<\/script/gi, '<\\/script');
const css = cssFiles.map((file) => fs.readFileSync(path.join(assetsDir, file), 'utf8')).join('\n');
if (!js.includes(THREE_URL)) throw new Error('three was not externalized to the CDN URL');

const source = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const main = source.match(/<main id="app">[\s\S]*<\/main>/);
if (!main) throw new Error('index.html has no <main id="app">');

const content = [
  '<title>책장 너머</title>',
  '<meta name="claude:viewport-fit-sides" content="cover">',
  `<link rel="stylesheet" href="${FONT_URL}">`,
  `<style>${css}</style>`,
  main[0],
  `<script type="module">\n${js}\n</script>`,
  '',
].join('\n');

const outPath = path.join(shareDir, 'beyond-the-shelf-artifact.html');
fs.writeFileSync(outPath, content, 'utf8');

const preview = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
</head>
<body>
${content}</body>
</html>
`;
fs.writeFileSync(path.join(shareDir, 'artifact-preview.html'), preview, 'utf8');
fs.rmSync(tmpDir, { recursive: true, force: true });

const kb = (text) => (Buffer.byteLength(text) / 1024).toFixed(1);
console.log(`artifact: ${path.relative(root, outPath)} — ${kb(content)} KB (js ${kb(js)} KB, css ${kb(css)} KB)`);
