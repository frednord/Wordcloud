import { beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEY, createProject, loadLastProject, parseProject, saveLastProject, serializeProject } from './storage'

describe('project JSON', () => {
  it('round-trips a project', () => {
    const project = createProject('Klass 3B', 'Glad\nSnäll', new Date('2026-12-10T12:00:00Z'))
    expect(parseProject(serializeProject(project))).toEqual(project)
  })

  it('rejects broken or foreign JSON', () => {
    expect(parseProject('{not json')).toBeNull()
    expect(parseProject(JSON.stringify({ title: 'x' }))).toBeNull()
    expect(parseProject(JSON.stringify({ ...createProject('a', 'b'), version: 2 }))).toBeNull()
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

  it('keeps the slider settings and still reads older saves without them', () => {
    const project = createProject('a', 'b', new Date(), { sizeFilter: 0.4, lockLayout: false, splitLines: false })
    expect(parseProject(serializeProject(project))).toMatchObject({
      sizeFilter: 0.4,
      lockLayout: false,
      splitLines: false,
    })
    const old = { version: 1, mode: 'simple', title: 'a', text: 'b', updatedAt: '2026-12-10T00:00:00Z' }
    expect(parseProject(JSON.stringify(old))).toEqual(old)
    expect(parseProject(JSON.stringify({ ...old, sizeFilter: 2 }))).toBeNull()
  })
})
