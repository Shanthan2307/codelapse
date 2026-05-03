import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session, Snapshot } from 'codelapse-shared'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3001'
const STORAGE_KEY = 'codelapse.activeSession'
const SNAPSHOT_INTERVAL_MS = 500

type StoredSession = {
  sessionId: string
  startTime: number
}

type StartSessionResponse = {
  sessionId: string
  startTime: number
}

type UseSessionRecorderOptions = {
  onSessionEnded?: (session: Session) => void
}

function readStoredSession(): StoredSession | null {
  const storedValue = localStorage.getItem(STORAGE_KEY)
  if (!storedValue) {
    return null
  }

  try {
    const parsed = JSON.parse(storedValue) as Partial<StoredSession>
    if (typeof parsed.sessionId === 'string' && typeof parsed.startTime === 'number') {
      return {
        sessionId: parsed.sessionId,
        startTime: parsed.startTime,
      }
    }
  } catch {
    localStorage.removeItem(STORAGE_KEY)
  }

  return null
}

export function useSessionRecorder(options: UseSessionRecorderOptions = {}) {
  const storedSession = useRef(readStoredSession())
  const [sessionId, setSessionId] = useState<string | null>(
    storedSession.current?.sessionId ?? null,
  )
  const [isRecording, setIsRecording] = useState(Boolean(storedSession.current))
  const [snapshotCount, setSnapshotCount] = useState(0)

  const sessionIdRef = useRef(sessionId)
  const isRecordingRef = useRef(isRecording)
  const sessionStartTimeRef = useRef(storedSession.current?.startTime ?? Date.now())
  const lastSnapshotSentAtRef = useRef(0)
  const pendingSnapshotRef = useRef<Snapshot | null>(null)
  const snapshotTimerRef = useRef<number | null>(null)
  const onSessionEndedRef = useRef(options.onSessionEnded)

  useEffect(() => {
    sessionIdRef.current = sessionId
  }, [sessionId])

  useEffect(() => {
    isRecordingRef.current = isRecording
  }, [isRecording])

  useEffect(() => {
    onSessionEndedRef.current = options.onSessionEnded
  }, [options.onSessionEnded])

  useEffect(() => {
    return () => {
      if (snapshotTimerRef.current !== null) {
        window.clearTimeout(snapshotTimerRef.current)
      }
    }
  }, [])

  const getElapsedMs = useCallback(() => {
    return Math.max(0, Date.now() - sessionStartTimeRef.current)
  }, [])

  const flushSnapshot = useCallback(async () => {
    const activeSessionId = sessionIdRef.current
    const snapshot = pendingSnapshotRef.current

    if (!activeSessionId || !snapshot || !isRecordingRef.current) {
      return
    }

    pendingSnapshotRef.current = null
    lastSnapshotSentAtRef.current = Date.now()

    const response = await fetch(`${API_BASE_URL}/api/session/${activeSessionId}/snapshot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
    })

    if (!response.ok) {
      throw new Error('Unable to send snapshot')
    }

    setSnapshotCount((count) => count + 1)
  }, [])

  const startSession = useCallback(async (filename: string) => {
    const response = await fetch(`${API_BASE_URL}/api/session/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename }),
    })

    if (!response.ok) {
      throw new Error('Unable to start session')
    }

    const data = (await response.json()) as StartSessionResponse
    sessionStartTimeRef.current = data.startTime
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    setSessionId(data.sessionId)
    setIsRecording(true)
    setSnapshotCount(0)
  }, [])

  const sendSnapshot = useCallback(
    (content: string, cursorStart: number, cursorEnd: number) => {
      if (!sessionIdRef.current || !isRecordingRef.current) {
        return
      }

      pendingSnapshotRef.current = {
        timestamp: getElapsedMs(),
        content,
        cursorStart,
        cursorEnd,
      }

      const msSinceLastSend = Date.now() - lastSnapshotSentAtRef.current
      if (msSinceLastSend >= SNAPSHOT_INTERVAL_MS) {
        if (snapshotTimerRef.current !== null) {
          window.clearTimeout(snapshotTimerRef.current)
          snapshotTimerRef.current = null
        }

        void flushSnapshot()
        return
      }

      if (snapshotTimerRef.current === null) {
        snapshotTimerRef.current = window.setTimeout(() => {
          snapshotTimerRef.current = null
          void flushSnapshot()
        }, SNAPSHOT_INTERVAL_MS - msSinceLastSend)
      }
    },
    [flushSnapshot, getElapsedMs],
  )

  const endSession = useCallback(async () => {
    const activeSessionId = sessionIdRef.current
    if (!activeSessionId) {
      return null
    }

    if (pendingSnapshotRef.current) {
      await flushSnapshot()
    }

    const response = await fetch(`${API_BASE_URL}/api/session/${activeSessionId}/end`, {
      method: 'POST',
    })

    if (!response.ok) {
      throw new Error('Unable to end session')
    }

    const session = (await response.json()) as Session
    localStorage.removeItem(STORAGE_KEY)
    setIsRecording(false)
    setSessionId(null)
    onSessionEndedRef.current?.(session)

    return session
  }, [flushSnapshot])

  return {
    sessionId,
    isRecording,
    snapshotCount,
    startSession,
    sendSnapshot,
    endSession,
    getElapsedMs,
  }
}

export { API_BASE_URL }
