import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
const fileURLToPath = (url: URL) => decodeURIComponent(url.pathname).replace(/^\/([A-Za-z]:)/, '$1');
const previewOrigin = process.env.POE_COMPANION_PREVIEW_ORIGIN || 'http://127.0.0.1:4321';
if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(previewOrigin)) throw Error('Expected a loopback preview origin.');
export default defineConfig({
  plugins: [
    tailwindcss(),
    {
      name: 'offline-font-license',
      generateBundle() {
        // The offline build embeds the font in its CSS. Ship the matching license alongside it.
        const file = new URL('./node_modules/@fontsource-variable/ibm-plex-sans/LICENSE', import.meta.url);
        this.emitFile({ type: 'asset', fileName: 'LICENSE-IBM-Plex-Sans.txt', source: readFileSync(file, 'utf8').replace(/[ \t]+$/gm, '') });
      },
    },
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)), '@legacy': fileURLToPath(new URL('../crafting-ui', import.meta.url)) } },
  server: { fs: { allow: ['..'] }, proxy: { '/api/market/': { target: previewOrigin, changeOrigin: false } } },
  // The local server serves public/poe2 directly, avoiding a second copy of the archive.
  build: { target: 'es2022', copyPublicDir: false },
});
