import { describe, expect, it, vi } from 'vitest'
import {
  appendLine,
  canRecogniseLocally,
  cleanSpokenLine,
  errorMessage,
  getRecognizer,
  isAppleMobile,
  removeLastLine,
  startDictation,
  type RecognizerConstructor,
} from './speech'
import { FakeRecognizer } from '../test/fakeSpeech'

function handlers() {
  return { onLine: vi.fn(), onInterim: vi.fn(), onStop: vi.fn(), onError: vi.fn() }
}

describe('speech helpers', () => {
  it('finds the prefixed and unprefixed recogniser, and none in Firefox', () => {
    expect(getRecognizer({ webkitSpeechRecognition: FakeRecognizer })).toBe(FakeRecognizer)
    expect(getRecognizer({ SpeechRecognition: FakeRecognizer })).toBe(FakeRecognizer)
    expect(getRecognizer({})).toBeNull()
  })

  it('knows iPhone and iPad, but not a Mac or Android', () => {
    expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)', maxTouchPoints: 5 })).toBe(true)
    expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)', maxTouchPoints: 5 })).toBe(true)
    expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)', maxTouchPoints: 0 })).toBe(false)
    expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (Linux; Android 15)', maxTouchPoints: 5 })).toBe(false)
  })

  it('tidies a spoken sentence into a line', () => {
    expect(cleanSpokenLine('  rolig att leka med.  ')).toBe('Rolig att leka med')
    expect(cleanSpokenLine('är du glad?')).toBe('Är du glad')
    expect(cleanSpokenLine('   ')).toBe('')
  })

  it('adds a line after the text without touching it', () => {
    expect(appendLine('', 'Glad')).toBe('Glad')
    expect(appendLine('Hjälpsam', 'Glad')).toBe('Hjälpsam\nGlad')
    expect(appendLine('Hjälpsam\n', 'Glad')).toBe('Hjälpsam\nGlad')
  })

  it('removes the last line only if it is the spoken one', () => {
    expect(removeLastLine('Hjälpsam\nGlad', 'Glad')).toBe('Hjälpsam')
    expect(removeLastLine('Glad', 'Glad')).toBe('')
    expect(removeLastLine('Glad\nHjälpsam', 'Glad')).toBe('Glad\nHjälpsam')
  })

  it('explains errors in Swedish and stays quiet about a deliberate stop', () => {
    expect(errorMessage('not-allowed', false)).toMatch(/Mikrofonen är blockerad/)
    expect(errorMessage('aborted', false)).toBeNull()
    expect(errorMessage('no-speech', false)).toBeNull()
    expect(errorMessage('no-speech', true)).toMatch(/Hörde inget/)
  })

  it('uses on-device recognition only when Swedish is available there', async () => {
    const ctor = (answer: string) =>
      Object.assign(class extends FakeRecognizer {}, { available: async () => answer }) as RecognizerConstructor
    expect(await canRecogniseLocally(ctor('available'))).toBe(true)
    expect(await canRecogniseLocally(ctor('downloadable'))).toBe(false)
    expect(await canRecogniseLocally(FakeRecognizer)).toBe(false)
  })
})

describe('startDictation', () => {
  it('listens in Swedish and turns each finished sentence into a line', () => {
    FakeRecognizer.instances = []
    const h = handlers()
    startDictation(FakeRecognizer, h, { oneSentence: false, local: false })
    const rec = FakeRecognizer.instances[0]
    expect(rec.lang).toBe('sv-SE')
    expect(rec.continuous).toBe(true)
    expect(rec.processLocally).toBeUndefined()

    rec.say(['du är bra på', false])
    expect(h.onInterim).toHaveBeenLastCalledWith('du är bra på')
    rec.say(['du är bra på att rita.', true])
    expect(h.onLine).toHaveBeenCalledWith('Du är bra på att rita')
  })

  it('starts again when the browser stops by itself, until the user stops', () => {
    FakeRecognizer.instances = []
    const h = handlers()
    const dictation = startDictation(FakeRecognizer, h, { oneSentence: false, local: true })
    FakeRecognizer.instances[0].end()
    expect(FakeRecognizer.instances).toHaveLength(2)
    expect(FakeRecognizer.instances[1].processLocally).toBe(true)
    expect(h.onStop).not.toHaveBeenCalled()

    dictation.stop()
    expect(FakeRecognizer.instances).toHaveLength(2)
    expect(h.onStop).toHaveBeenCalledOnce()
  })

  it('on iPhone stops after one sentence', () => {
    FakeRecognizer.instances = []
    const h = handlers()
    startDictation(FakeRecognizer, h, { oneSentence: true, local: false })
    const rec = FakeRecognizer.instances[0]
    expect(rec.continuous).toBe(false)
    rec.say(['glad', true])
    expect(h.onLine).toHaveBeenCalledWith('Glad')
    expect(h.onStop).toHaveBeenCalledOnce()
    expect(FakeRecognizer.instances).toHaveLength(1)
  })

  it('stops and reports a blocked microphone', () => {
    FakeRecognizer.instances = []
    const h = handlers()
    startDictation(FakeRecognizer, h, { oneSentence: false, local: false })
    const rec = FakeRecognizer.instances[0]
    rec.fail('not-allowed')
    rec.end()
    expect(h.onError).toHaveBeenCalledWith(expect.stringMatching(/blockerad/))
    expect(h.onStop).toHaveBeenCalledOnce()
    expect(FakeRecognizer.instances).toHaveLength(1)
  })
})
