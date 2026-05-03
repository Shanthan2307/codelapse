import { LoaderCircle } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import ActivityChart from '../components/report/ActivityChart'
import EventTimeline from '../components/report/EventTimeline'
import LineHeatmap from '../components/report/LineHeatmap'
import MetricsRow from '../components/report/MetricsRow'
import ReportHeader from '../components/report/ReportHeader'
import RunLog from '../components/report/RunLog'
import { useDownloadReport } from '../hooks/useDownloadReport'
import { API_BASE_URL } from '../hooks/useSessionRecorder'
import type { ReportData } from '../types/report'

export default function ReportPage() {
  const { id } = useParams()
  const downloadReport = useDownloadReport()
  const [report, setReport] = useState<ReportData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) {
      setError('Missing session id')
      setIsLoading(false)
      return
    }

    const controller = new AbortController()

    async function loadReport() {
      setIsLoading(true)
      setError(null)

      try {
        const response = await fetch(`${API_BASE_URL}/api/session/${id}/report`, {
          signal: controller.signal,
        })

        if (!response.ok) {
          throw new Error('Unable to load report')
        }

        setReport((await response.json()) as ReportData)
      } catch (caughtError) {
        if (caughtError instanceof DOMException && caughtError.name === 'AbortError') {
          return
        }

        setError(caughtError instanceof Error ? caughtError.message : 'Unable to load report')
      } finally {
        setIsLoading(false)
      }
    }

    void loadReport()

    return () => controller.abort()
  }, [id])

  const handleDownloadReport = useCallback(() => {
    if (!report) {
      return
    }

    void downloadReport(report.session.id)
  }, [downloadReport, report])

  if (isLoading) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-950 text-slate-100">
        <div className="flex items-center gap-3 text-sm text-slate-400">
          <LoaderCircle className="h-5 w-5 animate-spin text-cyan-300" />
          Loading report
        </div>
      </main>
    )
  }

  if (error || !report) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-950 px-6 text-slate-100">
        <div className="max-w-md rounded-lg border border-slate-800 bg-slate-900 p-6 text-center">
          <h1 className="text-xl font-semibold">Report unavailable</h1>
          <p className="mt-2 text-sm text-slate-400">{error ?? 'No report data returned.'}</p>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <ReportHeader
          session={report.session}
          durationMs={report.metrics.durationMs}
          onDownloadReport={handleDownloadReport}
        />
        <MetricsRow metrics={report.metrics} />
        <ActivityChart
          activityBuckets={report.activityBuckets}
          snapshots={report.session.snapshots}
          startTime={report.session.startTime}
        />
        <EventTimeline events={report.session.events} />
        <LineHeatmap lineHeatmap={report.lineHeatmap} />
        <RunLog runs={report.session.runs} session={report.session} />
      </div>
    </main>
  )
}
