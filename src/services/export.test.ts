import { describe, expect, it } from 'vitest'
import {
  A4_LANDSCAPE_300DPI,
  A4_LANDSCAPE_MM,
  PAGE_SCALE_MAX,
  PAGE_SCALE_MIN,
  clampPageScale,
  cloudSizeOnA4,
  fileNameFor,
  fitRect,
  layoutPage,
  pngSize,
} from './export'
import { CLOUD_SIZE } from './cloudGenerator'

describe('A4 landscape page', () => {
  it('is 300 DPI', () => {
    expect(A4_LANDSCAPE_300DPI.width / (297 / 25.4)).toBeCloseTo(300, 0)
    expect(A4_LANDSCAPE_300DPI.height / (210 / 25.4)).toBeCloseTo(300, 0)
  })
})

describe('fitRect', () => {
  it('keeps the aspect ratio and centres the result', () => {
    expect(fitRect(100, 200, { x: 0, y: 0, width: 400, height: 200 })).toEqual({
      x: 150,
      y: 0,
      width: 100,
      height: 200,
    })
    expect(fitRect(200, 100, { x: 10, y: 10, width: 100, height: 100 })).toEqual({
      x: 10,
      y: 35,
      width: 100,
      height: 50,
    })
  })
})

describe('layoutPage', () => {
  it('makes the oval about 85 % of the page height without a title, as in the references', () => {
    const { cloud, title } = layoutPage(CLOUD_SIZE.width, CLOUD_SIZE.height, A4_LANDSCAPE_300DPI, false)
    expect(title).toBeUndefined()
    expect(cloud.height / A4_LANDSCAPE_300DPI.height).toBeCloseTo(0.85, 2)
    expect(cloud.x + cloud.width / 2).toBeCloseTo(A4_LANDSCAPE_300DPI.width / 2)
    // Close to full resolution, so the 300 DPI PDF stays sharp.
    expect(cloud.height / CLOUD_SIZE.height).toBeGreaterThan(0.99)
  })

  it('puts a title above the cloud without overlap', () => {
    const { cloud, title } = layoutPage(CLOUD_SIZE.width, CLOUD_SIZE.height, A4_LANDSCAPE_300DPI, true)
    expect(title).toBeDefined()
    expect(title!.y + title!.height).toBeLessThanOrEqual(cloud.y)
    expect(cloud.y + cloud.height).toBeLessThanOrEqual(A4_LANDSCAPE_300DPI.height)
  })
})

describe('cloud size on the PDF page', () => {
  const page = A4_LANDSCAPE_MM

  it("is today's size at 100 %", () => {
    for (const hasTitle of [false, true]) {
      const before = layoutPage(CLOUD_SIZE.width, CLOUD_SIZE.height, page, hasTitle)
      const at100 = layoutPage(CLOUD_SIZE.width, CLOUD_SIZE.height, page, hasTitle, 1)
      expect(at100).toEqual(before)
    }
  })

  it('shrinks the cloud around the middle of the page', () => {
    const { cloud } = layoutPage(CLOUD_SIZE.width, CLOUD_SIZE.height, page, false, 0.5)
    const full = layoutPage(CLOUD_SIZE.width, CLOUD_SIZE.height, page, false, 1).cloud
    expect(cloud.width).toBeCloseTo(full.width / 2)
    expect(cloud.x + cloud.width / 2).toBeCloseTo(page.width / 2)
    expect(cloud.y + cloud.height / 2).toBeCloseTo(page.height / 2)
  })

  it('keeps the title just above a smaller cloud', () => {
    const { cloud, title } = layoutPage(CLOUD_SIZE.width, CLOUD_SIZE.height, page, true, 0.5)
    expect(cloud.y - (title!.y + title!.height)).toBeCloseTo(page.height * 0.015)
  })

  it('never lets a larger cloud leave the page or cover the title', () => {
    for (const hasTitle of [false, true]) {
      const { cloud, title } = layoutPage(CLOUD_SIZE.width, CLOUD_SIZE.height, page, hasTitle, PAGE_SCALE_MAX)
      expect(cloud.x).toBeGreaterThan(0)
      expect(cloud.y).toBeGreaterThan(0)
      expect(cloud.x + cloud.width).toBeLessThan(page.width)
      expect(cloud.y + cloud.height).toBeLessThan(page.height)
      if (title) expect(title.y + title.height).toBeLessThanOrEqual(cloud.y)
    }
  })

  it('gives the size in centimetres', () => {
    const size = cloudSizeOnA4(CLOUD_SIZE, false, 1)
    expect(size.height).toBeCloseTo(17.85, 1)
    expect(size.width / size.height).toBeCloseTo(CLOUD_SIZE.width / CLOUD_SIZE.height, 2)
  })

  it('clamps sizes out of range', () => {
    expect(clampPageScale(0.1)).toBe(PAGE_SCALE_MIN)
    expect(clampPageScale(5)).toBe(PAGE_SCALE_MAX)
    expect(clampPageScale(Number.NaN)).toBe(1)
  })
})

describe('pngSize', () => {
  it('keeps the cloud at full resolution', () => {
    for (const hasTitle of [false, true]) {
      const page = pngSize(CLOUD_SIZE, hasTitle)
      const { cloud } = layoutPage(CLOUD_SIZE.width, CLOUD_SIZE.height, page, hasTitle)
      expect(cloud.height).toBeCloseTo(CLOUD_SIZE.height, -1)
      expect(cloud.width).toBeCloseTo(CLOUD_SIZE.width, -1)
    }
  })
})

describe('fileNameFor', () => {
  it('uses the title and keeps Swedish letters', () => {
    expect(fileNameFor('Maja i klass 3B: år 2026', 'pdf')).toBe('Maja i klass 3B år 2026.pdf')
    expect(fileNameFor('Åsa/Örjan?', 'png')).toBe('ÅsaÖrjan.png')
  })

  it('falls back to "ordmoln"', () => {
    expect(fileNameFor('   ', 'pdf')).toBe('ordmoln.pdf')
  })
})
