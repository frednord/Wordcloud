import { z } from 'zod'

export const STORAGE_KEY = 'wordcloud-last-project'

export const projectSchema = z.object({
  version: z.literal(1),
  mode: z.enum(['simple', 'advanced']),
  title: z.string(),
  text: z.string(),
  updatedAt: z.string(),
})

export type Project = z.infer<typeof projectSchema>
export type ApplicationMode = Project['mode']

export function createProject(title: string, text: string, now: Date = new Date()): Project {
  return { version: 1, mode: 'simple', title, text, updatedAt: now.toISOString() }
}

export function serializeProject(project: Project): string {
  return JSON.stringify(project, null, 2)
}

/** Parses project JSON. Returns null when the JSON is broken or not a project. */
export function parseProject(json: string): Project | null {
  try {
    const result = projectSchema.safeParse(JSON.parse(json))
    return result.success ? result.data : null
  } catch {
    return null
  }
}

export function saveLastProject(project: Project, storage: Storage = localStorage): void {
  try {
    storage.setItem(STORAGE_KEY, serializeProject(project))
  } catch {
    // Storage can be full or blocked (private browsing). Autosave is a convenience, so ignore it.
  }
}

export function loadLastProject(storage: Storage = localStorage): Project | null {
  try {
    const json = storage.getItem(STORAGE_KEY)
    return json === null ? null : parseProject(json)
  } catch {
    return null
  }
}
