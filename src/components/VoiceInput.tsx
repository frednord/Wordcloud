import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Undo2 } from 'lucide-react'
import { clsx } from 'clsx'
import {
  SPEECH_INFO_KEY,
  canRecogniseLocally,
  getRecognizer,
  isAppleMobile,
  startDictation,
  type Dictation,
} from '../services/speech'

interface Props {
  /** Adds a spoken line after the text. */
  onAddLine(line: string): void
  /** Removes `line` again if it is still the last line. */
  onRemoveLine(line: string): void
  /** Classes that place the button in the surrounding grid. */
  buttonClassName?: string
  /** Classes that place the status area in the surrounding grid. */
  statusClassName?: string
}

function infoSeen(): boolean {
  try {
    return localStorage.getItem(SPEECH_INFO_KEY) === '1'
  } catch {
    return true
  }
}

/**
 * The "Tala in" button and what is shown while listening. Renders two grid
 * items (button and status) so the page can place them apart on wide and
 * narrow screens. Renders a short note instead where speech is unsupported.
 */
export function VoiceInput({ onAddLine, onRemoveLine, buttonClassName, statusClassName }: Props) {
  const [ctor] = useState(() => getRecognizer())
  const [oneSentence] = useState(() => isAppleMobile())
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [lastLine, setLastLine] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [local, setLocal] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  const dictationRef = useRef<Dictation | null>(null)

  useEffect(() => () => dictationRef.current?.stop(), [])

  if (!ctor) {
    return (
      <p className={clsx('text-base text-slate-600', statusClassName)}>
        Tal-inmatning fungerar i Chrome, Edge och Safari.
      </p>
    )
  }
  const recognizer = ctor

  async function start() {
    setError(null)
    setLastLine(null)
    if (!infoSeen()) setShowInfo(true)
    const onDevice = await canRecogniseLocally(recognizer)
    setLocal(onDevice)
    try {
      dictationRef.current = startDictation(
        recognizer,
        {
          onLine(line) {
            onAddLine(line)
            setLastLine(line)
          },
          onInterim: setInterim,
          onStop() {
            dictationRef.current = null
            setListening(false)
            setInterim('')
          },
          onError: setError,
        },
        { oneSentence, local: onDevice },
      )
      setListening(true)
    } catch {
      setError('Taligenkänningen kunde inte starta. Försök igen.')
    }
  }

  function stop() {
    dictationRef.current?.stop()
  }

  function undo() {
    if (lastLine === null) return
    onRemoveLine(lastLine)
    setLastLine(null)
  }

  function closeInfo() {
    setShowInfo(false)
    try {
      localStorage.setItem(SPEECH_INFO_KEY, '1')
    } catch {
      // Private mode: the note shows again next time, which is fine.
    }
  }

  const idleLabel = oneSentence ? 'Tala in en mening' : 'Tala in'
  const showStatus = listening || lastLine !== null || error !== null || showInfo

  return (
    <>
      <button
        type="button"
        onClick={() => (listening ? stop() : void start())}
        aria-pressed={listening}
        className={clsx(
          'inline-flex items-center justify-center gap-2 rounded-full border-2 px-4 py-2 text-base font-semibold transition focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-navy',
          listening ? 'border-coral bg-coral text-white' : 'border-navy bg-white text-navy hover:bg-sky/10',
          buttonClassName,
        )}
      >
        {listening ? <Square aria-hidden className="size-4 fill-current" /> : <Mic aria-hidden className="size-5" />}
        {listening ? 'Sluta lyssna' : idleLabel}
      </button>

      {showStatus && (
        <div className={clsx('flex flex-col gap-2', statusClassName)}>
          {listening && (
            <div role="status" className="flex items-start gap-3 rounded-2xl bg-coral/15 px-4 py-2.5 text-base">
              <span aria-hidden className="mt-1.5 size-3 flex-none animate-pulse rounded-full bg-coral" />
              <span>
                {oneSentence
                  ? 'Lyssnar på svenska. Säg en mening.'
                  : 'Lyssnar på svenska. Gör en kort paus mellan meningarna.'}
                {interim && <span className="block text-slate-500 italic">{interim} …</span>}
              </span>
            </div>
          )}
          {lastLine !== null && (
            <p className="flex flex-wrap items-baseline gap-x-2 text-base text-slate-700">
              <span>
                Lade till: <span className="rounded bg-sun/40 px-1">{lastLine}</span>
              </span>
              <button
                type="button"
                onClick={undo}
                className="inline-flex items-center gap-1 rounded font-medium text-navy underline underline-offset-4 hover:text-sky focus-visible:outline-2 focus-visible:outline-navy"
              >
                <Undo2 aria-hidden className="size-4" />
                Ångra senaste
              </button>
            </p>
          )}
          {error && (
            <p role="alert" className="text-base text-red-700">
              {error}
            </p>
          )}
          {showInfo && (
            <p className="rounded-2xl bg-slate-100 px-4 py-2.5 text-sm text-slate-700">
              {local
                ? 'Talet tolkas direkt på din enhet. Ordmoln sparar inget ljud.'
                : 'Talet tolkas av webbläsaren, som kan skicka ljudet till Google eller Apple. Ordmoln sparar inget ljud.'}{' '}
              <button
                type="button"
                onClick={closeInfo}
                className="rounded font-semibold text-navy underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-navy"
              >
                OK
              </button>
            </p>
          )}
        </div>
      )}
    </>
  )
}
