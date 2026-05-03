export interface DiffLine {
  type: 'add' | 'remove' | 'context'
  content: string
}

type RawDiffLine = DiffLine & {
  changed: boolean
}

function splitContent(content: string) {
  return content === '' ? [] : content.split('\n')
}

function buildLcsTable(oldLines: string[], newLines: string[]) {
  const table = Array.from({ length: oldLines.length + 1 }, () =>
    Array<number>(newLines.length + 1).fill(0),
  )

  for (let oldIndex = oldLines.length - 1; oldIndex >= 0; oldIndex -= 1) {
    for (let newIndex = newLines.length - 1; newIndex >= 0; newIndex -= 1) {
      if (oldLines[oldIndex] === newLines[newIndex]) {
        table[oldIndex][newIndex] = table[oldIndex + 1][newIndex + 1] + 1
      } else {
        table[oldIndex][newIndex] = Math.max(
          table[oldIndex + 1][newIndex],
          table[oldIndex][newIndex + 1],
        )
      }
    }
  }

  return table
}

function trimContext(rawDiff: RawDiffLine[]): DiffLine[] {
  const keepIndexes = new Set<number>()

  rawDiff.forEach((line, index) => {
    if (!line.changed) {
      return
    }

    keepIndexes.add(index)

    const previousLine = rawDiff[index - 1]
    if (previousLine?.type === 'context') {
      keepIndexes.add(index - 1)
    }

    const nextLine = rawDiff[index + 1]
    if (nextLine?.type === 'context') {
      keepIndexes.add(index + 1)
    }
  })

  return rawDiff
    .filter((_, index) => keepIndexes.has(index))
    .map(({ type, content }) => ({ type, content }))
}

export function diffLines(oldContent: string, newContent: string): DiffLine[] {
  const oldLines = splitContent(oldContent)
  const newLines = splitContent(newContent)

  if (oldContent === '') {
    return newLines.map((content) => ({ type: 'add', content }))
  }

  const table = buildLcsTable(oldLines, newLines)
  const rawDiff: RawDiffLine[] = []
  let oldIndex = 0
  let newIndex = 0

  while (oldIndex < oldLines.length && newIndex < newLines.length) {
    if (oldLines[oldIndex] === newLines[newIndex]) {
      rawDiff.push({
        type: 'context',
        content: oldLines[oldIndex],
        changed: false,
      })
      oldIndex += 1
      newIndex += 1
    } else if (table[oldIndex + 1][newIndex] >= table[oldIndex][newIndex + 1]) {
      rawDiff.push({
        type: 'remove',
        content: oldLines[oldIndex],
        changed: true,
      })
      oldIndex += 1
    } else {
      rawDiff.push({
        type: 'add',
        content: newLines[newIndex],
        changed: true,
      })
      newIndex += 1
    }
  }

  while (oldIndex < oldLines.length) {
    rawDiff.push({
      type: 'remove',
      content: oldLines[oldIndex],
      changed: true,
    })
    oldIndex += 1
  }

  while (newIndex < newLines.length) {
    rawDiff.push({
      type: 'add',
      content: newLines[newIndex],
      changed: true,
    })
    newIndex += 1
  }

  return trimContext(rawDiff)
}
