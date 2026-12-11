import { z } from 'zod'
import { FONT_IDS, type FontId } from './fonts'
import { fileNameFor } from './export'

export const STORAGE_KEY = 'wordcloud-last-project'

const itemSchema = z.object({
  text: z.string(),
  size: z.number().positive(),
  color: z.string(),
  style: z.enum(['regular', 'emphasis']),
  importance: z.number(),
  entry: z.number().int().nonnegative(),
  lines: z.tuple([z.string(), z.string()]).optional(),
  font: z.enum(FONT_IDS).optional(),
  rotation: z.number().optional(),
})

const placementSchema = z.object({
  index: z.number().int().nonnegative(),
  text: z.string(),
  transform: z.tuple([z.number(), z.number(), z.number(), z.number(), z.number(), z.number()]),
  font: z.string(),
  color: z.string(),
  x: z.number(),
  y: z.number(),
})

/** A saved cloud: every word and exactly where it was drawn. */
export const cloudSchema = z.object({
  /** All items the cloud was made from, which the slider chooses among. */
  allItems: z.array(itemSchema),
  layout: z.object({
    items: z.array(itemSchema),
    placements: z.array(placementSchema),
    full: z.boolean(),
    /** The canvas size. Missing in older saves, which were drawn in a standing oval. */
    size: z.object({ width: z.number().positive(), height: z.number().positive() }).optional(),
  }),
})

export type SavedCloud = z.infer<typeof cloudSchema>

export const projectSchema = z.object({
  version: z.literal(1),
  mode: z.enum(['simple', 'advanced']),
  title: z.string(),
  text: z.string(),
  /** The "Visa ord" value as shown: 100 shows every word, 0 only the largest. */
  showWords: z.number().int().min(0).max(100).optional(),
  /** Whether the slider hides words in place instead of laying the cloud out again. */
  lockLayout: z.boolean().optional(),
  /** Whether long sentences may be split over two lines. Missing in older saves. */
  splitLines: z.boolean().optional(),
  /** The chosen fonts. Missing in older saves, which then get the default fonts. */
  fonts: z.array(z.enum(FONT_IDS)).min(1).optional(),
  /** How large the cloud is on the A4 PDF page; 1 is the default size. Missing in older saves. */
  pdfScale: z.number().positive().optional(),
  /** The finished cloud, in saved files. Without it the cloud is made again from the text. */
  cloud: cloudSchema.optional(),
  updatedAt: z.string(),
})

export type Project = z.infer<typeof projectSchema>
export type ApplicationMode = Project['mode']

export interface ProjectSettings {
  showWords?: number
  lockLayout?: boolean
  splitLines?: boolean
  fonts?: FontId[]
  pdfScale?: number
  cloud?: SavedCloud
}

export function createProject(
  title: string,
  text: string,
  now: Date = new Date(),
  settings: ProjectSettings = {},
): Project {
  return { version: 1, mode: 'simple', title, text, ...settings, updatedAt: now.toISOString() }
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

/** The file extension of saved projects. The file itself is plain JSON. */
export const PROJECT_EXTENSION = 'ordmoln'

/** What the open-file dialog accepts: saved projects, and plain JSON. */
export const PROJECT_FILE_ACCEPT = `.${PROJECT_EXTENSION},.json,application/json`

/** Downloads the project as a .ordmoln file (JSON inside) named after the title. */
export async function downloadProject(project: Project): Promise<void> {
  const { saveAs } = await import('file-saver')
  // Not application/json: some browsers would then add .json to the name.
  const blob = new Blob([serializeProject(project)], { type: 'application/octet-stream' })
  saveAs(blob, fileNameFor(project.title, PROJECT_EXTENSION))
}

/** Reads a project file. Returns null when it is not a valid project. */
export async function readProjectFile(file: Blob): Promise<Project | null> {
  try {
    return parseProject(await file.text())
  } catch {
    return null
  }
}
