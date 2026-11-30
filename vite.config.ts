import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

function apiProxy(target: string) {
  return {
    '/api': {
      target,
      changeOrigin: true,
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      allowedHosts: true,
      ...(env.BACKEND_PROXY_TARGET ? { proxy: apiProxy(env.BACKEND_PROXY_TARGET) } : {}),
    },
    preview: {
      host: '0.0.0.0',
      allowedHosts: true,
      // Same proxy in preview so a backend-enabled production build can be served locally.
      ...(env.BACKEND_PROXY_TARGET ? { proxy: apiProxy(env.BACKEND_PROXY_TARGET) } : {}),
    },
    build: { chunkSizeWarningLimit: 1400 },
  };
});
