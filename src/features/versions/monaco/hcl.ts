import type * as Monaco from 'monaco-editor'

let registered = false

/** Monaco has no HCL grammar in its basic set; register a small Monarch one for Terraform. */
export function registerHcl(monaco: typeof Monaco) {
  if (registered) return
  registered = true
  monaco.languages.register({ id: 'hcl' })
  monaco.languages.setLanguageConfiguration('hcl', {
    comments: { lineComment: '#' },
    brackets: [
      ['{', '}'],
      ['[', ']'],
      ['(', ')'],
    ],
    autoClosingPairs: [
      { open: '{', close: '}' },
      { open: '[', close: ']' },
      { open: '(', close: ')' },
      { open: '"', close: '"' },
    ],
  })
  monaco.languages.setMonarchTokensProvider('hcl', {
    keywords: [
      'resource',
      'data',
      'module',
      'variable',
      'output',
      'provider',
      'terraform',
      'locals',
      'moved',
      'for_each',
      'count',
      'depends_on',
      'required_providers',
      'required_version',
      'source',
      'version',
      'lifecycle',
      'provisioner',
      'dynamic',
      'content',
    ],
    tokenizer: {
      root: [
        [/#.*$/, 'comment'],
        [/\/\/.*$/, 'comment'],
        [/\/\*/, 'comment', '@comment'],
        [/"([^"\\]|\\.)*"/, 'string'],
        [/\b(true|false|null)\b/, 'keyword'],
        [/\b\d+(\.\d+)?\b/, 'number'],
        [/[a-zA-Z_][\w-]*/, { cases: { '@keywords': 'keyword', '@default': 'identifier' } }],
        [/[{}()[\]]/, '@brackets'],
        [/=/, 'operator'],
      ],
      comment: [
        [/[^*/]+/, 'comment'],
        [/\*\//, 'comment', '@pop'],
        [/./, 'comment'],
      ],
    },
  })
}
