import type { ReportData } from '../../types/report'
import MetricCard from './MetricCard'
import { formatDuration } from './reportFormat'

type MetricsRowProps = {
  metrics: ReportData['metrics']
}

export default function MetricsRow({ metrics }: MetricsRowProps) {
  return (
    <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <MetricCard
        label="Duration"
        value={formatDuration(metrics.durationMs)}
        subLabel="Total recorded time"
      />
      <MetricCard
        label="Keystrokes"
        value={metrics.totalKeystrokes.toLocaleString()}
        subLabel="Estimated edit volume"
      />
      <MetricCard
        label="Runs"
        value={metrics.totalRuns.toLocaleString()}
        subLabel={`${metrics.runsPass} passed · ${metrics.runsFail} failed`}
      />
      <MetricCard
        label="Net lines written"
        value={metrics.netLines.toLocaleString()}
        subLabel={`${metrics.grossLines} gross lines seen`}
      />
    </section>
  )
}
