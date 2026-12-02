import {
  isAgentChatVisible,
  isAgentRunActive,
  isOwnAgentProposal,
  rememberOwnAgentProposal,
  resetAgentProposalSignals,
  resetOwnProposalsForTests,
  setAgentChatBusy,
  setAgentChatVisible,
} from '@/services/own-proposals'

beforeEach(() => resetOwnProposalsForTests())

describe('own-proposals signals', () => {
  it('only suppresses the toast while a chat is on screen and a run is going', () => {
    expect(isAgentChatVisible()).toBe(false)
    expect(isAgentRunActive()).toBe(false)
    setAgentChatVisible('panel', true)
    expect(isAgentChatVisible()).toBe(true)
    setAgentChatBusy('panel', true)
    expect(isAgentRunActive()).toBe(true)
    setAgentChatBusy('panel', false)
    expect(isAgentRunActive()).toBe(false)
    setAgentChatVisible('panel', false)
    expect(isAgentChatVisible()).toBe(false)
  })

  it('treats several surfaces as one (panel and page, briefly both)', () => {
    setAgentChatVisible('panel', true)
    setAgentChatVisible('page', true)
    setAgentChatVisible('panel', false)
    expect(isAgentChatVisible()).toBe(true)
    setAgentChatVisible('page', false)
    expect(isAgentChatVisible()).toBe(false)
  })

  it('remembers the proposal ids our own stream already showed', () => {
    expect(isOwnAgentProposal('prp_1')).toBe(false)
    rememberOwnAgentProposal('prp_1')
    expect(isOwnAgentProposal('prp_1')).toBe(true)
    expect(isOwnAgentProposal(undefined)).toBe(false)
    expect(isOwnAgentProposal(42)).toBe(false)
  })

  it('leaves nothing suppressed when the studio resets', () => {
    setAgentChatVisible('panel', true)
    setAgentChatBusy('panel', true)
    resetAgentProposalSignals()
    expect(isAgentChatVisible()).toBe(false)
    expect(isAgentRunActive()).toBe(false)
  })
})
