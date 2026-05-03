import { spawn } from 'node:child_process'
import cors from 'cors'
import express, { type Request, type Response } from 'express'
import { v4 as uuidv4 } from 'uuid'
import type {
  RunEvent,
  Session,
  SessionEvent,
  SessionEventType,
  Snapshot,
} from 'codelapse-shared'

type RunCodeRequest = {
  code: string
  sessionId?: string
}

type RunCodeResponse = {
  output: string
  success: boolean
  durationMs: number
}

type StartSessionRequest = {
  filename: string
}

type StartSessionResponse = {
  sessionId: string
  startTime: number
}

type OkResponse = {
  ok: true
}

type ErrorResponse = {
  error: string
}

type ActivityBucket = {
  bucketIndex: number
  startMs: number
  endMs: number
  snapshotCount: number
  dominantEvent: SessionEventType | 'typing'
  linesAdded: number
  linesRemoved: number
}

type LineHeatmapItem = {
  lineNumber: number
  content: string
  editCount: number
  heatLevel: 0 | 1 | 2 | 3 | 4
}

type ReportData = {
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

const app = express()
const port = Number(process.env.PORT ?? 3001)
const sessions = new Map<string, Session>()

const RUN_TIMEOUT_MS = 5000
const ACTIVITY_BUCKET_COUNT = 24

const vmRunnerSource = `
  import vm from 'vm'
  import { inspect } from 'node:util'

  let payload = ''
  process.stdin.setEncoding('utf8')
  process.stdin.on('data', (chunk) => {
    payload += chunk
  })
  process.stdin.on('end', () => {
    const output = []
    const writeResult = (result) => {
      process.stdout.write(JSON.stringify(result))
    }

    try {
      const { code } = JSON.parse(payload)
      const sandbox = {
        console: {
          log: (...args) => {
            output.push(args.map((arg) => (
              typeof arg === 'string' ? arg : inspect(arg, { depth: 4 })
            )).join(' '))
          },
        },
      }

      vm.runInNewContext(code, sandbox, { timeout: ${RUN_TIMEOUT_MS} })
      writeResult({ output: output.join('\\n'), success: true })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (message) {
        output.push(message)
      }
      writeResult({ output: output.join('\\n'), success: false })
    }
  })
`

app.use(cors())
app.use(express.json())

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function getSessionOr404(
  id: string,
  res: Response<ErrorResponse>,
): Session | undefined {
  const session = sessions.get(id)
  if (!session) {
    res.status(404).json({ error: 'Session not found' })
    return undefined
  }
  return session
}

function splitLines(content: string): string[] {
  return content.length === 0 ? [] : content.split(/\r?\n/)
}

function countLineChanges(previousContent: string, nextContent: string) {
  const previousLines = splitLines(previousContent)
  const nextLines = splitLines(nextContent)

  return {
    linesAdded: Math.max(0, nextLines.length - previousLines.length),
    linesRemoved: Math.max(0, previousLines.length - nextLines.length),
  }
}

function getSessionDurationMs(session: Session): number {
  if (session.endTime !== undefined) {
    return Math.max(0, session.endTime - session.startTime)
  }

  const latestSnapshotTime = session.snapshots.at(-1)?.timestamp ?? 0
  const latestRunTime = session.runs.at(-1)?.timestamp ?? 0
  const latestEventTime = session.events.at(-1)?.timestamp ?? 0

  return Math.max(latestSnapshotTime, latestRunTime, latestEventTime)
}

function getDominantEvent(events: SessionEvent[]): SessionEventType | 'typing' {
  if (events.length === 0) {
    return 'typing'
  }

  const eventCounts = new Map<SessionEventType, number>()
  for (const event of events) {
    eventCounts.set(event.type, (eventCounts.get(event.type) ?? 0) + 1)
  }

  let dominantEvent: SessionEventType = events[0].type
  let dominantCount = 0
  for (const [eventType, count] of eventCounts.entries()) {
    if (count > dominantCount) {
      dominantEvent = eventType
      dominantCount = count
    }
  }

  return dominantEvent
}

function buildActivityBuckets(session: Session, durationMs: number): ActivityBucket[] {
  const bucketSizeMs = durationMs > 0 ? durationMs / ACTIVITY_BUCKET_COUNT : 1

  return Array.from({ length: ACTIVITY_BUCKET_COUNT }, (_, bucketIndex) => {
    const startMs = bucketIndex * bucketSizeMs
    const endMs =
      bucketIndex === ACTIVITY_BUCKET_COUNT - 1
        ? durationMs
        : (bucketIndex + 1) * bucketSizeMs

    const snapshots = session.snapshots.filter((snapshot) => {
      const isLastBucket = bucketIndex === ACTIVITY_BUCKET_COUNT - 1
      return snapshot.timestamp >= startMs && (snapshot.timestamp < endMs || isLastBucket)
    })

    const events = session.events.filter((event) => {
      const isLastBucket = bucketIndex === ACTIVITY_BUCKET_COUNT - 1
      return event.timestamp >= startMs && (event.timestamp < endMs || isLastBucket)
    })

    let linesAdded = 0
    let linesRemoved = 0

    for (const snapshot of snapshots) {
      const snapshotIndex = session.snapshots.indexOf(snapshot)
      const previousSnapshot = snapshotIndex > 0 ? session.snapshots[snapshotIndex - 1] : undefined
      const changes = countLineChanges(previousSnapshot?.content ?? '', snapshot.content)
      linesAdded += changes.linesAdded
      linesRemoved += changes.linesRemoved
    }

    return {
      bucketIndex,
      startMs,
      endMs,
      snapshotCount: snapshots.length,
      dominantEvent: getDominantEvent(events),
      linesAdded,
      linesRemoved,
    }
  })
}

function buildLineHeatmap(session: Session): LineHeatmapItem[] {
  const finalSnapshot = session.snapshots.at(-1)
  if (!finalSnapshot) {
    return []
  }

  const finalLines = splitLines(finalSnapshot.content)
  const editCounts = finalLines.map((finalLine, lineIndex) => (
    session.snapshots.reduce((count, snapshot) => {
      const snapshotLine = splitLines(snapshot.content)[lineIndex] ?? ''
      return count + (snapshotLine !== finalLine ? 1 : 0)
    }, 0)
  ))

  const maxEditCount = Math.max(0, ...editCounts)

  return finalLines.map((content, lineIndex) => ({
    lineNumber: lineIndex + 1,
    content,
    editCount: editCounts[lineIndex],
    heatLevel: getHeatLevel(editCounts[lineIndex], maxEditCount),
  }))
}

function getHeatLevel(editCount: number, maxEditCount: number): 0 | 1 | 2 | 3 | 4 {
  if (editCount === 0 || maxEditCount === 0) {
    return 0
  }

  return Math.min(4, Math.max(1, Math.ceil((editCount / maxEditCount) * 4))) as
    | 1
    | 2
    | 3
    | 4
}

function buildReport(session: Session): ReportData {
  const durationMs = getSessionDurationMs(session)
  const finalLines = splitLines(session.snapshots.at(-1)?.content ?? '')

  let totalKeystrokes = 0
  let grossLines = 0

  for (const [snapshotIndex, snapshot] of session.snapshots.entries()) {
    const previousContent = session.snapshots[snapshotIndex - 1]?.content ?? ''
    totalKeystrokes += Math.abs(snapshot.content.length - previousContent.length)
    grossLines = Math.max(grossLines, splitLines(snapshot.content).length)
  }

  return {
    session,
    metrics: {
      durationMs,
      totalKeystrokes,
      totalRuns: session.runs.length,
      runsPass: session.runs.filter((run) => run.success).length,
      runsFail: session.runs.filter((run) => !run.success).length,
      netLines: finalLines.length,
      grossLines,
    },
    activityBuckets: buildActivityBuckets(session, durationMs),
    lineHeatmap: buildLineHeatmap(session),
  }
}

function runCodeInChildProcess(code: string): Promise<RunCodeResponse> {
  const startedAt = Date.now()

  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', vmRunnerSource], {
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    let stdout = ''
    let stderr = ''
    let settled = false

    const finish = (result: Omit<RunCodeResponse, 'durationMs'>) => {
      if (settled) {
        return
      }

      settled = true
      clearTimeout(timeout)
      resolve({
        ...result,
        durationMs: Date.now() - startedAt,
      })
    }

    const timeout = setTimeout(() => {
      child.kill('SIGKILL')
      finish({
        output: 'Execution timed out after 5 seconds',
        success: false,
      })
    }, RUN_TIMEOUT_MS)

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString()
    })

    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })

    child.on('error', (error) => {
      finish({
        output: error.message,
        success: false,
      })
    })

    child.on('close', () => {
      if (settled) {
        return
      }

      try {
        const result = JSON.parse(stdout) as Omit<RunCodeResponse, 'durationMs'>
        finish(result)
      } catch {
        finish({
          output: stderr.trim() || 'Unable to read execution result',
          success: false,
        })
      }
    })

    child.stdin.end(JSON.stringify({ code }))
  })
}

