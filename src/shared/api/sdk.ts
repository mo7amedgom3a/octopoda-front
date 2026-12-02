/**
 * Entry point for API calls: re-exports the generated SDK and types, plus `unwrap`.
 * Always call SDK functions with `throwOnError: true`, so failures throw an ApiError
 * (see client.ts) and the result type is `{ data }`.
 */
export * from './generated/sdk.gen'
export type * from './generated/types.gen'

export async function unwrap<T>(promise: Promise<{ data: T }>): Promise<T> {
  return (await promise).data
}
