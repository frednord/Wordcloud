import { useEffect, useMemo, useRef, useState } from 'react'
import { Cloud, FileDown, FolderOpen, ImageDown, LoaderCircle, RotateCcw, Save, Sparkles } from 'lucide-react'
import { clsx } from 'clsx'
import { describeLineCount, parseInput } from './services/parser'
import { levelFor, shownValue } from './services/sliderValue'
import {
  CLOUD_SIZE,
  EXPORT_SCALE,
  buildCloudItems,
  drawLayoutCanvas,
  drawPlacements,
  layoutSize,
  itemsForLevel,
  renderCloud,
  visibleIndices,
  type CloudItem,
  type CloudLayout,
  fontsInPlacements,
  loadFonts,
  visibleInLayout,
} from './services/cloudGenerator'
import { loadFontFiles, normalizeFonts, type FontId } from './services/fonts'
import { FontPicker } from './components/FontPicker'
import {
  A4_LANDSCAPE_MM,
  PAGE_SCALE_DEFAULT,
  PAGE_SCALE_MAX,
  PAGE_SCALE_MIN,
  clampPageScale,
  exportPdf,
  exportPng,
  layoutPage,
} from './services/export'
import { appendLine, removeLastLine } from './services/speech'
import { VoiceInput } from './components/VoiceInput'
import {
  PROJECT_FILE_ACCEPT,
  createProject,
  downloadProject,
  loadLastProject,
  readProjectFile,
  saveLastProject,
} from './services/storage'

type Status = 'idle' | 'rendering' | 'ready' | 'error'

/** Wait this long after the slider stops before laying the cloud out again. */
const RELAYOUT_DELAY = 350
/** Wait this long after the last font click before making the cloud again. */
const FONT_DELAY = 700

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

/** Rensa allt and Avbryt share this exact box, so Avbryt appears right under the pointer. */
const resetSlot = 'h-14 w-36 px-4'

