import { useNavigate } from 'react-router-dom'
import type { RunEvent, Session } from 'codelapse-shared'
import { formatRelativeTime } from './reportFormat'

type RunLogProps = {
  runs: RunEvent[]
  session: Session
}

function getOutputPreview(output: string) {
  const firstLine = output.trim().split(/\r?\n/)[0] ?? ''
  if (!firstLine) {
    return '(no output)'
  }

  return firstLine.length > 120 ? `${firstLine.slice(0, 117)}...` : firstLine
}

export default function RunLog({ runs, session }: RunLogProps) {
  const navigate = useNavigate()

  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-5">
      <div className="mb-5">
        <h2 className="text-lg font-semibold text-white">Run Log</h2>
        <p className="mt-1 text-sm text-slate-400">Execution history with snapshot jump links.</p>
      </div>

      {runs.length === 0 ? (
        <p className="text-sm text-slate-500">No runs recorded.</p>
      ) : (
        <div className="space-y-2">
          {runs.map((run, index) => (
            <div
              key={`${run.timestamp}-${index}`}
              className="grid gap-3 rounded-md border border-slate-800 bg-slate-950/70 p-3 md:grid-cols-[88px_72px_1fr_auto] md:items-center"
            >
              <span
                className={`inline-flex w-fit items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                  run.success
                    ? 'bg-emerald-400/15 text-emerald-300'
                    : 'bg-red-400/15 text-red-300'
                }`}
              >
                {run.success ? 'Pass' : 'Fail'}
              </span>
              <span className="font-mono text-xs text-slate-500">
                {formatRelativeTime(run.timestamp)}
              </span>
              <p className="min-w-0 truncate text-sm text-slate-300">{getOutputPreview(run.output)}</p>
              <button
                type="button"
                onClick={() => navigate(`/?session=${session.id}&jumpTo=${run.timestamp}`)}
                className="inline-flex h-8 items-center justify-center rounded-md border border-slate-700 px-3 text-sm font-medium text-slate-200 hover:bg-slate-800"
              >
                Jump to
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
