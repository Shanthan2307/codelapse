import type { Session, SessionEventType } from 'codelapse-shared'

export type ActivityBucket = {
  bucketIndex: number
  startMs: number
  endMs: number
  snapshotCount: number
  dominantEvent: SessionEventType | 'typing'
  linesAdded: number
  linesRemoved: number
}

export type LineHeatmapItem = {
  lineNumber: number
  content: string
  editCount: number
  heatLevel: 0 | 1 | 2 | 3 | 4
}

export type ReportData = {
  session: Session
  metrics: {
    durationMs: number
    totalKeystrokes: number
    totalRuns: number
    runsPass: number
    runsFail: number
    netLines: number
    grossLines: number
  }
  activityBuckets: ActivityBucket[]
  lineHeatmap: LineHeatmapItem[]
}
