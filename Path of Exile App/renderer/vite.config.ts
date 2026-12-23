import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
const fileURLToPath = (url: URL) => decodeURIComponent(url.pathname).replace(/^\/([A-Za-z]:)/, '$1');
const previewOrigin = process.env.POE_COMPANION_PREVIEW_ORIGIN || 'http://127.0.0.1:4321';
if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(previewOrigin)) throw Error('Expected a loopback preview origin.');
export default defineConfig({
  plugins: [tailwindcss(), {
    name: 'legacy-background',
    generateBundle() {
      const fileName = 'devault-ascii-gradient.jpg';
      this.emitFile({ type: 'asset', fileName, source: readFileSync(new URL('./public/' + fileName, import.meta.url)) });
    },
  }],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)), '@legacy': fileURLToPath(new URL('../crafting-ui', import.meta.url)) } },
  server: { fs: { allow: ['..'] }, proxy: Object.fromEntries(['/api/market/','/assets','/tree-data','/data','/calculation-data.json','/catalog-data.json','/skills-data.json','/tag-data.json','/tooltip-data.json','/buff-data.json','/glossary-data.json','/unique-art.json'].map(path => [path, path === '/api/market/' ? { target: previewOrigin, changeOrigin: false } : previewOrigin])) },
  // The local server serves public/poe2 directly, avoiding a second copy of the archive.
  build: { target: 'es2022', copyPublicDir: false },
});
