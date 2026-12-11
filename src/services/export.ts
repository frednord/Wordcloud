import { FONT_FAMILY, PALETTE } from './cloudGenerator'

/** A4 landscape at 300 DPI, in pixels. */
export const A4_LANDSCAPE_300DPI = { width: 3508, height: 2480 } as const
/** A4 landscape in millimetres, as jsPDF measures it. */
export const A4_LANDSCAPE_MM = { width: 297, height: 210 } as const

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** Largest rectangle with the source's aspect ratio that fits, centred, in the box. */
export function fitRect(srcWidth: number, srcHeight: number, box: Rect): Rect {
  const scale = Math.min(box.width / srcWidth, box.height / srcHeight)
  const width = srcWidth * scale
  const height = srcHeight * scale
  return {
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
    width,
    height,
  }
}

/** Turns a title into a safe file name, keeping å, ä and ö. */
export function fileNameFor(title: string, extension: 'pdf' | 'png' | 'json'): string {
  const base = title
    .normalize('NFC')
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
  return `${base || 'ordmoln'}.${extension}`
}

export interface PageLayout {
  title?: Rect
  cloud: Rect
}

/**
 * Where the title and the cloud go on a page. The cloud fills about 85 % of
 * the page height, as in the reference PDFs; a title takes space above it.
 */
export function layoutPage(
  cloudWidth: number,
  cloudHeight: number,
  page: { width: number; height: number },
  hasTitle: boolean,
): PageLayout {
  const margin = page.height * 0.075
  const titleHeight = hasTitle ? page.height * 0.07 : 0
  const gap = hasTitle ? page.height * 0.015 : 0
  const box: Rect = {
    x: margin,
    y: margin + titleHeight + gap,
    width: page.width - margin * 2,
    height: page.height - margin * 2 - titleHeight - gap,
  }
  const cloud = fitRect(cloudWidth, cloudHeight, box)
  return hasTitle
    ? { title: { x: margin, y: margin, width: page.width - margin * 2, height: titleHeight }, cloud }
    : { cloud }
}

/** Draws the title (if any) and the cloud onto a new white canvas of the given size. */
export function composePage(
  cloud: HTMLCanvasElement,
  title: string,
  page: { width: number; height: number },
): HTMLCanvasElement {
  const out = document.createElement('canvas')
  out.width = page.width
  out.height = page.height
  const ctx = out.getContext('2d')
  if (!ctx) throw new Error('Canvas stöds inte i den här webbläsaren.')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, page.width, page.height)

  const trimmed = title.trim()
  const layout = layoutPage(cloud.width, cloud.height, page, trimmed.length > 0)
  if (layout.title) {
    const { x, y, width, height } = layout.title
    let fontSize = height * 0.8
    ctx.font = `600 ${fontSize}px ${FONT_FAMILY}`
    const measured = ctx.measureText(trimmed).width
    if (measured > width) {
      fontSize *= width / measured
      ctx.font = `600 ${fontSize}px ${FONT_FAMILY}`
    }
    ctx.fillStyle = PALETTE.navy
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(trimmed, x + width / 2, y + height / 2)
  }
  const { x, y, width, height } = layout.cloud
  ctx.drawImage(cloud, x, y, width, height)
  return out
}

/** The size of a PNG export: the cloud with a small white margin, plus the title. */
export function pngSize(
  cloud: { width: number; height: number },
  hasTitle: boolean,
): { width: number; height: number } {
  // Inverts layoutPage so the cloud keeps its full resolution.
  const extra = hasTitle ? 0.07 + 0.015 : 0
  const height = Math.round(cloud.height / (1 - 0.15 - extra))
  const width = Math.round(cloud.width + height * 0.15)
  return { width, height }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Kunde inte skapa bilden.'))), type, quality)
  })
}

export async function exportPng(cloud: HTMLCanvasElement, title: string): Promise<void> {
  const { saveAs } = await import('file-saver')
  const page = composePage(cloud, title, pngSize(cloud, title.trim().length > 0))
  saveAs(await canvasToBlob(page, 'image/png'), fileNameFor(title, 'png'))
}

/** Exports an A4 landscape PDF with the page rendered at 300 DPI. */
export async function exportPdf(cloud: HTMLCanvasElement, title: string): Promise<void> {
  const { jsPDF } = await import('jspdf')
  const page = composePage(cloud, title, A4_LANDSCAPE_300DPI)
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true })
  pdf.setProperties({ title: title.trim() || 'Ordmoln', creator: 'Ordmoln' })
  pdf.addImage(
    page.toDataURL('image/jpeg', 0.95),
    'JPEG',
    0,
    0,
    A4_LANDSCAPE_MM.width,
    A4_LANDSCAPE_MM.height,
    undefined,
    'FAST',
  )
  pdf.save(fileNameFor(title, 'pdf'))
}
