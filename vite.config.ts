import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(() => {
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [react()],
      // 多页面：首页与收款后台（/admin）
      build: {
        rollupOptions: {
          input: {
            main: path.resolve(import.meta.dirname, 'index.html'),
            admin: path.resolve(import.meta.dirname, 'admin.html'),
          },
        },
      },
      resolve: {
        alias: {
          '@': path.resolve(import.meta.dirname, '.'),
        }
      }
    };
});
