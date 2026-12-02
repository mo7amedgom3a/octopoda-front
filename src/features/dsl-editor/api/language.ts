/** `GET /v1/dsl/language` (untyped in OpenAPI): the `.octo` grammar the editor is built from. */
export interface OctoAttribute {
  key: string
  type: string
  enum?: string[]
  default?: unknown
  description?: string
  block?: string
}

export interface OctoKind {
  token: string
  typeKey: string
  aliases: string[]
  displayName: string
  container: boolean
  parents: string[]
  companions: string[]
  freeForm: boolean
  attributes: OctoAttribute[]
  connections: { target: string; intents: string[]; actions: string[] }[]
}

export interface OctoLanguage {
  id: string
  version: string
  extensions: string[]
  lineComment: string
  keywords: string[]
  kinds: OctoKind[]
  intents: { value: string; aliases: string[] }[]
  monarch: Record<string, unknown>
}
