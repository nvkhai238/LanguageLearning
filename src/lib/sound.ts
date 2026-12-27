/** Samples per second that the speech model expects. */
export const RATE = 16_000

const LONGEST = 28 * RATE
const WINDOW = RATE / 5

/** The model is made for short clips, so long ones are cut at the quietest moment of the last eight seconds. */
export function pieces(sound: Float32Array): Float32Array[] {
  const out: Float32Array[] = []
  let from = 0
  while (sound.length - from > LONGEST) {
    let cut = from + LONGEST
    let least = Infinity
    for (let at = from + LONGEST - 8 * RATE; at + WINDOW <= from + LONGEST; at += WINDOW) {
      let loud = 0
      for (let i = at; i < at + WINDOW; i++) loud += Math.abs(sound[i]!)
      if (loud < least) { least = loud; cut = at + WINDOW / 2 }
    }
    out.push(sound.subarray(from, cut))
    from = cut
  }
  out.push(sound.subarray(from))
  return out
}

/** The model sometimes opens with quote marks that nobody said. */
export const tidy = (text: string) => text.trim().replace(/^["'“‘]+\s*/, '').replace(/["”]+$/, '')
