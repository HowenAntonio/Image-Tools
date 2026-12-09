import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// base './' agar jalan di GitHub Pages (subpath repo) tanpa konfigurasi tambahan
export default defineConfig({
  base: './',
  plugins: [svelte()],
});
