import { defineConfig } from 'vite';

// Relative base so the production bundle works from any host or subpath
// (e.g. https://user.github.io/repo/ or a static folder on any domain).
export default defineConfig({
  base: './',
});