export default function App() {
  const saved = useMemo(() => loadLastProject(), [])
  const [title, setTitle] = useState(saved?.title ?? '')
  const [text, setText] = useState(saved?.text ?? '')
  const [status, setStatus] = useState<Status>('idle')
  const [progress, setProgress] = useState(0)
  const [exporting, setExporting] = useState<'pdf' | 'png' | null>(null)
  const [sizeFilter, setSizeFilter] = useState(levelFor(saved?.showWords ?? 100))
  const [lockLayout, setLockLayout] = useState(saved?.lockLayout ?? true)
  // What is typed in the value box, while it is not a whole number from 0 to 100.
  const [sizeFilterDraft, setSizeFilterDraft] = useState<string | null>(null)
  const [splitLines, setSplitLines] = useState(saved?.splitLines ?? true)
  const [fonts, setFonts] = useState<FontId[]>(() => normalizeFonts(saved?.fonts))
  // How large the cloud is on the A4 PDF page; 1 is the default size.
  const [pdfScale, setPdfScale] = useState(() => clampPageScale(saved?.pdfScale ?? PAGE_SCALE_DEFAULT))
  // What is typed in the PDF size box, while it is not a whole number in range.
  const [pdfScaleDraft, setPdfScaleDraft] = useState<string | null>(null)
  const fontsRef = useRef(fonts)
  const fontTimer = useRef<number | undefined>(undefined)
  // The entries the cloud on screen was made from.
  const sourceRef = useRef<ReturnType<typeof parseInput>>([])
  const [cloudItems, setCloudItems] = useState<CloudItem[]>([])
  const [fileError, setFileError] = useState(false)
  // True while "Rensa allt" waits for the user to confirm.
  const [confirmReset, setConfirmReset] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // A reopened older save keeps the standing oval it was drawn in. Only the
  // CSS follows this: the canvas's own size is set where it is drawn, since
  // changing it from React would wipe the drawing.
  const [canvasSize, setCanvasSize] = useState(CLOUD_SIZE)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const layoutRef = useRef<CloudLayout | null>(null)
  const busyRef = useRef(false)
  const relayoutTimer = useRef<number | undefined>(undefined)
  // The latest slider settings, read when a render finishes.
  const wantedRef = useRef({ level: sizeFilter, locked: lockLayout })

  const entries = useMemo(() => parseInput(text), [text])
  const shownCount = useMemo(() => visibleIndices(cloudItems, sizeFilter).size, [cloudItems, sizeFilter])

  // Autosave the latest project, a moment after typing stops.
  useEffect(() => {
    const id = window.setTimeout(
      () =>
        saveLastProject(
          createProject(title, text, new Date(), {
            showWords: shownValue(sizeFilter),
            lockLayout,
            splitLines,
            fonts,
            pdfScale,
          }),
        ),
      400,
    )
    return () => window.clearTimeout(id)
  }, [title, text, sizeFilter, lockLayout, splitLines, fonts, pdfScale])

  // The cloud's place on the A4 page, for the small page sketch and the size in cm.
  const pdfLayout = useMemo(
    () => layoutPage(canvasSize.width, canvasSize.height, A4_LANDSCAPE_MM, title.trim().length > 0, pdfScale),
    [canvasSize, title, pdfScale],
  )

  useEffect(
    () => () => {
      window.clearTimeout(relayoutTimer.current)
      window.clearTimeout(fontTimer.current)
    },
    [],
  )

  /** Hides words in the locked layout without moving anything. */
  function showLevel(level: number) {
    const canvas = canvasRef.current
    const layout = layoutRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !layout || !ctx) return
    drawPlacements(ctx, canvas.width, canvas.height, layout.placements, visibleInLayout(layout, level))
  }

  /**
   * Lays out the cloud for the current slider settings. Locked: every item is
   * laid out and the slider hides the smaller ones in place. Unlocked: only
   * the items that are shown are laid out, enlarged to fill the oval.
   */
  async function layOut(items: CloudItem[]) {
    const canvas = canvasRef.current
    if (!canvas || items.length === 0) return
    busyRef.current = true
    setCanvasSize(CLOUD_SIZE)
    setStatus('rendering')
    setProgress(0)
    try {
      let { level, locked } = wantedRef.current
      for (;;) {
        if (locked) {
          const placements = await renderCloud(canvas, items, { onProgress: setProgress })
          layoutRef.current = { items, placements, full: true, size: CLOUD_SIZE }
        } else {
          const kept = itemsForLevel(items, level)
          const placements = await renderCloud(canvas, kept, { onProgress: setProgress })
          layoutRef.current = { items: kept, placements, full: false, size: CLOUD_SIZE }
        }
        // The slider may have moved while the words were being placed.
        const wanted = wantedRef.current
        if (wanted.locked ? locked : !locked && wanted.level === level) break
        ;({ level, locked } = wanted)
        setProgress(0)
      }
      // Always show the redrawn version, so a saved and reopened cloud is pixel for pixel the same.
      showLevel(wantedRef.current.level)
      setStatus('ready')
    } catch (error) {
      console.error(error)
      setStatus('error')
    } finally {
      busyRef.current = false
    }
  }

  async function handleGenerate() {
    if (entries.length === 0 || busyRef.current) return
    window.clearTimeout(relayoutTimer.current)
    window.clearTimeout(fontTimer.current)
    sourceRef.current = entries
    const items = buildCloudItems(entries, CLOUD_SIZE, { splitLines, fonts: fontsRef.current })
    setCloudItems(items)
    await layOut(items)
  }

  async function handleSplitLines(split: boolean) {
    setSplitLines(split)
    if (status !== 'ready' || busyRef.current) return
    window.clearTimeout(relayoutTimer.current)
    const items = buildCloudItems(sourceRef.current, CLOUD_SIZE, { splitLines: split, fonts: fontsRef.current })
    setCloudItems(items)
    await layOut(items)
  }

  /** Makes the cloud again in the new fonts, a moment after the last click. */
  function handleFonts(next: FontId[]) {
    setFonts(next)
    fontsRef.current = next
    window.clearTimeout(fontTimer.current)
    if (status !== 'ready' && status !== 'rendering') return
    const remake = () => {
      // Wait for a running layout to finish, then use the latest choice.
      if (busyRef.current) {
        fontTimer.current = window.setTimeout(remake, FONT_DELAY)
        return
      }
      window.clearTimeout(relayoutTimer.current)
      const items = buildCloudItems(sourceRef.current, CLOUD_SIZE, { splitLines, fonts: fontsRef.current })
      setCloudItems(items)
      void layOut(items)
    }
    fontTimer.current = window.setTimeout(remake, FONT_DELAY)
  }

  /** Lays the cloud out again a moment after the slider stops, unless a layout is running. */
  function scheduleRelayout() {
    window.clearTimeout(relayoutTimer.current)
    if (busyRef.current || cloudItems.length === 0) return
    relayoutTimer.current = window.setTimeout(() => void layOut(cloudItems), RELAYOUT_DELAY)
  }

  function handleSizeFilter(level: number) {
    setSizeFilter(level)
    wantedRef.current = { ...wantedRef.current, level }
    if (status !== 'ready' && status !== 'rendering') return
    if (lockLayout && layoutRef.current?.full) {
      if (!busyRef.current) showLevel(level)
    } else {
      scheduleRelayout()
    }
  }

  function handleLockLayout(locked: boolean) {
    setLockLayout(locked)
    wantedRef.current = { ...wantedRef.current, locked }
    if (status !== 'ready') return
    const layout = layoutRef.current
    // Locking needs every word laid out; unlocking lets the shown ones fill the oval.
    if (locked ? !layout?.full : sizeFilter > 0) scheduleRelayout()
  }

  /** Empties the page and puts every setting back to its default. */
  function handleReset() {
    if (busyRef.current) return
    window.clearTimeout(relayoutTimer.current)
    window.clearTimeout(fontTimer.current)
    const defaultFonts = normalizeFonts(undefined)
    const level = levelFor(100)
    setTitle('')
    setText('')
    setSizeFilter(level)
    setSizeFilterDraft(null)
    setLockLayout(true)
    setSplitLines(true)
    setFonts(defaultFonts)
    fontsRef.current = defaultFonts
    setPdfScale(PAGE_SCALE_DEFAULT)
    setPdfScaleDraft(null)
    setFileError(false)
    wantedRef.current = { level, locked: true }
    sourceRef.current = []
    layoutRef.current = null
    setCloudItems([])
    setProgress(0)
    const canvas = canvasRef.current
    if (canvas) {
      // Setting the size also wipes the old drawing.
      canvas.width = CLOUD_SIZE.width
      canvas.height = CLOUD_SIZE.height
    }
    setCanvasSize(CLOUD_SIZE)
    setStatus('idle')
    setConfirmReset(false)
  }

  /** Saves the text, the settings and, when there is one, the finished cloud. */
  async function handleSaveFile() {
    const layout = layoutRef.current
    const cloud = status === 'ready' && layout ? { allItems: cloudItems, layout } : undefined
    await downloadProject(
      createProject(title, text, new Date(), {
        showWords: shownValue(sizeFilter),
        lockLayout,
        splitLines,
        fonts,
        pdfScale,
        cloud,
      }),
    )
  }

  /** Opens a saved file and draws its cloud exactly as it was saved. */
  async function handleOpenFile(file: File) {
    const project = await readProjectFile(file)
    setFileError(project === null)
    if (!project || busyRef.current) return
    window.clearTimeout(relayoutTimer.current)
    window.clearTimeout(fontTimer.current)
    const level = levelFor(project.showWords ?? 100)
    const savedFonts = normalizeFonts(project.fonts)
    setFonts(savedFonts)
    fontsRef.current = savedFonts
    const locked = project.lockLayout ?? true
    setTitle(project.title)
    setText(project.text)
    setSizeFilter(level)
    setLockLayout(locked)
    setSplitLines(project.splitLines ?? true)
    setPdfScale(clampPageScale(project.pdfScale ?? PAGE_SCALE_DEFAULT))
    setPdfScaleDraft(null)
    wantedRef.current = { level, locked }
    sourceRef.current = parseInput(project.text)

    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!project.cloud || !canvas || !ctx) {
      layoutRef.current = null
      setCloudItems([])
      setStatus('idle')
      return
    }
    const layout = project.cloud.layout
    // The words are drawn straight from the file, so their fonts must be ready first.
    await Promise.all([loadFonts(project.cloud.allItems), loadFontFiles(fontsInPlacements(layout.placements))])
    const size = layoutSize(layout)
    canvas.width = size.width
    canvas.height = size.height
    setCanvasSize(size)
    layoutRef.current = layout
    setCloudItems(project.cloud.allItems)
    drawPlacements(ctx, canvas.width, canvas.height, layout.placements, visibleInLayout(layout, level))
    setStatus('ready')
  }

  async function handleExport(kind: 'pdf' | 'png') {
    const layout = layoutRef.current
    if (!layout || status !== 'ready') return
    setExporting(kind)
    try {
      // Drawn again larger, so the page gets sharp text at 300 DPI, also when the cloud is enlarged.
      const scale = kind === 'pdf' ? EXPORT_SCALE * Math.max(1, pdfScale) : EXPORT_SCALE
      const canvas = drawLayoutCanvas(layout, visibleInLayout(layout, sizeFilter), scale)
      await (kind === 'pdf' ? exportPdf(canvas, title, pdfScale) : exportPng(canvas, title))
    } finally {
      setExporting(null)
    }
  }

  const rendering = status === 'rendering'
  const pdfPercent = Math.round(pdfScale * 100)
  const cm = (mm: number) => (mm / 10).toLocaleString('sv-SE', { maximumFractionDigits: 1 })
  const pdfSizeText = `ca ${cm(pdfLayout.cloud.width)} × ${cm(pdfLayout.cloud.height)} cm`
  const pct = (part: number, whole: number) => `${(part / whole) * 100}%`
  const canExport = status === 'ready' && exporting === null

  return (
    <div className="min-h-screen font-sans text-slate-800">
      <header className="mx-auto flex max-w-6xl items-center gap-3 px-6 pt-8 pb-4">
        <Cloud aria-hidden className="size-9 text-sky" strokeWidth={2.5} />
        <h1 className="text-3xl font-semibold text-navy">Ordmoln</h1>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-6 pb-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-y-5">
        <section aria-labelledby="input-heading" className="flex flex-col gap-5 lg:row-span-3">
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
              className="rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 text-lg outline-none focus:border-sky"
            />
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2">
            <div className="col-span-2 row-start-1 flex flex-wrap items-baseline gap-x-4 gap-y-1 self-center sm:col-span-1">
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
              className="col-span-2 row-start-2 min-h-48 max-sm:h-52 sm:min-h-64 resize-y rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 text-lg leading-relaxed outline-none focus:border-sky"
            />
            <VoiceInput
              onAddLine={(line) => setText((current) => appendLine(current, line))}
              onRemoveLine={(line) => setText((current) => removeLastLine(current, line))}
              buttonClassName="col-span-2 row-start-3 w-full py-3 text-lg sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:w-auto sm:py-2 sm:text-base"
              statusClassName="col-span-2 row-start-4 sm:row-start-3"
            />
            <p id="words-help" className="col-span-2 row-start-5 text-base text-slate-600 sm:row-start-4">
              En sak per rad. Det som står flera gånger blir större.
              {entries.length > 0 && ` ${describeLineCount(entries)}.`}
            </p>
          </div>

          <FontPicker selected={fonts} onChange={handleFonts} />
        </section>

        {/* Comes right after the text on a phone, and right under the preview on a computer. */}
        <div className="flex flex-wrap items-start gap-3 lg:col-start-2 lg:row-start-2 lg:grid lg:grid-cols-[1fr_auto_1fr]">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={entries.length === 0 || rendering}
            className={clsx(buttonBase, 'h-14 bg-navy px-7 text-lg text-white hover:bg-[#10407f] lg:col-start-2')}
          >
            {rendering ? (
              <LoaderCircle aria-hidden className="size-5 animate-spin" />
            ) : (
              <Sparkles aria-hidden className="size-5" />
            )}
            Skapa ordmoln
          </button>
          {/* Avbryt takes Rensa allt's exact place, so a double click cancels; Ja, rensa needs the pointer moved. */}
          <div
            role={confirmReset ? 'group' : undefined}
            aria-label={confirmReset ? 'Rensa allt?' : undefined}
            className="flex flex-wrap items-center gap-x-2 lg:col-start-3"
          >
            {confirmReset ? (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  autoFocus
                  className={clsx(buttonBase, resetSlot, 'text-navy hover:bg-sky/10')}
                >
                  Avbryt
                </button>
                <span className="flex min-h-14 flex-wrap items-center gap-2">
                  <span className="text-base font-medium whitespace-nowrap">Rensa allt?</span>
                  <button
                    type="button"
                    onClick={handleReset}
                    className={clsx(buttonBase, 'bg-coral px-4 whitespace-nowrap text-slate-900 hover:brightness-95')}
                  >
                    Ja, rensa
                  </button>
                </span>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                disabled={rendering}
                className={clsx(buttonBase, resetSlot, 'text-navy hover:bg-sky/10')}
              >
                <RotateCcw aria-hidden className="size-5" />
                Rensa allt
              </button>
            )}
          </div>
        </div>

        <section aria-labelledby="preview-heading" className="flex flex-col items-center lg:col-start-2 lg:row-start-1">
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
              style={{ aspectRatio: `${canvasSize.width} / ${canvasSize.height}` }}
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
        </section>

        <div className="flex flex-col items-center gap-5 lg:col-start-2 lg:row-start-3">
          <div className="flex w-full max-w-md flex-col gap-2">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="size-filter" className="text-lg font-medium">
                Visa ord
              </label>
              <label className="flex items-center gap-2 text-base text-slate-600">
                Värde
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  step={1}
                  value={sizeFilterDraft ?? String(shownValue(sizeFilter))}
                  onChange={(e) => {
                    const raw = e.target.value
                    setSizeFilterDraft(raw)
                    const value = Number(raw)
                    if (raw !== '' && Number.isInteger(value) && value >= 0 && value <= 100) {
                      handleSizeFilter(levelFor(value))
                    }
                  }}
                  onBlur={() => setSizeFilterDraft(null)}
                  aria-label="Visa ord, värde från 0 (bara de största) till 100 (alla)"
                  className="w-20 rounded-xl border-2 border-slate-200 bg-white px-2 py-1 text-center text-lg font-medium text-slate-800 tabular-nums outline-none focus:border-sky"
                />
              </label>
            </div>
            <input
              id="size-filter"
              type="range"
              min={0}
              max={100}
              step={1}
              value={shownValue(sizeFilter)}
              onChange={(e) => {
                setSizeFilterDraft(null)
                handleSizeFilter(levelFor(Number(e.target.value)))
              }}
              aria-describedby="size-filter-ends"
              aria-valuetext={
                cloudItems.length > 0 ? `Visar ${shownCount} av ${cloudItems.length} ord` : 'Visar alla ord'
              }
              className="h-2 w-full cursor-pointer accent-navy"
            />
            <div id="size-filter-ends" className="flex justify-between text-base text-slate-600">
              <span>Bara de största</span>
              <span>Alla</span>
            </div>
            <label className="flex items-center gap-2 text-base">
              <input
                type="checkbox"
                checked={lockLayout}
                onChange={(e) => handleLockLayout(e.target.checked)}
                className="size-5 accent-navy"
              />
              Lås placering
              <span className="text-slate-600">(orden ligger kvar när du drar)</span>
            </label>
            <label className="flex items-center gap-2 text-base">
              <input
                type="checkbox"
                checked={splitLines}
                onChange={(e) => void handleSplitLines(e.target.checked)}
                disabled={status === 'rendering'}
                className="size-5 accent-navy disabled:opacity-50"
              />
              Dela långa meningar på två rader
            </label>
          </div>

          <div className="flex w-full max-w-md items-center gap-4">
            <div
              aria-hidden
              className="relative w-24 shrink-0 rounded-sm bg-white shadow ring-1 ring-slate-300"
              style={{ aspectRatio: `${A4_LANDSCAPE_MM.width} / ${A4_LANDSCAPE_MM.height}` }}
            >
              {pdfLayout.title && (
                <div
                  className="absolute rounded-full bg-navy/60"
                  style={{
                    left: pct(A4_LANDSCAPE_MM.width * 0.35, A4_LANDSCAPE_MM.width),
                    width: pct(A4_LANDSCAPE_MM.width * 0.3, A4_LANDSCAPE_MM.width),
                    top: pct(pdfLayout.title.y + pdfLayout.title.height * 0.3, A4_LANDSCAPE_MM.height),
                    height: pct(pdfLayout.title.height * 0.4, A4_LANDSCAPE_MM.height),
                  }}
                />
              )}
              <div
                className="absolute rounded-[50%] bg-sky/40 ring-1 ring-sky"
                style={{
                  left: pct(pdfLayout.cloud.x, A4_LANDSCAPE_MM.width),
                  top: pct(pdfLayout.cloud.y, A4_LANDSCAPE_MM.height),
                  width: pct(pdfLayout.cloud.width, A4_LANDSCAPE_MM.width),
                  height: pct(pdfLayout.cloud.height, A4_LANDSCAPE_MM.height),
                }}
              />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="pdf-scale" className="text-lg font-medium">
                  Storlek i PDF
                </label>
                <label className="flex items-center gap-1 text-base text-slate-600">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={Math.round(PAGE_SCALE_MIN * 100)}
                    max={Math.round(PAGE_SCALE_MAX * 100)}
                    step={1}
                    value={pdfScaleDraft ?? String(pdfPercent)}
                    onChange={(e) => {
                      const raw = e.target.value
                      setPdfScaleDraft(raw)
                      const value = Number(raw)
                      if (raw !== '' && Number.isInteger(value) && value / 100 === clampPageScale(value / 100)) {
                        setPdfScale(value / 100)
                      }
                    }}
                    onBlur={() => setPdfScaleDraft(null)}
                    aria-label={`Storlek i PDF i procent, från ${Math.round(PAGE_SCALE_MIN * 100)} till ${Math.round(PAGE_SCALE_MAX * 100)}`}
                    className="w-16 rounded-xl border-2 border-slate-200 bg-white px-1 py-1 text-center text-lg font-medium text-slate-800 tabular-nums outline-none focus:border-sky"
                  />
                  %
                </label>
              </div>
              <input
                id="pdf-scale"
                type="range"
                min={Math.round(PAGE_SCALE_MIN * 100)}
                max={Math.round(PAGE_SCALE_MAX * 100)}
                step={1}
                value={pdfPercent}
                onChange={(e) => {
                  setPdfScaleDraft(null)
                  setPdfScale(Number(e.target.value) / 100)
                }}
                aria-describedby="pdf-scale-size"
                aria-valuetext={`${pdfPercent} %, ${pdfSizeText}`}
                className="h-2 w-full cursor-pointer accent-navy"
              />
              <p id="pdf-scale-size" className="flex flex-wrap justify-between gap-x-3 text-base text-slate-600">
                <span>Ordmolnet blir {pdfSizeText} på A4-sidan</span>
                {pdfPercent !== Math.round(PAGE_SCALE_DEFAULT * 100) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPdfScaleDraft(null)
                      setPdfScale(PAGE_SCALE_DEFAULT)
                    }}
                    className="rounded font-medium text-navy underline underline-offset-4 hover:text-sky focus-visible:outline-2 focus-visible:outline-navy"
                  >
                    Standard
                  </button>
                )}
              </p>
            </div>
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

          <div className="flex flex-col items-center gap-2">
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => void handleSaveFile()}
                disabled={text.trim() === '' || status === 'rendering'}
                className={clsx(buttonBase, 'px-4 text-navy hover:bg-sky/10')}
              >
                <Save aria-hidden className="size-5" />
                Spara som fil
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={status === 'rendering'}
                className={clsx(buttonBase, 'px-4 text-navy hover:bg-sky/10')}
              >
                <FolderOpen aria-hidden className="size-5" />
                Öppna fil
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept={PROJECT_FILE_ACCEPT}
                className="hidden"
                aria-label="Välj en sparad ordmolnsfil"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) void handleOpenFile(file)
                }}
              />
            </div>
            {fileError && (
              <p role="alert" className="text-base text-red-700">
                Filen kunde inte öppnas. Välj en fil som sparats här.
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
