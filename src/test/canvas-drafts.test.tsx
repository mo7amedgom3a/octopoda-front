import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { drawingNodes } from '@/canvas/drawing/flow'
import { draftCounts, previewDrawing } from '@/canvas/drawing/preview'
import type { DrawingItem } from '@/canvas/drawing/document'
import { oneColour } from '@/canvas/drawing/tones'
import { ResourceCard } from '@/canvas/nodes/cards'
import { queryClient } from '@/shared/api/query-client'
import type { CanvasDraftOut } from '@/shared/api/sdk'
import { listenCanvasCommands } from '@/shared/lib/canvas-commands'

import { CanvasDraftCard } from '../features/agent/components/CanvasDraftCard'
import { SessionList } from '../features/agent/components/SessionList'
import { CanvasDraftBanner } from '../features/architecture-canvas/components/CanvasDraftBanner'
import { CanvasMenu } from '../features/architecture-canvas/components/CanvasMenu'
import { server } from './msw'

const item = (id: string, more: Partial<DrawingItem> = {}): DrawingItem => ({
  id,
  type: 'shape',
  shape: 'rectangle',
  x: 0,
  y: 0,
  width: 300,
  height: 200,
  ...more,
})

const draft = (more: Partial<CanvasDraftOut> = {}): CanvasDraftOut => ({
  id: 'cdr_1',
  architectureId: 'arc_1',
  viewId: 'default',
  status: 'draft',
  stale: false,
  nodes: {},
  hidden: null,
  drawing: { items: [item('pres_new'), item('pres_same')], connectors: [] },
  icons: {},
  changes: { added: ['pres_new'], changed: [], removed: ['pres_old'], components: ['cmp_a'] },
  createdAt: '2026-12-26T10:00:00Z',
  updatedAt: '2026-12-26T10:00:00Z',
  ...more,
})

describe('what a canvas draft would draw', () => {
  it('shows what is new and what goes', () => {
    const now = { items: [item('pres_old'), item('pres_same')], connectors: [] }
    const { doc, diff } = previewDrawing(draft(), now)
    expect(doc.items.map((i) => i.id)).toEqual(['pres_new', 'pres_same', 'pres_old'])
    expect(Object.fromEntries(diff)).toEqual({ pres_new: 'added', pres_old: 'removed' })
  })

  it('keeps the drawing when only looks change', () => {
    const now = { items: [item('pres_old')], connectors: [] }
    expect(previewDrawing(draft({ drawing: null }), now).doc).toBe(now)
  })

  it('counts in words', () => {
    expect(draftCounts({ added: 2, changed: 0, components: 1 })).toBe(
      '2 added, 1 component restyled',
    )
  })
})

it('an empty box around components lets clicks through to them', () => {
  const card = new Map([['cmp_a', { x: 40, y: 40, width: 200, height: 80 }]])
  const classes = (more: Partial<DrawingItem>, rects = card) =>
    drawingNodes({ items: [item('pres_1', more)], connectors: [] }, rects, true)[0]!.className
  expect(classes({})).toBe('octo-outline')
  expect(classes({ style: { fill: 'blue' } })).toBeUndefined()
  expect(classes({}, new Map())).toBeUndefined()
})

it('one-colour icons take a colour, service icons keep theirs', () => {
  expect(oneColour('open/lucide/users', null)).toBe(true)
  expect(oneColour('aws/resource/users', 'https://x/icons/resource/users/48-light.svg')).toBe(true)
  expect(oneColour('aws/service/lambda', 'https://x/icons/service/lambda/64.svg')).toBe(false)
})

it('a card shows its colour, and a selection stays visible', () => {
  const data = {
    name: 'orders-api',
    kind: 'aws_lambda_function',
    kindLabel: 'Lambda',
    iconUrl: null,
    category: null,
    isContainer: false,
    pending: false,
    childCount: 0,
    tone: 'red' as const,
  }
  const { rerender } = render(<ResourceCard data={data} />)
  const card = screen.getByTestId('node-orders-api')
  expect(card).toHaveAttribute('data-tone', 'red')
  expect(card.getAttribute('style')).toContain('border-color')
  rerender(<ResourceCard data={data} selected />)
  expect(card.getAttribute('style')).not.toContain('border-color')
})

