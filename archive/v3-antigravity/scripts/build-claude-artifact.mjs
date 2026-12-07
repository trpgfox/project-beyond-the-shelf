import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';

const projectRoot = process.cwd();
const shareDir = path.join(projectRoot, 'share');
fs.mkdirSync(shareDir, { recursive: true });

const tmpDir = path.join(projectRoot, 'dist-claude');
await build({
  root: projectRoot,
  logLevel: 'silent',
  build: {
    outDir: tmpDir,
    emptyOutDir: true,
    sourcemap: false,
    minify: true,
    rollupOptions: {
      external: ['three'],
      output: {
        format: 'es',
        paths: {
          three: 'https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.js',
        },
      },
    },
  },
});

const assetsDir = path.join(tmpDir, 'assets');
const assetFiles = fs.readdirSync(assetsDir);
const jsFile = assetFiles.find((f) => f.endsWith('.js'));
const cssFile = assetFiles.find((f) => f.endsWith('.css'));

const appJs = fs
  .readFileSync(path.join(assetsDir, jsFile), 'utf8')
  .replace(/<\/script>/gi, '<\\/script>');
const appCss = cssFile
  ? fs.readFileSync(path.join(assetsDir, cssFile), 'utf8')
  : fs.readFileSync(path.join(projectRoot, 'src', 'styles.css'), 'utf8');
const rawHtml = fs.readFileSync(path.join(tmpDir, 'index.html'), 'utf8');

const claudeArtifactHtml = rawHtml
  .replace(/<link rel="stylesheet"[^>]*>/i, () => `<style>${appCss}</style>`)
  .replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/i, () => '')
  .replace(/<\/body>/i, () => `<script type="module">\n${appJs}\n</script>\n</body>`);

const outPath = path.join(shareDir, 'claude-artifact-beyond-the-shelf.html');
fs.writeFileSync(outPath, claudeArtifactHtml, 'utf8');
fs.rmSync(tmpDir, { recursive: true, force: true });

console.log(
  `Built Claude Artifact HTML: ${outPath} | total=${(Buffer.byteLength(claudeArtifactHtml) / 1024).toFixed(1)} KB (js=${(Buffer.byteLength(appJs) / 1024).toFixed(1)} KB, css=${(Buffer.byteLength(appCss) / 1024).toFixed(1)} KB)`,
);
