import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // When Supabase is configured, the dev backend (which embeds the story seed and the
  // solution) is compiled out of the bundle entirely via this constant.
  const devBackend = !env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY;
  return {
    plugins: [react()],
    define: { __DEV_BACKEND__: JSON.stringify(devBackend) },
    resolve: {
      alias: {
        '@engine': fileURLToPath(new URL('./supabase/functions/_shared/engine', import.meta.url)),
      },
    },
    server: { host: true, port: 5173 },
    build: { chunkSizeWarningLimit: 900 },
    test: { include: ['tests/**/*.test.ts'] },
  } as any;
});
