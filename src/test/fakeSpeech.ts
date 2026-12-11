import type { Recognizer } from '../services/speech'

/** A stand-in for the browser recogniser that the test drives by hand. */
export class FakeRecognizer implements Recognizer {
  static instances: FakeRecognizer[] = []
  lang = ''
  continuous = false
  interimResults = false
  maxAlternatives = 0
  processLocally?: boolean
  onresult: Recognizer['onresult'] = null
  onerror: Recognizer['onerror'] = null
  onend: Recognizer['onend'] = null
  started = false
  constructor() {
    FakeRecognizer.instances.push(this)
  }
  start() {
    this.started = true
  }
  stop() {
    this.end()
  }
  abort() {
    this.end()
  }
  end() {
    if (!this.started) return
    this.started = false
    this.onend?.()
  }
  /** Sends results; each is [transcript, isFinal]. */
  say(...results: [string, boolean][]) {
    const list = results.map(([transcript, isFinal]) => Object.assign([{ transcript, confidence: 1 }], { isFinal }))
    this.onresult?.({ resultIndex: 0, results: list } as unknown as SpeechRecognitionEvent)
  }
  fail(error: string) {
    this.onerror?.({ error } as SpeechRecognitionErrorEvent)
  }
}
