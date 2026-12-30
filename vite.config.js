import { defineConfig } from 'vite';

// The home page, and one page per side project (side/<name>/index.html). Add each new project page here.
export default defineConfig({
  build: { rollupOptions: { input: ['index.html', 'side/never-flush-wipes/index.html', 'side/land-of-no-man/index.html'] } },
});
