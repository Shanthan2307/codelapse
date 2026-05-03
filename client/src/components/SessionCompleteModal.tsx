import { Download, FileChartColumn, X } from 'lucide-react'
import type { Session } from 'codelapse-shared'
import { useDownloadReport } from '../hooks/useDownloadReport'

type SessionCompleteModalProps = {
  session: Session
  onClose: () => void
  onViewReport: () => void
}

function formatDuration(durationMs: number) {
  const totalSeconds = Math.max(0, Math.round(durationMs / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  if (minutes === 0) {
    return `${seconds}s`
  }

  return `${minutes}m ${seconds}s`
}

export default function SessionCompleteModal({
  session,
  onClose,
  onViewReport,
}: SessionCompleteModalProps) {
  const downloadReport = useDownloadReport()
  const durationMs = (session.endTime ?? Date.now()) - session.startTime

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 px-4">
      <div className="w-full max-w-md rounded-lg border border-slate-700 bg-slate-950 text-slate-100 shadow-2xl">
        <div className="flex h-12 items-center justify-between border-b border-slate-800 px-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <FileChartColumn className="h-4 w-4 text-cyan-300" />
            Session complete
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          <div>
            <p className="text-sm text-slate-400">{session.filename}</p>
            <h2 className="mt-1 text-xl font-semibold text-white">Recording saved</h2>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-md border border-slate-800 bg-slate-900/70 p-3">
              <p className="text-xs text-slate-500">Duration</p>
              <p className="mt-1 text-lg font-semibold">{formatDuration(durationMs)}</p>
            </div>
            <div className="rounded-md border border-slate-800 bg-slate-900/70 p-3">
              <p className="text-xs text-slate-500">Snapshots</p>
              <p className="mt-1 text-lg font-semibold">{session.snapshots.length}</p>
            </div>
            <div className="rounded-md border border-slate-800 bg-slate-900/70 p-3">
              <p className="text-xs text-slate-500">Runs</p>
              <p className="mt-1 text-lg font-semibold">{session.runs.length}</p>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => void downloadReport(session.id)}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-700 px-3 text-sm font-medium text-slate-200 hover:bg-slate-800"
            >
              <Download className="h-4 w-4" />
              Download Report
            </button>
            <button
              type="button"
              onClick={onViewReport}
              className="inline-flex h-9 items-center gap-2 rounded-md bg-cyan-400 px-3 text-sm font-semibold text-slate-950 hover:bg-cyan-300"
            >
              View Report
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
