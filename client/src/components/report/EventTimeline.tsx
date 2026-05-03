import type { SessionEvent, SessionEventType } from 'codelapse-shared'
import { formatEventLabel, formatRelativeTime } from './reportFormat'

type EventTimelineProps = {
  events: SessionEvent[]
}

const dotColor: Record<SessionEventType, string> = {
  start: 'bg-blue-400',
  end: 'bg-purple-400',
  'run-pass': 'bg-emerald-400',
  'run-fail': 'bg-red-400',
  idle: 'bg-amber-400',
  'large-delete': 'bg-orange-400',
}

export default function EventTimeline({ events }: EventTimelineProps) {
  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-5">
      <div className="mb-5">
        <h2 className="text-lg font-semibold text-white">Key Moments Timeline</h2>
        <p className="mt-1 text-sm text-slate-400">Detected session events and run results.</p>
      </div>

      {events.length === 0 ? (
        <p className="text-sm text-slate-500">No events recorded.</p>
      ) : (
        <ol className="space-y-3">
          {events.map((event, index) => (
            <li
              key={`${event.type}-${event.timestamp}-${index}`}
              className="grid grid-cols-[16px_56px_1fr] items-start gap-3"
            >
              <span className={`mt-1.5 h-2.5 w-2.5 rounded-full ${dotColor[event.type]}`} />
              <span className="font-mono text-xs text-slate-500">
                {formatRelativeTime(event.timestamp)}
              </span>
              <div>
                <p className="text-sm font-medium text-slate-100">{formatEventLabel(event.type)}</p>
                {event.detail ? <p className="mt-0.5 text-sm text-slate-400">{event.detail}</p> : null}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
