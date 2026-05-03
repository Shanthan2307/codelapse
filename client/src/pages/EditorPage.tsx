import Editor, { type OnMount } from '@monaco-editor/react'
import { format } from 'date-fns'
import {
  Braces,
  ChevronDown,
  ChevronUp,
  Circle,
  LoaderCircle,
  Play,
  Square,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { RunEvent, Session, Snapshot } from 'codelapse-shared'
import SessionCompleteModal from '../components/SessionCompleteModal'
import { API_BASE_URL, useSessionRecorder } from '../hooks/useSessionRecorder'

type RunCodeResponse = {
  output: string
  success: boolean
  durationMs: number
}

type OutputEntry = {
  id: string
  timestamp: Date
  output: string
  success: boolean
}

type SnapshotViewState = {
  snapshot: Snapshot
  previousContent: string
}

const DEFAULT_CODE = `function greet(name) {
  console.log(\`Hello, \${name}!\`)
}

greet('Codelapse')
`

function getSelectionOffsets(editor: Parameters<OnMount>[0]) {
  const model = editor.getModel()
  const selection = editor.getSelection()

  if (!model || !selection) {
    return { cursorStart: 0, cursorEnd: 0 }
  }

  const cursorStart = model.getOffsetAt(selection.getStartPosition())
  const cursorEnd = model.getOffsetAt(selection.getEndPosition())

  return {
    cursorStart: Math.min(cursorStart, cursorEnd),
    cursorEnd: Math.max(cursorStart, cursorEnd),
  }
}

function formatSnapshotTimestamp(timestamp: number) {
  const totalSeconds = Math.max(0, Math.floor(timestamp / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  return `${minutes}m ${seconds}s`
}

export default function EditorPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null)
  const isRestoringRef = useRef(false)
  const pendingRestoreRef = useRef<Snapshot | null>(null)
  const lastLiveContentRef = useRef(DEFAULT_CODE)
  const [filename, setFilename] = useState('scratch.js')
  const [code, setCode] = useState(DEFAULT_CODE)
  const [snapshotView, setSnapshotView] = useState<SnapshotViewState | null>(null)
  const [lineNumber, setLineNumber] = useState(1)
  const [columnNumber, setColumnNumber] = useState(1)
  const [isRunning, setIsRunning] = useState(false)
  const [isOutputOpen, setIsOutputOpen] = useState(false)
  const [outputEntries, setOutputEntries] = useState<OutputEntry[]>([])
  const [completedSession, setCompletedSession] = useState<Session | null>(null)
  const [sessionError, setSessionError] = useState<string | null>(null)

  const handleSessionEnded = useCallback((session: Session) => {
    setCompletedSession(session)
  }, [])

  const {
    sessionId,
    isRecording,
    snapshotCount,
    startSession,
    sendSnapshot,
    endSession,
    getElapsedMs,
  } = useSessionRecorder({ onSessionEnded: handleSessionEnded })

  const applyRestoredSnapshot = useCallback((snapshot: Snapshot) => {
    isRestoringRef.current = true
    setCode(snapshot.content)

    window.setTimeout(() => {
      const editor = editorRef.current
      const model = editor?.getModel()

      if (editor && model) {
        const startPosition = model.getPositionAt(snapshot.cursorStart)

        editor.setSelection({
          startLineNumber: startPosition.lineNumber,
          startColumn: startPosition.column,
          endLineNumber: startPosition.lineNumber,
          endColumn: startPosition.column,
        })
        editor.revealPositionInCenter(startPosition)
        setLineNumber(startPosition.lineNumber)
        setColumnNumber(startPosition.column)
      }

      isRestoringRef.current = false
    }, 0)
  }, [])

  useEffect(() => {
    const restoreSessionId = searchParams.get('session')
    const jumpToParam = searchParams.get('jumpTo')

    if (!restoreSessionId || !jumpToParam) {
      return
    }

    const jumpTo = Number(jumpToParam)
    if (!Number.isFinite(jumpTo)) {
      return
    }

    const controller = new AbortController()

    async function restoreSnapshot() {
      try {
        const response = await fetch(`${API_BASE_URL}/api/session/${restoreSessionId}`, {
          signal: controller.signal,
        })

        if (!response.ok) {
          throw new Error('Unable to restore snapshot')
        }

        const session = (await response.json()) as Session
        const nearestSnapshot = session.snapshots.reduce<Snapshot | null>((nearest, snapshot) => {
          if (!nearest) {
            return snapshot
          }

          return Math.abs(snapshot.timestamp - jumpTo) < Math.abs(nearest.timestamp - jumpTo)
            ? snapshot
            : nearest
        }, null)

        const snapshot = nearestSnapshot ?? session.snapshots.at(-1)
        if (!snapshot) {
          return
        }

        setFilename(session.filename)
        setSnapshotView({
          snapshot,
          previousContent: lastLiveContentRef.current,
        })
        pendingRestoreRef.current = editorRef.current ? null : snapshot
        applyRestoredSnapshot(snapshot)
        setSearchParams({}, { replace: true })
      } catch (caughtError) {
        if (caughtError instanceof DOMException && caughtError.name === 'AbortError') {
          return
        }

        setSessionError(
          caughtError instanceof Error ? caughtError.message : 'Unable to restore snapshot',
        )
      }
    }

    void restoreSnapshot()

    return () => controller.abort()
  }, [applyRestoredSnapshot, searchParams, setSearchParams])

  const handleEditorMount: OnMount = useCallback((editor) => {
    editorRef.current = editor
    editor.updateOptions({
      detectIndentation: false,
      insertSpaces: true,
      tabSize: 2,
    })

    const position = editor.getPosition()
    if (position) {
      setLineNumber(position.lineNumber)
      setColumnNumber(position.column)
    }

    editor.onDidChangeCursorPosition((event) => {
      setLineNumber(event.position.lineNumber)
      setColumnNumber(event.position.column)
    })

    if (pendingRestoreRef.current) {
      applyRestoredSnapshot(pendingRestoreRef.current)
      pendingRestoreRef.current = null
    }
  }, [applyRestoredSnapshot])

  const handleEditorChange = useCallback(
    (value?: string) => {
      const nextCode = value ?? ''
      setCode(nextCode)

      if (isRestoringRef.current) {
        return
      }

      if (snapshotView) {
        return
      }

      lastLiveContentRef.current = nextCode

      const editor = editorRef.current
      if (!editor) {
        return
      }

      const { cursorStart, cursorEnd } = getSelectionOffsets(editor)
      sendSnapshot(nextCode, cursorStart, cursorEnd)
    },
    [sendSnapshot, snapshotView],
  )

  const handleStartSession = useCallback(async () => {
    setSessionError(null)

    try {
      await startSession(filename.trim() || 'untitled.js')
    } catch (error) {
      setSessionError(error instanceof Error ? error.message : 'Unable to start session')
    }
  }, [filename, startSession])

  const handleEndSession = useCallback(async () => {
    setSessionError(null)

    try {
      await endSession()
    } catch (error) {
      setSessionError(error instanceof Error ? error.message : 'Unable to end session')
    }
  }, [endSession])

  const recordRun = useCallback(
    async (runEvent: RunEvent) => {
      if (!sessionId) {
        return
      }

      const response = await fetch(`${API_BASE_URL}/api/session/${sessionId}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(runEvent),
      })

      if (!response.ok) {
        throw new Error('Unable to record run')
      }
    },
    [sessionId],
  )

  const handleRun = useCallback(async () => {
    setIsRunning(true)
    setIsOutputOpen(true)
    setSessionError(null)

    try {
      const response = await fetch(`${API_BASE_URL}/api/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, sessionId: sessionId ?? undefined }),
      })

      if (!response.ok) {
        throw new Error('Unable to run code')
      }

      const result = (await response.json()) as RunCodeResponse
      const output = result.output || '(no output)'

      setOutputEntries((entries) => [
        ...entries,
        {
          id: crypto.randomUUID(),
          timestamp: new Date(),
          output,
          success: result.success,
        },
      ])

      if (isRecording && sessionId) {
        await recordRun({
          timestamp: getElapsedMs(),
          code,
          output: result.output,
          success: result.success,
          durationMs: result.durationMs,
        })
      }
    } catch (error) {
      const output = error instanceof Error ? error.message : 'Unable to run code'
      setOutputEntries((entries) => [
        ...entries,
        {
          id: crypto.randomUUID(),
          timestamp: new Date(),
          output,
          success: false,
        },
      ])
    } finally {
      setIsRunning(false)
    }
  }, [code, getElapsedMs, isRecording, recordRun, sessionId])

  const handleViewReport = useCallback(() => {
    if (!completedSession) {
      return
    }

    navigate(`/report/${completedSession.id}`)
  }, [completedSession, navigate])

  const handleExitSnapshotView = useCallback(() => {
    if (!snapshotView) {
      return
    }

    isRestoringRef.current = true
    lastLiveContentRef.current = snapshotView.previousContent
    setCode(snapshotView.previousContent)
    setSnapshotView(null)

    window.setTimeout(() => {
      isRestoringRef.current = false
    }, 0)
  }, [snapshotView])

  const charCount = code.length

  return (
    <main className="flex h-screen min-h-0 flex-col overflow-hidden bg-[#101116] text-slate-100">
      <header className="grid h-12 shrink-0 grid-cols-[1fr_minmax(180px,360px)_1fr] items-center gap-3 border-b border-slate-800 bg-[#161820] px-3">
        <div className="flex items-center gap-2">
          <div className="grid h-8 w-8 place-items-center rounded-md bg-cyan-400 text-slate-950">
            <Braces className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-wide text-white">Codelapse</span>
        </div>

        <input
          value={filename}
          onChange={(event) => setFilename(event.target.value)}
          className="h-8 rounded-md border border-slate-700 bg-slate-950 px-3 text-center text-sm text-slate-100 outline-none transition focus:border-cyan-400"
          aria-label="Filename"
        />

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={isRecording ? handleEndSession : handleStartSession}
            className="inline-flex h-8 items-center gap-2 rounded-md border border-slate-700 px-3 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            {isRecording ? <Square className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
            {isRecording ? 'End Session' : 'Start Session'}
          </button>
          <button
            type="button"
            onClick={handleRun}
            disabled={isRunning}
            className="inline-flex h-8 items-center gap-2 rounded-md bg-cyan-400 px-3 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isRunning ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
            Run
          </button>
        </div>
      </header>

      {sessionError ? (
        <div className="shrink-0 border-b border-red-950 bg-red-950/50 px-3 py-2 text-sm text-red-200">
          {sessionError}
        </div>
      ) : null}

      {snapshotView ? (
        <div className="flex shrink-0 items-center justify-between border-b border-cyan-900/60 bg-cyan-950/60 px-3 py-2 text-sm text-cyan-100">
          <span>Viewing snapshot at {formatSnapshotTimestamp(snapshotView.snapshot.timestamp)}</span>
          <button
            type="button"
            onClick={handleExitSnapshotView}
            className="h-7 rounded-md border border-cyan-700 px-2 text-xs font-medium hover:bg-cyan-900"
          >
            Exit snapshot view
          </button>
        </div>
      ) : null}

      <section className="relative min-h-0 flex-1">
        <Editor
          height="100%"
          defaultLanguage="javascript"
          language="javascript"
          theme="vs-dark"
          value={code}
          onChange={handleEditorChange}
          onMount={handleEditorMount}
          options={{
            automaticLayout: true,
            fontFamily: 'JetBrains Mono, Fira Code, ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 14,
            minimap: { enabled: false },
            padding: { top: 14, bottom: 14 },
            readOnly: Boolean(snapshotView),
            scrollBeyondLastLine: false,
            tabSize: 2,
            insertSpaces: true,
          }}
        />

        <aside
          className="absolute inset-x-0 bottom-0 overflow-hidden border-t border-slate-800 bg-[#0c0d12] shadow-2xl transition-[height] duration-200 ease-out"
          style={{ height: isOutputOpen ? 220 : 0 }}
          aria-label="Output drawer"
        >
          <div className="flex h-9 items-center justify-between border-b border-slate-800 px-3">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
              Output
            </div>
            <button
              type="button"
              onClick={() => setIsOutputOpen(false)}
              className="grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              aria-label="Collapse output"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>

          <div className="h-[181px] overflow-auto px-3 py-2 font-mono text-xs">
            {outputEntries.length === 0 ? (
              <p className="text-slate-500">No runs yet.</p>
            ) : (
              <div className="space-y-3">
                {outputEntries.map((entry) => (
                  <div key={entry.id}>
                    <div className="mb-1 flex items-center gap-2 text-[11px] text-slate-500">
                      <span>{format(entry.timestamp, 'HH:mm:ss')}</span>
                      <span className={entry.success ? 'text-emerald-300' : 'text-red-300'}>
                        {entry.success ? 'success' : 'failed'}
                      </span>
                    </div>
                    <pre className="whitespace-pre-wrap text-slate-200">{entry.output}</pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {!isOutputOpen && outputEntries.length > 0 ? (
          <button
            type="button"
            onClick={() => setIsOutputOpen(true)}
            className="absolute bottom-3 right-3 inline-flex h-8 items-center gap-2 rounded-md border border-slate-700 bg-slate-950 px-3 text-xs font-medium text-slate-300 shadow-xl hover:bg-slate-900"
          >
            <ChevronUp className="h-4 w-4" />
            Output
          </button>
        ) : null}
      </section>

      <footer className="flex h-7 shrink-0 items-center justify-between border-t border-slate-800 bg-[#161820] px-3 text-xs text-slate-400">
        <div>
          Ln {lineNumber}, Col {columnNumber}
        </div>
        <div>{charCount} chars</div>
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${isRecording ? 'bg-red-400' : 'bg-slate-600'}`}
          />
          {isRecording ? `Recording ${snapshotCount} snapshots` : 'No active session'}
        </div>
      </footer>

      {completedSession ? (
        <SessionCompleteModal
          session={completedSession}
          onClose={() => setCompletedSession(null)}
          onViewReport={handleViewReport}
        />
      ) : null}
    </main>
  )
}
