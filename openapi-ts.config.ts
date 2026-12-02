import { defineConfig } from '@hey-api/openapi-ts'

// Generates the typed client, Zod schemas and TanStack Query helpers from the
// FastAPI OpenAPI document (Pydantic is the single source of truth).
export default defineConfig({
  input: process.env.OPENAPI_URL ?? 'http://localhost:8000/openapi.json',
  output: { path: 'src/shared/api/generated', format: 'prettier' },
  plugins: [
    '@hey-api/client-fetch',
    '@hey-api/typescript',
    {
      name: 'zod',
      // Request validators are off: the generated client hands them a `Headers` instance, so every
      // required-header operation (change sets, imports, agent messages) failed validation before
      // the request was sent. Response validators stay on; the generated types guard the body.
      $resolvers: { validator: { request: () => null } },
    },
    { name: '@hey-api/sdk', validator: true },
    '@tanstack/react-query',
  ],
})
