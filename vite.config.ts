import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const telegramTrial = mode === 'telegram';
  const env = loadEnv(mode, process.cwd(), 'KOTALOKA_');
  const target = new URL(env.KOTALOKA_LOCAL_FUNCTION ?? 'http://127.0.0.1:54321/functions/v1/kotaloka');
  if (target.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(target.hostname)) {
    throw new Error('Kotaloka only proxies to a local Supabase function.');
  }
  const proxy = {
    '^/api/kotaloka(?:/|$)': {
      target: target.origin,
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/api\/kotaloka/, target.pathname),
    },
  };
  return {
    base: './',
    define: telegramTrial ? {
      'import.meta.env.VITE_GAME_MODE': JSON.stringify('persistent'),
      'import.meta.env.VITE_TELEGRAM_BRIDGE': JSON.stringify('true'),
    } : undefined,
    server: { proxy },
    preview: { proxy },
    build: {
      chunkSizeWarningLimit: 1300,
      license: { fileName: 'licenses.md' },
      rollupOptions: {
        output: { manualChunks: { phaser: ['phaser'] } },
      },
    },
    test: { include: ['tests/**/*.test.ts'] },
  };
});
