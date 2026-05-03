import { useMemo, useState } from 'react'
import type { Snapshot } from 'codelapse-shared'
import type { ReportData } from '../../types/report'
import { diffLines, type DiffLine } from '../../utils/diffLines'
import { formatRelativeTime } from './reportFormat'

interface ActivityChartProps {
  activityBuckets: ReportData['activityBuckets']
  snapshots: Snapshot[]
  startTime: number
}

interface HoveredBucket {
  bucketIndex: number
  timestamp: string
  keystrokeCount: number
  dominantEvent: string
  diff: DiffLine[]
}

type EventStyle = {
  color: string
  badgeClassName: string
  label: string
}

const eventStyles: Record<string, EventStyle> = {
  typing: {
    color: '#378ADD',
    badgeClassName: 'bg-blue-500/15 text-blue-300 ring-blue-400/30',
    label: 'Typing',
  },
  'run-pass': {
    color: '#1D9E75',
    badgeClassName: 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/30',
    label: '✓ Run passed',
  },
  'run-fail': {
    color: '#E24B4A',
    badgeClassName: 'bg-red-500/15 text-red-300 ring-red-400/30',
    label: '✕ Run failed',
  },
  idle: {
    color: '#BA7517',
    badgeClassName: 'bg-amber-500/15 text-amber-300 ring-amber-400/30',
    label: 'Idle pause',
  },
  'large-delete': {
    color: '#BA7517',
    badgeClassName: 'bg-orange-500/15 text-orange-300 ring-orange-400/30',
    label: 'Large deletion',
  },
  start: {
    color: '#378ADD',
    badgeClassName: 'bg-blue-500/15 text-blue-300 ring-blue-400/30',
    label: 'Typing',
  },
  end: {
    color: '#378ADD',
    badgeClassName: 'bg-blue-500/15 text-blue-300 ring-blue-400/30',
    label: 'Typing',
  },
}

function getEventStyle(eventType: string) {
  return eventStyles[eventType] ?? eventStyles.typing
}

function findLastSnapshotInBucket(
  snapshots: Snapshot[],
  bucket: ReportData['activityBuckets'][number],
  isLastBucket: boolean,
) {
  return snapshots.findLast((snapshot) => {
    return (
      snapshot.timestamp >= bucket.startMs &&
      (snapshot.timestamp < bucket.endMs || isLastBucket)
    )
  })
}

function capDiffLines(diff: DiffLine[]) {
  const maxLines = 8

  if (diff.length <= maxLines) {
    return diff
  }

  return [
    ...diff.slice(0, maxLines),
    {
      type: 'context',
      content: `// ... ${diff.length - maxLines} more lines`,
    } satisfies DiffLine,
  ]
}

