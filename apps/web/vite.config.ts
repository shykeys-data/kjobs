import { reactRouter } from '@react-router/dev/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [reactRouter()],
  build: { assetsInlineLimit: 0 },
  // Workspace packages run from their own dist at runtime, next to the database pool.
  ssr: { external: ['@kjobs/core', '@kjobs/db', '@kjobs/shared'] },
});
