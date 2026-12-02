import { forgetLastSession, readLastSession, rememberLastSession } from '@/features/agent'

beforeEach(() => {
  localStorage.clear()
})

describe('agent session storage', () => {
  it('remembers the last chat per architecture', () => {
    expect(readLastSession('arc_1')).toBeNull()
    rememberLastSession('arc_1', 'ses_1')
    rememberLastSession('arc_2', 'ses_2')
    expect(readLastSession('arc_1')).toBe('ses_1')
    expect(readLastSession('arc_2')).toBe('ses_2')
    forgetLastSession('arc_1')
    expect(readLastSession('arc_1')).toBeNull()
    expect(readLastSession('arc_2')).toBe('ses_2')
  })

  it('ignores a value that is not a session id', () => {
    localStorage.setItem('octopoda-agent:arc_1', 'nonsense')
    expect(readLastSession('arc_1')).toBeNull()
  })

  it('survives a storage that throws (private mode)', () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    const remove = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(readLastSession('arc_1')).toBeNull()
    expect(() => rememberLastSession('arc_1', 'ses_1')).not.toThrow()
    expect(() => forgetLastSession('arc_1')).not.toThrow()
    get.mockRestore()
    set.mockRestore()
    remove.mockRestore()
  })
})
