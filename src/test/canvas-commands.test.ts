import { describe, expect, it } from 'vitest'

import {
  listenCanvasCommands,
  sendCanvasCommand,
  type CanvasCommand,
} from '@/shared/lib/canvas-commands'

describe('canvas commands', () => {
  it('holds a command until the canvas listens, then delivers it once', () => {
    sendCanvasCommand({ type: 'focus', componentId: 'cmp_1' })
    const got: CanvasCommand[] = []
    const stop = listenCanvasCommands((command) => got.push(command))
    expect(got).toEqual([{ type: 'focus', componentId: 'cmp_1' }])
    stop()
    const again: CanvasCommand[] = []
    listenCanvasCommands((command) => again.push(command))()
    expect(again).toEqual([])
  })

  it('delivers straight to a mounted canvas', () => {
    const got: CanvasCommand[] = []
    const stop = listenCanvasCommands((command) => got.push(command))
    sendCanvasCommand({ type: 'tidy' })
    expect(got).toEqual([{ type: 'tidy' }])
    stop()
  })
})
