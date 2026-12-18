import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { clsx } from 'clsx'
import { insertLineAt, removeLineAt } from '../services/lines'

/** How long "Ångra" stays after a line is removed. */
export const UNDO_TIME = 10_000

interface Props {
  id: string
  value: string
  onChange(value: string): void
  placeholder?: string
  rows?: number
  describedBy?: string
  /** Classes that place the whole input in the surrounding grid. */
  className?: string
  /** Extra classes for the textarea itself (heights). */
  textareaClassName?: string
}

interface Removed {
  line: string
  index: number
}

/** Text, padding and line height shared by the textarea and the layer of crosses on top of it. */
const textBox = 'pl-4 pr-14 py-3 text-lg leading-relaxed'

/**
 * The "Ord och meningar" box, with a small cross at the end of every line
 * that removes just that line, and an "Ångra" note right after.
 *
 * The crosses sit in a layer over the textarea that holds the same text,
 * invisible, wrapped the same way, so each cross lines up with its line even
 * when a long sentence wraps. Only the crosses take clicks; typing goes to
 * the textarea as usual.
 */
export function WordsInput({
  id,
  value,
  onChange,
  placeholder,
  rows,
  describedBy,
  className,
  textareaClassName,
}: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const layerRef = useRef<HTMLDivElement>(null)
  // The width the textarea's text gets, which shrinks when a scrollbar shows.
  const [innerWidth, setInnerWidth] = useState<number | null>(null)
  const [removed, setRemoved] = useState<Removed | null>(null)

  const lines = value.split('\n')

  // Keep the crosses on their lines while the textarea scrolls or changes size.
  const syncScroll = () => {
    const textarea = textareaRef.current
    const layer = layerRef.current
    if (textarea && layer) layer.style.transform = `translateY(${-textarea.scrollTop}px)`
  }

  useLayoutEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    const measure = () => {
      setInnerWidth(textarea.clientWidth)
      syncScroll()
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(textarea)
    return () => observer.disconnect()
  }, [])

  // Typing or removing a line can scroll the textarea. A scrollbar coming or
  // going changes the content box, which the observer above catches.
  useLayoutEffect(syncScroll)

  useEffect(() => {
    if (!removed) return
    const timer = window.setTimeout(() => setRemoved(null), UNDO_TIME)
    return () => window.clearTimeout(timer)
  }, [removed])

  const removeLine = (index: number) => {
    setRemoved({ line: lines[index], index })
    onChange(removeLineAt(value, index))
  }

  const undo = () => {
    if (!removed) return
    onChange(insertLineAt(value, removed.index, removed.line))
    setRemoved(null)
    textareaRef.current?.focus()
  }

  return (
    <div className={clsx('flex flex-col gap-2', className)}>
      <div className="relative">
        <textarea
          ref={textareaRef}
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={syncScroll}
          rows={rows}
          aria-describedby={describedBy}
          placeholder={placeholder}
          className={clsx(
            'block w-full resize-y rounded-2xl border-2 border-slate-200 bg-white outline-none focus:border-sky',
            textBox,
            textareaClassName,
          )}
        />
        {/* Clipped to the textarea's inside, so scrolled-away crosses are hidden. */}
        <div className="pointer-events-none absolute inset-0.5 overflow-hidden rounded-[0.875rem]">
          <div
            ref={layerRef}
            data-testid="line-crosses"
            className={clsx(textBox, 'whitespace-pre-wrap text-transparent [overflow-wrap:break-word]')}
            style={innerWidth ? { width: innerWidth } : undefined}
          >
            {lines.map((line, index) => (
              <div
                key={index}
                className="relative -mr-13 -ml-3 rounded-lg pr-13 pl-3 has-[button:focus-visible]:bg-coral/15 has-[button:hover]:bg-coral/15"
              >
                {line === '' ? '\u00a0' : line}
                {line.trim() !== '' && (
                  <button
                    type="button"
                    onClick={() => removeLine(index)}
                    aria-label={`Ta bort raden ”${line.trim()}”`}
                    className="group pointer-events-auto absolute top-0 right-1 grid h-[1.625em] w-10 place-items-center rounded-full text-slate-400 outline-none hover:text-white focus-visible:text-white"
                  >
                    <span className="grid size-7 place-items-center rounded-full transition group-hover:bg-coral group-focus-visible:bg-coral group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-navy">
                      <X aria-hidden className="size-4.5" strokeWidth={2.5} />
                    </span>
                    <span className="pointer-events-none absolute right-full mr-1 hidden rounded-md bg-slate-800 px-2 py-0.5 text-sm whitespace-nowrap text-white group-hover:block group-focus-visible:block">
                      Ta bort raden
                    </span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div aria-live="polite" className="empty:hidden">
        {removed && (
          <p className="flex flex-wrap items-center gap-x-3 rounded-2xl border-2 border-slate-200 bg-slate-100 px-4 py-2 text-base">
            <span className="min-w-0 [overflow-wrap:anywhere]">Raden ”{removed.line.trim()}” togs bort.</span>
            <button
              type="button"
              onClick={undo}
              className="rounded font-semibold text-navy underline underline-offset-4 hover:text-sky focus-visible:outline-2 focus-visible:outline-navy"
            >
              Ångra
            </button>
          </p>
        )}
      </div>
    </div>
  )
}