app.get('/api/sessions', (_req: Request, res: Response<Session[]>) => {
  res.json(Array.from(sessions.values()))
})

app.post(
  '/api/run',
  async (
    req: Request<Record<string, never>, RunCodeResponse | ErrorResponse, RunCodeRequest>,
    res: Response<RunCodeResponse | ErrorResponse>,
  ) => {
    if (!isRecord(req.body) || typeof req.body.code !== 'string') {
      res.status(400).json({ error: 'Body must include code as a string' })
      return
    }

    const result = await runCodeInChildProcess(req.body.code)
    res.json(result)
  },
)

app.post(
  '/api/session/start',
  (
    req: Request<Record<string, never>, StartSessionResponse | ErrorResponse, StartSessionRequest>,
    res: Response<StartSessionResponse | ErrorResponse>,
  ) => {
    if (!isRecord(req.body) || typeof req.body.filename !== 'string') {
      res.status(400).json({ error: 'Body must include filename as a string' })
      return
    }

    const sessionId = uuidv4()
    const startTime = Date.now()
    const session: Session = {
      id: sessionId,
      filename: req.body.filename,
      startTime,
      snapshots: [],
      runs: [],
      events: [{ type: 'start', timestamp: 0 }],
    }

    sessions.set(sessionId, session)
    res.json({ sessionId, startTime })
  },
)

