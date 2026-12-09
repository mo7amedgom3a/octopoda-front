/**
 * The setup catalog contains exactly two placeholders. The API never fills `{token}` (it never has
 * the secret); the panel fills both from local state after a token is created.
 */
export function fillSnippet(code: string, endpoint: string, token: string | null): string {
  return code.replaceAll('{endpoint}', endpoint).replaceAll('{token}', token ?? 'oct_…')
}

export function isLocalEndpoint(endpointUrl: string): boolean {
  return /(^https?:\/\/)?(localhost|127\.0\.0\.1|\[::1\])/.test(endpointUrl)
}
