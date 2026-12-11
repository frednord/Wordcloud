// Types for the parts of wordcloud2.js (npm "wordcloud") that this app uses.
// Written here because @types/wordcloud leaves out the per-item extra data
// that the callbacks receive.
declare module 'wordcloud' {
  type ListEntry = [string, number, ...unknown[]]

  interface Options {
    list: ListEntry[]
    fontFamily?: string
    fontWeight?: string | ((word: string, weight: number, fontSize: number, extra: unknown[]) => string)
    color?:
      | string
      | ((word: string, weight: number, fontSize: number, distance: number, theta: number, extra: unknown[]) => string)
    minSize?: number
    weightFactor?: number | ((weight: number) => number)
    clearCanvas?: boolean
    backgroundColor?: string
    gridSize?: number
    origin?: [number, number]
    drawOutOfBound?: boolean
    shrinkToFit?: boolean
    wait?: number
    abortThreshold?: number
    abort?: () => void
    minRotation?: number
    maxRotation?: number
    rotationSteps?: number
    shuffle?: boolean
    rotateRatio?: number
    shape?: string | ((theta: number) => number)
    ellipticity?: number
    /** Added by patches/wordcloud+1.2.3.patch: each word's angle in radians. */
    rotation?: (word: string, weight: number, extra: unknown[]) => number
  }

  interface WordCloudFn {
    (elements: HTMLElement | HTMLElement[], options: Options): void
    isSupported: boolean
    stop(): void
  }

  const WordCloud: WordCloudFn
  export default WordCloud
}
