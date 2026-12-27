import { load } from './data.ts'

/** Headword, IPA and senses as [word class, Vietnamese, English example]; or an inflected form and its base word. */
export type Line = [word: string, ipa: string, senses: [pos: string, vi: string, example: string][]] | [form: string, base: string]

const index = () => load<string[]>('dict/index.json')
const chunk = (i: number) => load<Line[]>(`dict/${i}.json`)

/** The file whose range holds the key: the last one that starts at or before it. */
export function chunkAt(starts: string[], key: string): number {
  let [low, high] = [0, starts.length]
  while (low < high) {
    const mid = (low + high) >> 1
    starts[mid]! <= key ? (low = mid + 1) : (high = mid)
  }
  return Math.max(0, low - 1)
}

export async function findLine(key: string): Promise<Line | undefined> {
  return (await chunk(chunkAt(await index(), key))).find((l) => l[0] === key)
}

/** Entries that start with the text, shortest first, so that plain words come before long phrases. */
export async function linesFrom(prefix: string, limit: number): Promise<Line[]> {
  const starts = await index()
  const first = chunkAt(starts, prefix)
  // shortcut: a very common beginning such as "co" spans more files than these; longer input narrows it down.
  const wanted = [first, first + 1].filter((i) => i === first || starts[i]?.startsWith(prefix))
  const lines = (await Promise.all(wanted.map(chunk))).flat().filter((l) => l[0].startsWith(prefix) && (l.length === 3 || l[0] === prefix))
  return lines.sort((a, b) => a[0].length - b[0].length).slice(0, limit)
}