describe('the preview bar', () => {
  const calls = { onApply: vi.fn(), onDiscard: vi.fn(), onRefresh: vi.fn(), onClose: vi.fn() }

  it('applies, or updates first when the page moved on', async () => {
    const { rerender } = render(
      <CanvasDraftBanner draft={draft()} busy={false} editable {...calls} />,
    )
    expect(screen.getByRole('region')).toHaveTextContent('1 added, 1 removed, 1 component restyled')
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(calls.onApply).toHaveBeenCalledOnce()
    rerender(<CanvasDraftBanner draft={draft({ stale: true })} busy={false} editable {...calls} />)
    expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Update preview' }))
    expect(calls.onRefresh).toHaveBeenCalledOnce()
  })

  it('only shows it to viewers', () => {
    render(<CanvasDraftBanner draft={draft()} busy={false} editable={false} {...calls} />)
    expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
  })
})

it('the right-click menu colours a component and takes the colour away', async () => {
  const onTone = vi.fn()
  const target = { id: 'cmp_a', x: 0, y: 0 }
  render(<CanvasMenu target={target} tone="blue" onClose={() => {}} onTone={onTone} />)
  expect(screen.queryByRole('menuitem', { name: 'Mention in chat' })).toBeNull()
  screen.getByRole('menuitem', { name: 'Appearance' }).focus()
  await userEvent.keyboard('{ArrowRight}')
  expect(await screen.findByRole('menuitemcheckbox', { name: 'Blue' })).toBeChecked()
  await userEvent.click(screen.getByRole('menuitem', { name: 'Reset' }))
  expect(onTone).toHaveBeenCalledWith('cmp_a', null)
})

describe('in the chat', () => {
  beforeEach(() => queryClient.clear())
  const show = (ui: React.ReactNode) =>
    render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)

  it('the card previews a draft', async () => {
    server.use(
      http.get('*/v1/architectures/arc_1/canvas-drafts/cdr_1', () => HttpResponse.json(draft())),
    )
    const seen = vi.fn()
    const stop = listenCanvasCommands(seen)
    show(<CanvasDraftCard arcId="arc_1" report={{ draftId: 'cdr_1', counts: { added: 1 } }} />)
    await userEvent.click(screen.getByRole('button', { name: 'Preview on canvas' }))
    expect(seen).toHaveBeenCalledWith({ type: 'preview-canvas', draftId: 'cdr_1' })
    stop()
  })

  it('a discarded draft has nothing left to do', async () => {
    server.use(
      http.get('*/v1/architectures/arc_1/canvas-drafts/cdr_1', () =>
        HttpResponse.json(draft({ status: 'discarded' })),
      ),
    )
    show(<CanvasDraftCard arcId="arc_1" report={{ draftId: 'cdr_1' }} />)
    expect(await screen.findByText(/Discarded/)).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('lists earlier chats and opens one', async () => {
    const session = (id: string, title: string | null, status: string) => ({
      id,
      projectId: 'prj_1',
      architectureId: 'arc_1',
      title,
      client: 'studio',
      status,
      tokensUsed: 0,
      createdAt: '2026-12-26T10:00:00Z',
      updatedAt: '2026-12-26T10:00:00Z',
      streamChannel: null,
    })
    server.use(
      http.get('*/v1/architectures/arc_1/agent/sessions', () =>
        HttpResponse.json({
          data: [session('ses_2', 'Tidy the page', 'waiting'), session('ses_1', null, 'active')],
          nextCursor: null,
        }),
      ),
    )
    const onOpen = vi.fn()
    show(<SessionList arcId="arc_1" active="ses_2" onOpen={onOpen} />)
    await userEvent.click(screen.getByRole('button', { name: 'Earlier chats' }))
    const now = await screen.findByRole('button', { name: /Tidy the page/ })
    expect(now).toHaveTextContent('Waiting for you')
    expect(now).toHaveAttribute('aria-current', 'true')
    await userEvent.click(screen.getByRole('button', { name: /Untitled chat/ }))
    expect(onOpen).toHaveBeenCalledWith('ses_1')
  })
})
