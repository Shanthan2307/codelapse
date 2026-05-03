type MetricCardProps = {
  label: string
  value: string
  subLabel: string
}

export default function MetricCard({ label, value, subLabel }: MetricCardProps) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-500">{label}</p>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-white">{value}</p>
      <p className="mt-1 text-sm text-slate-400">{subLabel}</p>
    </div>
  )
}
