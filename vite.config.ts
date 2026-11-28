import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';

// Plain Three.js app (no UI framework). The HUD is a DOM overlay over the canvas.
// `base` is relative so the same build works on GitHub Pages project sites,
// on a custom domain, or opened from disk.
export default defineConfig({
  base: './',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
  },
});
