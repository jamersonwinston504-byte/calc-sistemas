import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  // Reutiliza a configuração Firebase já mantida na raiz do monorepo.
  envDir: '..',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalizedId = id.replace(/\\/g, '/');
          if (!normalizedId.includes('/node_modules/')) return;
          if (normalizedId.includes('/@firebase/') || normalizedId.includes('/firebase/')) return 'firebase-vendor';
          if (normalizedId.includes('/react/') || normalizedId.includes('/react-dom/')) return 'react-vendor';
          if (normalizedId.includes('/motion/')) return 'motion-vendor';
          if (normalizedId.includes('/lucide-react/')) return 'icons-vendor';
        },
      },
    },
  },
  server: {
    hmr: process.env.DISABLE_HMR !== 'true',
  },
});
