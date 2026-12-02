/**
 * Line-based three-way merge for `.octo` (one component per line, indentation for nesting), used
 * when the head moved while someone was editing: base = the text they started from, mine = the
 * editor, theirs = the new head. Non-overlapping edits merge cleanly; overlapping ones are conflicts.
 */

/** Index pairs of a longest common subsequence of two line arrays. */
function lcsPairs(a: string[], b: string[]): [number, number][] {
  const n = a.length
  const m = b.length
  // Trim the common prefix/suffix first: edits are usually small.
  let start = 0
  while (start < n && start < m && a[start] === b[start]) start++
  let endA = n
  let endB = m
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--
    endB--
  }
  const pairs: [number, number][] = []
  for (let i = 0; i < start; i++) pairs.push([i, i])
  const rows = endA - start
  const cols = endB - start
  const dp = new Uint32Array((rows + 1) * (cols + 1))
  const at = (i: number, j: number) => i * (cols + 1) + j
  for (let i = rows - 1; i >= 0; i--) {
    for (let j = cols - 1; j >= 0; j--) {
      dp[at(i, j)] =
        a[start + i] === b[start + j]
          ? dp[at(i + 1, j + 1)]! + 1
          : Math.max(dp[at(i + 1, j)]!, dp[at(i, j + 1)]!)
    }
  }
  let i = 0
  let j = 0
  while (i < rows && j < cols) {
    if (a[start + i] === b[start + j]) {
      pairs.push([start + i, start + j])
      i++
      j++
    } else if (dp[at(i + 1, j)]! >= dp[at(i, j + 1)]!) i++
    else j++
  }
  for (let k = 0; k < n - endA; k++) pairs.push([endA + k, endB + k])
  return pairs
}

export interface MergeConflict {
  /** 1-based line in the merged text where the conflict starts (taking "mine"). */
  line: number
  base: string[]
  mine: string[]
  theirs: string[]
}

export interface MergeResult {
  /** Merged text, taking `mine` where both changed the same lines. */
  mine: string
  /** Merged text, taking `theirs` where both changed the same lines. */
  theirs: string
  conflicts: MergeConflict[]
}

const same = (x: string[], y: string[]) => x.length === y.length && x.every((l, i) => l === y[i])

/** If `side` is `base` with lines only added before/after it, return those additions. */
function insertionsAround(
  base: string[],
  side: string[],
): { before: string[]; after: string[] } | null {
  for (let k = 0; k + base.length <= side.length; k++) {
    if (same(side.slice(k, k + base.length), base)) {
      return { before: side.slice(0, k), after: side.slice(k + base.length) }
    }
  }
  return null
}

/**
 * Both sides changed the same region. `.octo` lines are independent components, so it is still
 * clean when one side only added lines around the region, or both only added lines.
 */
function combine(base: string[], mine: string[], theirs: string[]): string[] | null {
  if (base.length === 0) return [...mine, ...theirs.filter((l) => !mine.includes(l))]
  const t = insertionsAround(base, theirs)
  if (t) return [...t.before, ...mine, ...t.after]
  const m = insertionsAround(base, mine)
  if (m) return [...m.before, ...theirs, ...m.after]
  return null
}

export function merge3(baseText: string, mineText: string, theirsText: string): MergeResult {
  const base = baseText.split('\n')
  const mine = mineText.split('\n')
  const theirs = theirsText.split('\n')
  const toMine = new Map(lcsPairs(base, mine))
  const toTheirs = new Map(lcsPairs(base, theirs))

  // Sync points: base lines kept by both sides (plus a sentinel past the end).
  const sync: [number, number, number][] = []
  for (let b = 0; b < base.length; b++) {
    const m = toMine.get(b)
    const t = toTheirs.get(b)
    if (m !== undefined && t !== undefined) sync.push([b, m, t])
  }
  sync.push([base.length, mine.length, theirs.length])

  const outMine: string[] = []
  const outTheirs: string[] = []
  const conflicts: MergeConflict[] = []
  let [pb, pm, pt] = [-1, -1, -1]
  for (const [b, m, t] of sync) {
    const chunkBase = base.slice(pb + 1, b)
    const chunkMine = mine.slice(pm + 1, m)
    const chunkTheirs = theirs.slice(pt + 1, t)
    if (same(chunkMine, chunkBase)) {
      outMine.push(...chunkTheirs)
      outTheirs.push(...chunkTheirs)
    } else if (same(chunkTheirs, chunkBase) || same(chunkMine, chunkTheirs)) {
      outMine.push(...chunkMine)
      outTheirs.push(...chunkMine)
    } else if (combine(chunkBase, chunkMine, chunkTheirs)) {
      const merged = combine(chunkBase, chunkMine, chunkTheirs)!
      outMine.push(...merged)
      outTheirs.push(...merged)
    } else {
      conflicts.push({
        line: outMine.length + 1,
        base: chunkBase,
        mine: chunkMine,
        theirs: chunkTheirs,
      })
      outMine.push(...chunkMine)
      outTheirs.push(...chunkTheirs)
    }
    if (b < base.length) {
      outMine.push(base[b]!)
      outTheirs.push(base[b]!)
    }
    ;[pb, pm, pt] = [b, m, t]
  }
  return { mine: outMine.join('\n'), theirs: outTheirs.join('\n'), conflicts }
}
