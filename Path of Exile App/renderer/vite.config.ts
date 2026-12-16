import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
const fileURLToPath = (url: URL) => decodeURIComponent(url.pathname).replace(/^\/([A-Za-z]:)/, '$1');
export default defineConfig({
  plugins: [tailwindcss(), {
    name: 'legacy-background',
    generateBundle() {
      const fileName = 'devault-ascii-gradient.jpg';
      this.emitFile({ type: 'asset', fileName, source: readFileSync(new URL('./public/' + fileName, import.meta.url)) });
    },
  }],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)), '@legacy': fileURLToPath(new URL('../crafting-ui', import.meta.url)) } },
  server: { fs: { allow: ['..'] }, proxy: Object.fromEntries(['/assets','/tree-data','/data','/calculation-data.json','/catalog-data.json','/skills-data.json','/tag-data.json','/tooltip-data.json','/buff-data.json','/glossary-data.json','/unique-art.json'].map(path => [path, 'http://127.0.0.1:4321'])) },
  // The local server serves public/poe2 directly, avoiding a second copy of the archive.
  build: { target: 'es2022', copyPublicDir: false },
});
