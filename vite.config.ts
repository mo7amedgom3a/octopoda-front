/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const api = env.VITE_API_URL || 'http://localhost:8400'
  return {
    // A second dev server (`scripts.loop_stack` in the backend) needs its own cache: two servers
    // sharing one overwrite each other's prebundled React.
    cacheDir: process.env.OCTO_VITE_CACHE_DIR,
    plugins: [
      // Must run before the React plugin.
      tanstackRouter({
        target: 'react',
        autoCodeSplitting: true,
        routesDirectory: './src/routes',
        generatedRouteTree: './src/app/routeTree.gen.ts',
      }),
      react(),
      tailwindcss(),
    ],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      port: 5180,
      strictPort: true,
      // Dev: the app calls its own origin and Vite forwards to the API, so local dev needs no CORS
      // (any port works) and response headers like ETag are readable.
      proxy: {
        '/v1': { target: api, changeOrigin: true, ws: true },
        '/health': { target: api, changeOrigin: true },
        // Terminal gateway on an execution node (e.g. VITE_EXEC_URL=http://<node>), when the API
        // returns a relative terminal path.
        ...(env.VITE_EXEC_URL
          ? { '/exec': { target: env.VITE_EXEC_URL, changeOrigin: true, ws: true } }
          : {}),
      },
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
              { name: 'tanstack', test: /node_modules[\\/]@tanstack[\\/]/ },
              // Agent replies are markdown (FE-07): keep that tree with the chat, not in the app shell.
              {
                name: 'markdown',
                test: /node_modules[\\/](react-markdown|remark-[^\\/]+|micromark[^\\/]*|mdast[^\\/]*|hast[^\\/]*|unist[^\\/]*|vfile[^\\/]*|unified|bail|trough|devlop|property-information|space-separated-tokens|comma-separated-tokens|html-url-attributes|style-to-[^\\/]+|ccount|escape-string-regexp|markdown-table|longest-streak|zwitch|is-plain-obj|trim-lines|decode-named-character-reference|stringify-entities|character-entities[^\\/]*|parse-entities)[@\\/]/,
              },
              // Loaded on demand (Tidy up, Export PNG, the .octo editor): keep them out of the eager vendor chunk.
              { name: 'vendor', test: /^(?!.*[\\/](elkjs|html-to-image|monaco-editor|@monaco-editor)[@\\/]).*node_modules[\\/]/ },
            ],
          },
        },
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      css: false,
    },
  }
})