export default function ActivityChart({
  activityBuckets,
  snapshots,
  startTime,
}: ActivityChartProps) {
  const [hovered, setHovered] = useState<HoveredBucket | null>(null)
  const [pinned, setPinned] = useState<number | null>(null)

  const sessionStartTitle = useMemo(() => new Date(startTime).toLocaleString(), [startTime])
  const maxSnapshotCount = useMemo(
    () => Math.max(1, ...activityBuckets.map((bucket) => bucket.snapshotCount)),
    [activityBuckets],
  )
  const preview = pinned === null ? hovered : computeBucket(pinned)

  function computeBucket(index: number): HoveredBucket {
    const bucket = activityBuckets[index]
    const previousBucket = activityBuckets[index - 1]
    const currentSnapshot = findLastSnapshotInBucket(
      snapshots,
      bucket,
      index === activityBuckets.length - 1,
    )
    const previousSnapshot = previousBucket
      ? findLastSnapshotInBucket(snapshots, previousBucket, false)
      : undefined

    let diff: DiffLine[]

    if (bucket.dominantEvent === 'idle') {
      diff = [{ type: 'context', content: `// ${formatIdleDuration(bucket.startMs, bucket.endMs)} - no keystrokes` }]
    } else if (!previousSnapshot) {
      diff = [{ type: 'context', content: '// Session start' }]
    } else {
      diff = capDiffLines(diffLines(previousSnapshot.content, currentSnapshot?.content ?? previousSnapshot.content))
    }

    return {
      bucketIndex: bucket.bucketIndex,
      timestamp: formatRelativeTime(bucket.startMs),
      keystrokeCount: bucket.snapshotCount,
      dominantEvent: bucket.dominantEvent,
      diff,
    }
  }

  return (
    <section className="overflow-visible rounded-lg border border-slate-800 bg-slate-900/70 shadow-sm">
      <div className="grid min-h-[110px] border-b border-slate-800 md:grid-cols-[160px_1fr]">
        <div className="flex flex-col justify-center border-b border-slate-800 px-5 py-4 md:border-r md:border-b-0">
          {preview ? (
            <>
              <div
                className="font-mono text-3xl font-semibold tracking-tight text-white"
                title={sessionStartTitle}
              >
                {preview.timestamp}
              </div>
              <div className="mt-1 text-sm text-slate-400">
                {preview.keystrokeCount} keystrokes
              </div>
              <span
                className={`mt-3 inline-flex w-fit items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${getEventStyle(preview.dominantEvent).badgeClassName}`}
              >
                {getEventStyle(preview.dominantEvent).label}
              </span>
            </>
          ) : (
            <div className="text-sm text-slate-500">Activity preview</div>
          )}
        </div>

        <div className="flex min-h-[110px] items-center px-5 py-4">
          {preview ? (
            <div className="w-full overflow-hidden font-mono text-sm leading-[1.7]">
              {preview.diff.map((line, index) => (
                <div
                  key={`${line.type}-${index}-${line.content}`}
                  className={getDiffClassName(line.type)}
                >
                  {getDiffPrefix(line.type)}
                  {line.content}
                </div>
              ))}
            </div>
          ) : (
            <div className="w-full text-center text-sm text-slate-500">
              Hover a bar to see what happened
            </div>
          )}
        </div>
      </div>

      <div className="px-4 pt-4">
        <div className="flex h-[72px] items-end gap-[3px]">
          {activityBuckets.map((bucket, index) => {
            const style = getEventStyle(bucket.dominantEvent)
            const height = Math.max(4, (bucket.snapshotCount / maxSnapshotCount) * 72)
            const isPinned = pinned === index
            const hasEventDot = ['run-pass', 'run-fail', 'idle'].includes(bucket.dominantEvent)

            return (
              <button
                key={bucket.bucketIndex}
                type="button"
                className="group relative min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0"
                style={{ height }}
                aria-label={`Bucket ${index + 1}, ${bucket.snapshotCount} keystrokes`}
                onMouseEnter={() => setHovered(computeBucket(index))}
                onMouseLeave={() => {
                  if (pinned === null) {
                    setHovered(null)
                  }
                }}
                onClick={() => {
                  const nextPinned = pinned === index ? null : index
                  setPinned(nextPinned)
                  setHovered(nextPinned === null ? null : computeBucket(index))
                }}
              >
                {hasEventDot ? (
                  <span
                    className="absolute left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full"
                    style={{
                      backgroundColor: style.color,
                      bottom: height + 8,
                    }}
                  />
                ) : null}
                <span
                  className="block h-full w-full rounded-t-[3px] transition-transform duration-100 ease-out group-hover:scale-y-[1.06] group-hover:brightness-125"
                  style={{
                    backgroundColor: style.color,
                    opacity: 0.7,
                    transformOrigin: 'bottom',
                    outline: isPinned ? `1.5px solid ${style.color}` : undefined,
                    outlineOffset: '2px',
                  }}
                />
              </button>
            )
          })}
        </div>

        <div className="mt-2 grid grid-cols-7 text-[10px] text-slate-500">
          {getAxisLabels(activityBuckets).map((label) => (
            <span key={`${label.index}-${label.value}`} className={label.className}>
              {label.value}
            </span>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap gap-4 pb-4 text-[11px] text-slate-400">
          <LegendItem color="#378ADD" label="Typing" />
          <LegendItem color="#1D9E75" label="Run passed" />
          <LegendItem color="#E24B4A" label="Run failed" />
          <LegendItem color="#BA7517" label="Idle / Pause" />
        </div>
      </div>
    </section>
  )
}

function formatIdleDuration(startMs: number, endMs: number) {
  const durationMs = Math.max(0, endMs - startMs)
  const totalSeconds = Math.round(durationMs / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  if (minutes === 0) {
    return `${seconds}s`
  }

  return `${minutes}m ${seconds}s`
}

function getDiffPrefix(type: DiffLine['type']) {
  if (type === 'add') {
    return '+ '
  }

  if (type === 'remove') {
    return '− '
  }

  return '  '
}

function getDiffClassName(type: DiffLine['type']) {
  if (type === 'add') {
    return 'truncate text-green-600'
  }

  if (type === 'remove') {
    return 'truncate text-red-500 line-through opacity-70'
  }

  return 'truncate text-slate-500'
}

function getAxisLabels(activityBuckets: ReportData['activityBuckets']) {
  if (activityBuckets.length === 0) {
    return []
  }

  return Array.from({ length: 7 }, (_, index) => {
    const bucketIndex = Math.round((index / 6) * (activityBuckets.length - 1))
    const bucket = activityBuckets[bucketIndex]

    return {
      index,
      value: formatRelativeTime(bucket.startMs),
      className:
        index === 0 ? 'text-left' : index === 6 ? 'text-right' : 'text-center',
    }
  })
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </span>
  )
}
