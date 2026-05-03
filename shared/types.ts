export interface Snapshot {
  timestamp: number
  content: string
  cursorStart: number
  cursorEnd: number
}

export interface RunEvent {
  timestamp: number
  code: string
  output: string
  success: boolean
  durationMs: number
}

export type SessionEventType =
  | 'start'
  | 'end'
  | 'run-pass'
  | 'run-fail'
  | 'idle'
  | 'large-delete'

export interface SessionEvent {
  type: SessionEventType
  timestamp: number
  detail?: string
}

export interface Session {
  id: string
  filename: string
  startTime: number
  endTime?: number
  snapshots: Snapshot[]
  runs: RunEvent[]
  events: SessionEvent[]
}