app.post(
  '/api/session/:id/snapshot',
  (
    req: Request<{ id: string }, OkResponse | ErrorResponse, Snapshot>,
    res: Response<OkResponse | ErrorResponse>,
  ) => {
    const session = getSessionOr404(req.params.id, res)
    if (!session) {
      return
    }

    const snapshot = req.body
    if (
      !isRecord(snapshot) ||
      typeof snapshot.timestamp !== 'number' ||
      typeof snapshot.content !== 'string' ||
      typeof snapshot.cursorStart !== 'number' ||
      typeof snapshot.cursorEnd !== 'number'
    ) {
      res.status(400).json({ error: 'Body must be a Snapshot' })
      return
    }

    const previousSnapshot = session.snapshots.at(-1)
    if (previousSnapshot) {
      if (snapshot.timestamp - previousSnapshot.timestamp > 10000) {
        session.events.push({ type: 'idle', timestamp: snapshot.timestamp })
      }

      if (previousSnapshot.content.length - snapshot.content.length > 50) {
        session.events.push({ type: 'large-delete', timestamp: snapshot.timestamp })
      }
    }

    session.snapshots.push(snapshot)
    res.json({ ok: true })
  },
)

app.post(
  '/api/session/:id/run',
  (
    req: Request<{ id: string }, OkResponse | ErrorResponse, RunEvent>,
    res: Response<OkResponse | ErrorResponse>,
  ) => {
    const session = getSessionOr404(req.params.id, res)
    if (!session) {
      return
    }

    const run = req.body
    if (
      !isRecord(run) ||
      typeof run.timestamp !== 'number' ||
      typeof run.code !== 'string' ||
      typeof run.output !== 'string' ||
      typeof run.success !== 'boolean' ||
      typeof run.durationMs !== 'number'
    ) {
      res.status(400).json({ error: 'Body must be a RunEvent' })
      return
    }

    session.runs.push(run)
    session.events.push({
      type: run.success ? 'run-pass' : 'run-fail',
      timestamp: run.timestamp,
    })
    res.json({ ok: true })
  },
)

app.post(
  '/api/session/:id/end',
  (req: Request<{ id: string }>, res: Response<Session | ErrorResponse>) => {
    const session = getSessionOr404(req.params.id, res)
    if (!session) {
      return
    }

    const endTime = Date.now()
    session.endTime = endTime
    session.events.push({
      type: 'end',
      timestamp: endTime - session.startTime,
    })

    res.json(session)
  },
)

app.get(
  '/api/session/:id',
  (req: Request<{ id: string }>, res: Response<Session | ErrorResponse>) => {
    const session = getSessionOr404(req.params.id, res)
    if (!session) {
      return
    }

    res.json(session)
  },
)

app.get(
  '/api/session/:id/report',
  (req: Request<{ id: string }>, res: Response<ReportData | ErrorResponse>) => {
    const session = getSessionOr404(req.params.id, res)
    if (!session) {
      return
    }

    res.json(buildReport(session))
  },
)

app.listen(port, () => {
  console.log(`Codelapse server listening on port ${port}`)
})
