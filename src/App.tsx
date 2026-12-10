import { useEffect, useMemo, useRef, useState } from 'react'
import { Cloud, FileDown, ImageDown, LoaderCircle, Sparkles } from 'lucide-react'
import { clsx } from 'clsx'
import { parseInput } from './services/parser'
import { CLOUD_SIZE, buildCloudItems, renderCloud } from './services/cloudGenerator'
import { exportPdf, exportPng } from './services/export'
import { createProject, loadLastProject, saveLastProject } from './services/storage'

type Status = 'idle' | 'rendering' | 'ready' | 'error'

const EXAMPLE = [
  'Du är en snäll vän',
  'Bra på att pyssla',
  'Hjälpsam',
  'Rolig',
  'Glad',
  'Bra på att simma',
  'Du är en snäll vän',
  'Omtänksam',
  'Lugn',
  'Bra på att pyssla',
  'Du är en snäll vän',
].join('\n')

const buttonBase =
  'inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-base font-semibold transition focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-navy disabled:cursor-not-allowed disabled:opacity-50'

export default function App() {
  const saved = useMemo(() => loadLastProject(), [])
  const [title, setTitle] = useState(saved?.title ?? '')
  const [text, setText] = useState(saved?.text ?? '')
  const [status, setStatus] = useState<Status>('idle')
  const [progress, setProgress] = useState(0)
  const [exporting, setExporting] = useState<'pdf' | 'png' | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const entries = useMemo(() => parseInput(text), [text])

  // Autosave the latest project, a moment after typing stops.
  useEffect(() => {
    const id = window.setTimeout(() => saveLastProject(createProject(title, text)), 400)
    return () => window.clearTimeout(id)
  }, [title, text])

  async function handleGenerate() {
    const canvas = canvasRef.current
    if (!canvas || entries.length === 0) return
    setStatus('rendering')
    setProgress(0)
    try {
      await renderCloud(canvas, buildCloudItems(entries), { onProgress: setProgress })
      setStatus('ready')
    } catch (error) {
      console.error(error)
      setStatus('error')
    }
  }

  async function handleExport(kind: 'pdf' | 'png') {
    const canvas = canvasRef.current
    if (!canvas || status !== 'ready') return
    setExporting(kind)
    try {
      await (kind === 'pdf' ? exportPdf(canvas, title) : exportPng(canvas, title))
    } finally {
      setExporting(null)
    }
  }

  const rendering = status === 'rendering'
  const canExport = status === 'ready' && exporting === null

  return (
    <div className="min-h-screen font-sans text-slate-800">
      <header className="mx-auto flex max-w-6xl items-center gap-3 px-6 pt-8 pb-4">
        <Cloud aria-hidden className="size-9 text-sky" strokeWidth={2.5} />
        <h1 className="text-3xl font-semibold text-navy">Ordmoln</h1>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-6 pb-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section aria-labelledby="input-heading" className="flex flex-col gap-5">
          <h2 id="input-heading" className="sr-only">
            Dina ord
          </h2>

          <div className="flex flex-col gap-2">
            <label htmlFor="title" className="text-lg font-medium">
              Titel <span className="font-normal text-slate-600">(valfri)</span>
            </label>
            <input
              id="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Till exempel Maja i klass 3B"
              className="rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 text-lg outline-none focus:border-sky"
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-4">
              <label htmlFor="words" className="text-lg font-medium">
                Ord och meningar
              </label>
              {text.trim() === '' && (
                <button
                  type="button"
                  onClick={() => setText(EXAMPLE)}
                  className="rounded text-base font-medium text-navy underline underline-offset-4 hover:text-sky focus-visible:outline-2 focus-visible:outline-navy"
                >
                  Visa ett exempel
                </button>
              )}
            </div>
            <textarea
              id="words"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={12}
              aria-describedby="words-help"
              placeholder={'Du är en snäll vän\nBra på att pyssla\nHjälpsam'}
              className="min-h-64 resize-y rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 text-lg leading-relaxed outline-none focus:border-sky"
            />
            <p id="words-help" className="text-base text-slate-600">
              En sak per rad. Det som står flera gånger blir större.
              {entries.length > 0 && ` ${entries.length} olika ${entries.length === 1 ? 'rad' : 'rader'}.`}
            </p>
          </div>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={entries.length === 0 || rendering}
            className={clsx(buttonBase, 'self-start bg-navy px-7 py-3.5 text-lg text-white hover:bg-[#10407f]')}
          >
            {rendering ? (
              <LoaderCircle aria-hidden className="size-5 animate-spin" />
            ) : (
              <Sparkles aria-hidden className="size-5" />
            )}
            {status === 'ready' ? 'Skapa nytt ordmoln' : 'Skapa ordmoln'}
          </button>
        </section>

        <section aria-labelledby="preview-heading" className="flex flex-col items-center gap-5">
          <h2 id="preview-heading" className="sr-only">
            Förhandsvisning
          </h2>
          <div className="relative flex w-full items-center justify-center rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
            <canvas
              ref={canvasRef}
              width={CLOUD_SIZE.width}
              height={CLOUD_SIZE.height}
              role="img"
              aria-label={
                status === 'ready' ? `Ordmoln med ${entries.map((e) => e.text).join(', ')}` : 'Inget ordmoln ännu'
              }
              className={clsx('h-auto max-h-[70vh] w-auto max-w-full', status === 'idle' && 'invisible')}
              style={{ aspectRatio: `${CLOUD_SIZE.width} / ${CLOUD_SIZE.height}` }}
            />
            {status === 'idle' && (
              <p className="absolute inset-0 flex items-center justify-center px-10 text-center text-lg text-slate-600">
                Ditt ordmoln visas här.
              </p>
            )}
            {rendering && (
              <p
                role="status"
                className="absolute bottom-4 rounded-full bg-white/90 px-4 py-1 text-base text-slate-700 shadow"
              >
                Skapar ordmoln … {Math.round(progress * 100)} %
              </p>
            )}
            {status === 'error' && (
              <p
                role="alert"
                className="absolute inset-0 flex items-center justify-center px-10 text-center text-lg text-red-700"
              >
                Något gick fel. Försök igen.
              </p>
            )}
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => handleExport('pdf')}
              disabled={!canExport}
              className={clsx(buttonBase, 'bg-sun text-slate-900 hover:bg-[#f2d00f]')}
            >
              {exporting === 'pdf' ? (
                <LoaderCircle aria-hidden className="size-5 animate-spin" />
              ) : (
                <FileDown aria-hidden className="size-5" />
              )}
              Exportera PDF
            </button>
            <button
              type="button"
              onClick={() => handleExport('png')}
              disabled={!canExport}
              className={clsx(buttonBase, 'border-2 border-navy bg-white text-navy hover:bg-sky/10')}
            >
              {exporting === 'png' ? (
                <LoaderCircle aria-hidden className="size-5 animate-spin" />
              ) : (
                <ImageDown aria-hidden className="size-5" />
              )}
              Exportera PNG
            </button>
          </div>
        </section>
      </main>
    </div>
  )
}
