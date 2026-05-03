import type { LineHeatmapItem } from '../../types/report'

type LineHeatmapProps = {
  lineHeatmap: LineHeatmapItem[]
}

const heatLevelClass: Record<LineHeatmapItem['heatLevel'], string> = {
  0: 'bg-transparent text-slate-100',
  1: 'bg-blue-50 text-slate-950',
  2: 'bg-blue-100 text-slate-950',
  3: 'bg-amber-100 text-slate-950',
  4: 'bg-red-100 text-slate-950',
}

export default function LineHeatmap({ lineHeatmap }: LineHeatmapProps) {
  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-5">
      <div className="mb-5">
        <h2 className="text-lg font-semibold text-white">Line Edit Heatmap</h2>
        <p className="mt-1 text-sm text-slate-400">Final code lines shaded by edit activity.</p>
      </div>

      {lineHeatmap.length === 0 ? (
        <p className="text-sm text-slate-500">No line data available.</p>
      ) : (
        <div className="overflow-hidden rounded-md border border-slate-800 bg-slate-950 font-mono text-sm">
          {lineHeatmap.map((line) => (
            <div
              key={line.lineNumber}
              className={`grid grid-cols-[56px_1fr_72px] items-center gap-3 px-3 py-1.5 transition outline-none hover:ring-2 hover:ring-cyan-300/70 ${heatLevelClass[line.heatLevel]}`}
            >
              <span className="text-right text-xs text-slate-500">{line.lineNumber}</span>
              <code className="min-w-0 overflow-x-auto whitespace-pre bg-transparent p-0">
                {line.content || ' '}
              </code>
              <span className="justify-self-end rounded-full border border-slate-400/40 px-2 py-0.5 text-xs">
                {line.editCount}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
