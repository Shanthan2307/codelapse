import { format } from 'date-fns'
import { ArrowLeft, Download } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Session } from 'codelapse-shared'
import { formatDuration } from './reportFormat'

type ReportHeaderProps = {
  session: Session
  durationMs: number
  onDownloadReport: () => void
}

export default function ReportHeader({
  session,
  durationMs,
  onDownloadReport,
}: ReportHeaderProps) {
  return (
    <header className="flex flex-col gap-6 border-b border-slate-800 pb-6 lg:flex-row lg:items-start lg:justify-between">
      <div>
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-cyan-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to editor
        </Link>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white">
          Session Report
        </h1>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-400">
          <span className="font-medium text-slate-200">{session.filename}</span>
          <span>{format(new Date(session.startTime), 'MMM d, yyyy · h:mm a')}</span>
          <span>{formatDuration(durationMs)}</span>
        </div>
      </div>

      <button
        type="button"
        onClick={onDownloadReport}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-cyan-400 px-4 text-sm font-semibold text-slate-950 hover:bg-cyan-300 lg:mt-8"
      >
        <Download className="h-4 w-4" />
        Download Report
      </button>
    </header>
  )
}
