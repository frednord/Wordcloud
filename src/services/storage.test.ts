import { beforeEach, describe, expect, it, vi } from 'vitest'

const saveAs = vi.hoisted(() => vi.fn())
vi.mock('file-saver', () => ({ saveAs }))
import {
  STORAGE_KEY,
  createProject,
  downloadProject,
  loadLastProject,
  parseProject,
  readProjectFile,
  saveLastProject,
  serializeProject,
  type SavedCloud,
} from './storage'

const item = {
  text: 'Du är en väldigt snäll och omtänksam vän',
  size: 90,
  color: '#16519f',
  style: 'regular' as const,
  importance: 1,
  entry: 0,
  lines: ['Du är en väldigt snäll', 'och omtänksam vän'] as [string, string],
}
const cloud: SavedCloud = {
  allItems: [item, { ...item, size: 20, lines: undefined }],
  layout: {
    items: [item],
    placements: [
      {
        index: 0,
        text: 'Du är en väldigt snäll',
        transform: [1, 0, 0, 1, 0, 0],
        font: '500 90px Fredoka',
        color: '#16519f',
        x: 120.5,
        y: 300.25,
      },
    ],
    full: true,
  },
}

describe('project JSON', () => {
  it('round-trips a project', () => {
    const project = createProject('Klass 3B', 'Glad\nSnäll', new Date('2026-12-10T12:00:00Z'))
    expect(parseProject(serializeProject(project))).toEqual(project)
  })

  it('round-trips a finished cloud exactly, placements included', () => {
    const project = createProject('Maja', 'Glad', new Date('2026-12-11T10:00:00Z'), { cloud })
    expect(parseProject(serializeProject(project))).toEqual(JSON.parse(serializeProject(project)))
    expect(parseProject(serializeProject(project))?.cloud?.layout.placements[0]).toEqual(cloud.layout.placements[0])
  })

  it('rejects a cloud with broken placements', () => {
    const broken = {
      ...createProject('a', 'b'),
      cloud: { ...cloud, layout: { ...cloud.layout, placements: [{ x: 1 }] } },
    }
    expect(parseProject(JSON.stringify(broken))).toBeNull()
  })

  it('saves as a .ordmoln file that holds plain JSON', async () => {
    const project = createProject('Maja i 3B', 'Glad', new Date(), { cloud })
    await downloadProject(project)
    const [blob, name] = saveAs.mock.lastCall as [Blob, string]
    expect(name).toBe('Maja i 3B.ordmoln')
    const text = await blob.text()
    expect(JSON.parse(text)).toEqual(JSON.parse(serializeProject(project)))
    expect(await readProjectFile(new File([text], name))).toEqual(parseProject(text))
  })

  it('reads a project file', async () => {
    const project = createProject('Maja', 'Glad', new Date(), { cloud })
    expect(await readProjectFile(new Blob([serializeProject(project)]))).not.toBeNull()
    expect(await readProjectFile(new Blob(['inte json']))).toBeNull()
  })

  it('rejects broken or foreign JSON', () => {
    expect(parseProject('{not json')).toBeNull()
    expect(parseProject(JSON.stringify({ title: 'x' }))).toBeNull()
    expect(parseProject(JSON.stringify({ ...createProject('a', 'b'), version: 2 }))).toBeNull()
  })
})

describe('lying oval', () => {
  it('keeps the canvas size and word angles of a saved cloud', () => {
    const turned: SavedCloud = {
      ...cloud,
      allItems: cloud.allItems.map((i) => ({ ...i, rotation: 0.4 })),
      layout: { ...cloud.layout, size: { width: 2108, height: 1580 } },
    }
    const project = createProject('Klass 3B', 'Glad', new Date('2026-12-11T10:00:00Z'), { cloud: turned })
    expect(parseProject(serializeProject(project))?.cloud).toEqual(turned)
  })

  it('still opens files saved before the oval was turned', () => {
    const project = createProject('Gammal', 'Glad', new Date('2026-12-10T10:00:00Z'), { cloud })
    const parsed = parseProject(serializeProject(project))
    expect(parsed?.cloud?.layout.size).toBeUndefined()
    expect(parsed?.cloud?.allItems[0].rotation).toBeUndefined()
  })
})

describe('autosave', () => {
  beforeEach(() => localStorage.clear())

  it('saves under the agreed key and loads it back', () => {
    const project = createProject('Titel', 'Du är en snäll vän')
    saveLastProject(project)
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
    expect(loadLastProject()).toEqual(project)
  })

  it('returns null when nothing or garbage is stored', () => {
    expect(loadLastProject()).toBeNull()
    localStorage.setItem(STORAGE_KEY, 'garbage')
    expect(loadLastProject()).toBeNull()
  })

  it('does not throw when storage is unavailable', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('full')
      },
    } as unknown as Storage
    expect(() => saveLastProject(createProject('a', 'b'), broken)).not.toThrow()
    expect(loadLastProject(broken)).toBeNull()
  })

  it('keeps the slider settings and still reads saves without them', () => {
    const project = createProject('a', 'b', new Date(), { showWords: 60, lockLayout: false, splitLines: false })
    expect(parseProject(serializeProject(project))).toMatchObject({
      showWords: 60,
      lockLayout: false,
      splitLines: false,
    })
    const withFonts = createProject('a', 'b', new Date(), { fonts: ['oswald', 'caveat'] })
    expect(parseProject(serializeProject(withFonts))?.fonts).toEqual(['oswald', 'caveat'])
    expect(parseProject(serializeProject({ ...withFonts, fonts: [] }))).toBeNull()
    const old = { version: 1, mode: 'simple', title: 'a', text: 'b', updatedAt: '2026-12-10T00:00:00Z' }
    expect(parseProject(JSON.stringify(old))).toEqual(old)
    expect(parseProject(JSON.stringify({ ...old, showWords: 101 }))).toBeNull()
    expect(parseProject(JSON.stringify({ ...old, showWords: 0.5 }))).toBeNull()
  })

  it('keeps the PDF size', () => {
    const project = createProject('a', 'b', new Date(), { pdfScale: 0.7 })
    expect(parseProject(serializeProject(project))?.pdfScale).toBe(0.7)
    expect(parseProject(serializeProject({ ...project, pdfScale: -1 }))).toBeNull()
  })
})
