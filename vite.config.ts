import fs from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

function copyAssetsToDist() {
  return {
    name: 'copy-assets-to-dist',
    closeBundle() {
      const srcDir = path.resolve(__dirname, 'assets');
      const outDir = path.resolve(__dirname, 'dist', 'assets');
      if (fs.existsSync(srcDir)) {
        fs.cpSync(srcDir, outDir, {recursive: true});
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), copyAssetsToDist()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: false,
  },
});
