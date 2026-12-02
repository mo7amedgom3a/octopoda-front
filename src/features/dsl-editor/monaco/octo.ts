/**
 * Registers `.octo` with Monaco from `GET /v1/dsl/language`: Monarch tokenizer, comments and
 * brackets, context-aware completions and hovers.
 */
import type { languages, Position, editor } from 'monaco-editor'

import type { OctoLanguage } from '../api/language'
import { cursorContext, handlesIn, intentsFor, kindIndex } from '../lib/context'
import type { Monaco } from './setup'

export const OCTO = 'octo'
let registered = false

const strip = (s?: string) => s?.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')

export function registerOcto(monaco: Monaco, lang: OctoLanguage) {
  if (registered) return
  registered = true
  const kinds = kindIndex(lang)
  const K = monaco.languages.CompletionItemKind

  monaco.languages.register({ id: OCTO, extensions: lang.extensions })
  monaco.languages.setMonarchTokensProvider(
    OCTO,
    lang.monarch as unknown as languages.IMonarchLanguage,
  )
  monaco.languages.setLanguageConfiguration(OCTO, {
    comments: { lineComment: lang.lineComment },
    brackets: [['[', ']']],
    autoClosingPairs: [
      { open: '"', close: '"', notIn: ['string'] },
      { open: '[', close: ']' },
    ],
    surroundingPairs: [
      { open: '"', close: '"' },
      { open: '[', close: ']' },
    ],
  })

  monaco.languages.registerCompletionItemProvider(OCTO, {
    triggerCharacters: [' ', '='],
    provideCompletionItems(model: editor.ITextModel, position: Position) {
      const line = model.getLineContent(position.lineNumber).slice(0, position.column - 1)
      const word = model.getWordUntilPosition(position)
      const range = new monaco.Range(
        position.lineNumber,
        word.startColumn,
        position.lineNumber,
        word.endColumn,
      )
      const ctx = cursorContext(line, kinds)
      const handles = handlesIn(model.getValue(), kinds)
      const item = (
        label: string,
        kind: languages.CompletionItemKind,
        insertText: string,
        detail?: string,
        doc?: string,
      ) => ({
        label,
        kind,
        insertText,
        detail,
        documentation: doc,
        range,
      })
      let suggestions: languages.CompletionItem[] = []
      switch (ctx.type) {
        case 'line-start':
          suggestions = [
            ...lang.kinds.map((k) =>
              item(k.token, K.Class, `${k.token} `, k.displayName, k.typeKey),
            ),
            ...[...handles.keys()].map((h) =>
              item(h, K.Reference, `${h} -> `, `connect ${handles.get(h)!.displayName}`),
            ),
          ]
          break
        case 'after-handle':
          suggestions = [item('->', K.Operator, '-> ', 'connect to…')]
          break
        case 'edge-target': {
          const from = handles.get(ctx.from)
          suggestions = [...handles]
            .filter(([h, k]) => h !== ctx.from && intentsFor(from, k).length > 0)
            .map(([h, k]) => item(h, K.Reference, `${h} : `, k.displayName))
          break
        }
        case 'edge-intent':
          suggestions = intentsFor(handles.get(ctx.from), handles.get(ctx.to)).map((i) =>
            item(i, K.EnumMember, i, 'intent'),
          )
          break
        case 'owner':
          suggestions = [...handles].map(([h, k]) => item(h, K.Reference, h, k.displayName))
          break
        case 'attribute':
          suggestions = [
            item('of', K.Keyword, 'of ', 'owned by another component'),
            ...ctx.kind.attributes
              .filter(
                (a) => !ctx.used.includes(a.key) && !['id', 'tags_all', 'region'].includes(a.key),
              )
              .map((a) =>
                item(
                  a.key,
                  K.Property,
                  a.type === 'boolean' ? a.key : `${a.key}=`,
                  a.type +
                    (a.default !== undefined ? ` · default ${JSON.stringify(a.default)}` : ''),
                  strip(a.description),
                ),
              ),
          ]
          break
        case 'value': {
          const attr = ctx.kind.attributes.find((a) => a.key === ctx.key)
          const values = attr?.enum ?? (attr?.type === 'boolean' ? ['true', 'false'] : [])
          suggestions = values.map((v) => item(v, K.Value, v, attr?.type))
          break
        }
      }
      return { suggestions }
    },
  })

  monaco.languages.registerHoverProvider(OCTO, {
    provideHover(model: editor.ITextModel, position: Position) {
      const word = model.getWordAtPosition(position)
      if (!word) return null
      const lineText = model.getLineContent(position.lineNumber)
      const text = lineText.slice(word.startColumn - 1, word.endColumn - 1)
      const range = new monaco.Range(
        position.lineNumber,
        word.startColumn,
        position.lineNumber,
        word.endColumn,
      )
      const kind = kinds.get(text)
      if (kind && lineText.trimStart().startsWith(text)) {
        const lines = [`**${kind.displayName}** \`${kind.typeKey}\``]
        if (kind.parents.length) lines.push(`Lives inside: ${kind.parents.join(', ')}`)
        if (kind.companions.length) lines.push(`Companions: ${kind.companions.join(', ')}`)
        return { range, contents: lines.map((value) => ({ value })) }
      }
      const lineKind = kinds.get(lineText.trim().split(/\s+/)[0] ?? '')
      const attr = lineKind?.attributes.find((a) => a.key === text)
      if (attr && lineText[word.endColumn - 1] !== ' ') {
        const lines = [`**${attr.key}** · ${attr.type}`]
        if (attr.default !== undefined) lines.push(`Default: \`${JSON.stringify(attr.default)}\``)
        if (attr.enum) lines.push(`One of: ${attr.enum.map((e) => `\`${e}\``).join(', ')}`)
        if (attr.description) lines.push(strip(attr.description)!)
        return { range, contents: lines.map((value) => ({ value })) }
      }
      return null
    },
  })
}
