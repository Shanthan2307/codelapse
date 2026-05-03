import type { SessionEventType } from 'codelapse-shared'

export function formatDuration(durationMs: number) {
  const totalSeconds = Math.max(0, Math.round(durationMs / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  if (minutes === 0) {
    return `${seconds}s`
  }

  return `${minutes}m ${seconds.toString().padStart(2, '0')}s`
}

export function formatRelativeTime(timestamp: number) {
  const totalSeconds = Math.max(0, Math.floor(timestamp / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

export function formatEventLabel(eventType: SessionEventType | 'typing') {
  const labels: Record<SessionEventType | 'typing', string> = {
    start: 'Session started',
    end: 'Session ended',
    'run-pass': 'Run passed',
    'run-fail': 'Run failed',
    idle: 'Idle gap',
    'large-delete': 'Large delete',
    typing: 'Typing',
  }

  return labels[eventType]
}
