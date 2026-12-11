import { Check } from 'lucide-react'
import { clsx } from 'clsx'
import { DEFAULT_FONTS, FONTS, cssFamily, type FontId } from '../services/fonts'

interface FontPickerProps {
  selected: readonly FontId[]
  onChange: (fonts: FontId[]) => void
  disabled?: boolean
}

/**
 * A small box of fonts, each shown in its own typeface. Clicking a font adds
 * or removes it; at least one stays chosen.
 */
export function FontPicker({ selected, onChange, disabled = false }: FontPickerProps) {
  const isDefault = selected.length === DEFAULT_FONTS.length && DEFAULT_FONTS.every((id) => selected.includes(id))

  function toggle(id: FontId) {
    if (selected.includes(id)) {
      if (selected.length > 1) onChange(selected.filter((f) => f !== id))
    } else {
      onChange(FONTS.map((f) => f.id).filter((f) => f === id || selected.includes(f)))
    }
  }

  return (
    <fieldset className="rounded-2xl border-2 border-slate-200 bg-white px-4 pt-2 pb-4" disabled={disabled}>
      <legend className="px-1 text-lg font-medium">Typsnitt</legend>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p id="fonts-help" className="text-base text-slate-600">
          Välj ett eller flera. {selected.length} {selected.length === 1 ? 'valt' : 'valda'}.
        </p>
        {!isDefault && (
          <button
            type="button"
            onClick={() => onChange([...DEFAULT_FONTS])}
            className="rounded text-base font-medium text-navy underline underline-offset-4 hover:text-sky focus-visible:outline-2 focus-visible:outline-navy"
          >
            Återställ
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {FONTS.map((font) => {
          const checked = selected.includes(font.id)
          const last = checked && selected.length === 1
          return (
            <button
              key={font.id}
              type="button"
              role="checkbox"
              aria-checked={checked}
              aria-describedby="fonts-help"
              aria-label={`${font.family}, ${font.description.toLowerCase()}`}
              title={last ? 'Minst ett typsnitt måste vara valt' : undefined}
              onClick={() => toggle(font.id)}
              className={clsx(
                'relative flex min-h-14 min-w-0 items-center justify-center rounded-xl border-2 px-7 py-2 transition focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-navy disabled:cursor-not-allowed disabled:opacity-60',
                checked ? 'border-navy bg-[#eef3fc]' : 'border-slate-200 bg-white hover:border-sky',
              )}
            >
              <span
                aria-hidden
                className={clsx(
                  'absolute top-1.5 right-1.5 flex size-4.5 items-center justify-center rounded-md border-2',
                  checked ? 'border-navy bg-navy text-white' : 'border-slate-300',
                )}
              >
                {checked && <Check className="size-3.5" strokeWidth={3} />}
              </span>
              <span
                aria-hidden
                className="text-center leading-tight text-slate-900"
                // Narrow fonts get a little larger and wide ones smaller, so the names look alike in size.
                style={{
                  fontFamily: cssFamily(font.id),
                  fontWeight: font.weight,
                  fontSize: `${Math.min(1.35, 1.125 / font.width)}rem`,
                }}
              >
                {font.family}
              </span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
