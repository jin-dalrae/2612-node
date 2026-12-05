import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    // Shaders are imported from ../apps/rainlightOptics so the oF study and the web app share one source.
    fs: { allow: ['..'] },
  },
  build: {
    rollupOptions: {
      input: {
        control: resolve(__dirname, 'index.html'),
        display: resolve(__dirname, 'display.html'),
        studies: resolve(__dirname, 'studies.html'),
      },
    },
  },
});
