import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'

import { Composer } from '../features/agent/components/Composer'
import { queryClient } from '@/shared/api/query-client'
import { mentionInChat, onMention, takeMentions } from '@/shared/lib/agent-commands'
import {
  insertMention,
  type Mention,
  mentionAt,
  mentionContext,
  mentionsIn,
  tokenFor,
} from '@/shared/lib/mentions'
import { useGraphStore } from '@/stores/graph'

const db: Mention = { type: 'component', id: 'cmp_db', name: 'orders-db', kind: 'aws_db_instance' }
const users: Mention = { type: 'icon', id: 'open/lucide/users', name: 'Users' }

describe('mention text', () => {
  it('sees the @word at the caret, not an email', () => {
    expect(mentionAt('look at @ord', 12)).toEqual({ start: 8, query: 'ord' })
    expect(mentionAt('@', 1)).toEqual({ start: 0, query: '' })
    expect(mentionAt('me@ord', 6)).toBeNull()
    expect(mentionAt('@orders db', 10)).toBeNull()
  })

  it('writes readable, unique tokens', () => {
    const note: Mention = { type: 'item', id: 'n1', name: 'Check with finance!' }
    expect(tokenFor(note, [])).toBe('check-with-finance')
    expect(tokenFor({ ...users, id: 'open/tabler/users' }, [{ ...users, token: 'users' }])).toBe(
      'users-2',
    )
    expect(tokenFor(users, [{ ...users, token: 'users' }])).toBe('users')
    expect(tokenFor({ type: 'item', id: 'n2', name: 'مذكرة' }, [])).toBe('item')
  })

  it('replaces what was typed', () => {
    expect(insertMention('make @ord bigger', 5, 9, 'orders-db')).toEqual({
      text: 'make @orders-db bigger',
      caret: 16,
    })
  })

  it('sends only what is still in the text, once', () => {
    const picked = [
      { ...db, token: 'orders-db' },
      { ...users, token: 'users' },
    ]
    expect(mentionsIn('Next to @orders-db.', picked).map((m) => m.id)).toEqual(['cmp_db'])
    expect(mentionsIn('see @orders-db-old', picked)).toEqual([])
    expect(mentionContext([db, users, db])).toEqual([
      { type: 'component', id: 'cmp_db' },
      { type: 'icon', id: 'open/lucide/users' },
    ])
  })
})

describe('mention in chat', () => {
  it('waits for the chat of its architecture, and is taken once', () => {
    const opened: string[] = []
    const stop = onMention((id) => opened.push(id))
    mentionInChat('arc_1', db)
    const taken: Mention[] = []
    takeMentions('arc_2', (m) => taken.push(m))()
    expect(taken).toEqual([])
    takeMentions('arc_1', (m) => taken.push(m))()
    takeMentions('arc_1', (m) => taken.push(m))()
    expect(taken).toEqual([db])
    expect(opened).toEqual(['arc_1'])
    stop()
  })
})

function Chat({ onSend, onPick }: { onSend: () => void; onPick: (m: Mention) => void }) {
  const [value, setValue] = useState('')
  return (
    <QueryClientProvider client={queryClient}>
      <Composer
        arcId="arc_1"
        value={value}
        onChange={setValue}
        onMention={(m) => {
          onPick(m)
          return tokenFor(m, [])
        }}
        selected={[db]}
        onSend={onSend}
        onStop={() => {}}
      />
    </QueryClientProvider>
  )
}

describe('the composer', () => {
  it('picks with the keyboard, and Enter sends once the list is closed', async () => {
    const component = (id: string, handle: string, ownedById: string | null = null) => ({
      id,
      handle,
      name: handle,
      kind: 'aws_sqs_queue',
      ownedById,
    })
    useGraphStore.setState({
      committed: {
        revision: 1,
        connections: {},
        components: {
          cmp_a: component('cmp_a', 'orders-dlq', 'cmp_b'),
          cmp_b: component('cmp_b', 'orders-queue'),
          cmp_c: component('cmp_c', 'web'),
        },
      } as never,
    })
    const user = userEvent.setup()
    const sent = vi.fn()
    const picked = vi.fn()
    render(<Chat onSend={sent} onPick={picked} />)
    expect(screen.getByLabelText('Selected on the canvas')).toHaveTextContent('orders-db')
    const input = screen.getByRole('textbox', { name: 'Message the agent' })
    await user.type(input, 'What is @orders')
    const options = await screen.findAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual([
      'orders-queueaws_sqs_queue',
      'orders-dlqaws_sqs_queue',
    ])
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{ArrowDown}{Enter}')
    expect(sent).not.toHaveBeenCalled()
    expect(picked).toHaveBeenCalledWith(expect.objectContaining({ id: 'cmp_a' }))
    expect(input).toHaveValue('What is @orders-dlq ')
    expect(screen.queryByRole('listbox')).toBeNull()
    await user.keyboard('{Enter}')
    expect(sent).toHaveBeenCalledOnce()
    await user.type(input, '@web')
    expect(await screen.findByRole('listbox')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})
