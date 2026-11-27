import { defineConfig } from '@hey-api/openapi-ts'

// Generates the typed client, Zod schemas and TanStack Query helpers from the
// FastAPI OpenAPI document (Pydantic is the single source of truth).
export default defineConfig({
  input: process.env.OPENAPI_URL ?? 'http://localhost:8000/openapi.json',
  output: { path: 'src/shared/api/generated', format: 'prettier' },
  plugins: [
    '@hey-api/client-fetch',
    '@hey-api/typescript',
    { name: 'zod' },
    { name: '@hey-api/sdk', validator: true },
    '@tanstack/react-query',
  ],
})
