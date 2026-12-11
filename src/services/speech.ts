/**
 * Swedish voice input through the browser's Web Speech API. Every sentence the
 * user says becomes one new line in the word list.
 *
 * Chrome, Edge and Safari support it (Chrome and Safari with the `webkit`
 * prefix); Firefox does not. Safari on iPhone and iPad has known bugs when it
 * listens for a long time, so there it listens for one sentence per press.
 */

export const SPEECH_LANG = 'sv-SE'

/** localStorage key: the user has seen the note on where the audio goes. */
export const SPEECH_INFO_KEY = 'wordcloud-speech-info-seen'

/** The parts of the browser's SpeechRecognition that the app uses. */
export interface Recognizer {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  processLocally?: boolean
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

type Availability = 'available' | 'downloadable' | 'downloading' | 'unavailable'

export interface RecognizerConstructor {
  new (): Recognizer
  /** Newer Chrome: can this language be recognised on the device? */
  available?: (options: { langs: string[]; processLocally: boolean }) => Promise<Availability>
}

interface SpeechWindow {
  SpeechRecognition?: RecognizerConstructor
  webkitSpeechRecognition?: RecognizerConstructor
}

/** The browser's speech recogniser, or null where there is none (Firefox). */
export function getRecognizer(win: object = window): RecognizerConstructor | null {
  const w = win as SpeechWindow
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/** iPhone and iPad, where every browser runs on Safari's engine. */
export function isAppleMobile(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator): boolean {
  if (/iPhone|iPad|iPod/.test(nav.userAgent)) return true
  // iPadOS reports itself as a Mac, but Macs have no touch screen.
  return /Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1
}

/** Tidies a recognised sentence into a line: trimmed, no full stop at the end. */
export function cleanSpokenLine(spoken: string): string {
  const line = spoken
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?…,;:]+$/u, '')
    .trim()
  return line.charAt(0).toLocaleUpperCase('sv-SE') + line.slice(1)
}

/** Adds a line after whatever is in the text, which stays untouched. */
export function appendLine(text: string, line: string): string {
  if (line === '') return text
  if (text === '' || text.endsWith('\n')) return text + line
  return `${text}\n${line}`
}

/** Removes the last line if it is `line`. Used to undo the latest spoken line. */
export function removeLastLine(text: string, line: string): string {
  const trimmed = text.replace(/\n+$/, '')
  const cut = trimmed.lastIndexOf('\n')
  if (trimmed.slice(cut + 1) !== line) return text
  return cut === -1 ? '' : trimmed.slice(0, cut)
}

/** Swedish message for a recognition error, or null when it needs none. */
export function errorMessage(error: string, oneSentence: boolean): string | null {
  switch (error) {
    case 'aborted':
      return null
    case 'no-speech':
      return oneSentence ? 'Hörde inget. Tryck och försök igen.' : null
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Mikrofonen är blockerad. Tillåt mikrofonen för sidan i webbläsarens inställningar.'
    case 'audio-capture':
      return 'Hittar ingen mikrofon.'
    case 'network':
      return 'Taligenkänningen behöver internet. Kontrollera anslutningen.'
    case 'language-not-supported':
      return 'Den här webbläsaren kan inte tolka svenska.'
    default:
      return 'Taligenkänningen slutade fungera. Försök igen.'
  }
}

export interface DictationHandlers {
  /** A sentence is fully recognised. */
  onLine(line: string): void
  /** What is being recognised right now, or '' when nothing is. */
  onInterim(text: string): void
  /** Listening has stopped, by the user, an error or (one sentence) by itself. */
  onStop(): void
  onError(message: string): void
}

export interface Dictation {
  stop(): void
  /** True when the audio never leaves the device. */
  local: boolean
}

/** Is Swedish recognised on the device, so no audio is sent anywhere? */
export async function canRecogniseLocally(ctor: RecognizerConstructor): Promise<boolean> {
  if (!ctor.available) return false
  try {
    return (await ctor.available({ langs: [SPEECH_LANG], processLocally: true })) === 'available'
  } catch {
    return false
  }
}

/**
 * Starts listening. In continuous mode the browser may stop by itself after a
 * silence; it is then restarted until the user stops.
 */
export function startDictation(
  ctor: RecognizerConstructor,
  handlers: DictationHandlers,
  options: { oneSentence: boolean; local: boolean },
): Dictation {
  let stopped = false
  let failed = false
  let recognizer: Recognizer

  function begin() {
    recognizer = new ctor()
    recognizer.lang = SPEECH_LANG
    recognizer.continuous = !options.oneSentence
    recognizer.interimResults = true
    recognizer.maxAlternatives = 1
    if (options.local) recognizer.processLocally = true

    recognizer.onresult = (event) => {
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        const spoken = result[0]?.transcript ?? ''
        if (result.isFinal) {
          const line = cleanSpokenLine(spoken)
          if (line !== '') handlers.onLine(line)
        } else {
          interim += spoken
        }
      }
      handlers.onInterim(interim.trim())
      // Safari on iPhone can keep the microphone open after the sentence.
      if (options.oneSentence && interim === '' && event.results[event.results.length - 1]?.isFinal) {
        stopped = true
        recognizer.stop()
      }
    }
    recognizer.onerror = (event) => {
      const message = errorMessage(event.error, options.oneSentence)
      if (message === null) return
      failed = true
      handlers.onError(message)
    }
    recognizer.onend = () => {
      handlers.onInterim('')
      if (!stopped && !failed && !options.oneSentence) {
        try {
          begin()
          return
        } catch {
          // Fall through and report that listening stopped.
        }
      }
      handlers.onStop()
    }
    recognizer.start()
  }

  begin()
  return {
    local: options.local,
    stop() {
      stopped = true
      recognizer.stop()
    },
  }
}
