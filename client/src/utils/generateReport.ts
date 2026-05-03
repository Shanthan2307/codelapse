import type { Session, SessionEventType } from 'codelapse-shared'
import type { ActivityBucket, LineHeatmapItem, ReportData } from '../types/report'

declare global {
  interface Window {
    __SESSION__?: {
      session: Session
      reportData: ReportData
    }
  }
}

function escapeHtml(value: unknown) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function escapeScriptJson(value: unknown) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

function formatDuration(durationMs: number) {
  const totalSeconds = Math.max(0, Math.round(durationMs / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  if (minutes === 0) {
    return `${seconds}s`
  }

  return `${minutes}m ${seconds.toString().padStart(2, '0')}s`
}

function formatRelativeTime(timestamp: number) {
  const totalSeconds = Math.max(0, Math.floor(timestamp / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

function formatEventLabel(eventType: SessionEventType | 'typing') {
  const labels: Record<SessionEventType | 'typing', string> = {
    start: 'Session started',
    end: 'Session ended',
    'run-pass': 'Run passed',
    'run-fail': 'Run failed',
    idle: 'Idle gap',
    'large-delete': 'Large delete',
    typing: 'Typing',
  }

  return labels[eventType]
}

function activityColor(eventType: ActivityBucket['dominantEvent']) {
  const colors: Record<ActivityBucket['dominantEvent'], string> = {
    typing: '#38bdf8',
    start: '#38bdf8',
    end: '#a78bfa',
    'run-pass': '#34d399',
    'run-fail': '#f87171',
    idle: '#fbbf24',
    'large-delete': '#fb923c',
  }

  return colors[eventType]
}

function eventDotColor(eventType: SessionEventType) {
  const colors: Record<SessionEventType, string> = {
    start: '#60a5fa',
    end: '#a78bfa',
    'run-pass': '#34d399',
    'run-fail': '#f87171',
    idle: '#fbbf24',
    'large-delete': '#fb923c',
  }

  return colors[eventType]
}

function heatClass(item: LineHeatmapItem) {
  const classes: Record<LineHeatmapItem['heatLevel'], string> = {
    0: 'heat-0',
    1: 'heat-1',
    2: 'heat-2',
    3: 'heat-3',
    4: 'heat-4',
  }

  return classes[item.heatLevel]
}

function renderActivityChart(reportData: ReportData) {
  const buckets = reportData.activityBuckets
  const chartWidth = 720
  const chartHeight = 180
  const gap = 5
  const barWidth = (chartWidth - gap * (buckets.length - 1)) / buckets.length
  const maxSnapshotCount = Math.max(1, ...buckets.map((bucket) => bucket.snapshotCount))

  const bars = buckets
    .map((bucket, index) => {
      const height = Math.max(6, (bucket.snapshotCount / maxSnapshotCount) * 150)
      const x = index * (barWidth + gap)
      const y = 170 - height

      return `<rect x="${x}" y="${y}" width="${barWidth}" height="${height}" rx="4" fill="${activityColor(bucket.dominantEvent)}" opacity="${bucket.snapshotCount === 0 ? 0.35 : 0.9}" data-range="${escapeHtml(`${formatRelativeTime(bucket.startMs)} - ${formatRelativeTime(bucket.endMs)}`)}" data-snapshots="${bucket.snapshotCount}" data-lines="+${bucket.linesAdded} / -${bucket.linesRemoved}" data-event="${escapeHtml(formatEventLabel(bucket.dominantEvent))}"></rect>`
    })
    .join('')

  return `
    <section class="card">
      <h2>Keystroke Activity</h2>
      <p class="muted">Snapshots grouped into 24 timeline buckets.</p>
      <div class="chart-scroll">
        <svg class="activity-chart" viewBox="0 0 ${chartWidth} ${chartHeight}" aria-label="Keystroke activity chart">
          <line x1="0" y1="170" x2="${chartWidth}" y2="170" stroke="#334155" stroke-width="1"></line>
          ${bars}
        </svg>
      </div>
      <div class="legend">
        <span><b style="background:#38bdf8"></b>Typing</span>
        <span><b style="background:#34d399"></b>Run passed</span>
        <span><b style="background:#f87171"></b>Run failed</span>
        <span><b style="background:#fbbf24"></b>Idle</span>
      </div>
      <div id="activity-tooltip" class="tooltip" hidden></div>
    </section>
  `
}

function renderTimeline(session: Session) {
  const rows = session.events
    .map((event) => `
      <li class="timeline-row">
        <span class="dot" style="background:${eventDotColor(event.type)}"></span>
        <span class="time">${formatRelativeTime(event.timestamp)}</span>
        <span>
          <strong>${escapeHtml(formatEventLabel(event.type))}</strong>
          ${event.detail ? `<em>${escapeHtml(event.detail)}</em>` : ''}
        </span>
      </li>
    `)
    .join('')

  return `
    <section class="card">
      <h2>Key Moments Timeline</h2>
      <p class="muted">Detected session events and run results.</p>
      <ol class="timeline">${rows || '<li class="empty">No events recorded.</li>'}</ol>
    </section>
  `
}

function renderHeatmap(reportData: ReportData) {
  const rows = reportData.lineHeatmap
    .map((line) => `
      <div class="heat-row ${heatClass(line)}">
        <span class="line-number">${line.lineNumber}</span>
        <code>${escapeHtml(line.content || ' ')}</code>
        <span class="badge">${line.editCount}</span>
      </div>
    `)
    .join('')

  return `
    <section class="card">
      <h2>Line Edit Heatmap</h2>
      <p class="muted">Final code lines shaded by edit activity.</p>
      <div class="heatmap">${rows || '<p class="empty">No line data available.</p>'}</div>
    </section>
  `
}

function renderRunLog(session: Session) {
  const rows = session.runs
    .map((run) => {
      const output = run.output.trim().split(/\r?\n/)[0] || '(no output)'
      const preview = output.length > 120 ? `${output.slice(0, 117)}...` : output

      return `
        <div class="run-row">
          <span class="pill ${run.success ? 'pass' : 'fail'}">${run.success ? 'Pass' : 'Fail'}</span>
          <span class="time">${formatRelativeTime(run.timestamp)}</span>
          <span class="run-output">${escapeHtml(preview)}</span>
          <button type="button" data-jump-replay="${run.timestamp}">Jump to</button>
        </div>
      `
    })
    .join('')

  return `
    <section class="card">
      <h2>Run Log</h2>
      <p class="muted">Execution history with replay jump controls.</p>
      <div class="run-log">${rows || '<p class="empty">No runs recorded.</p>'}</div>
    </section>
  `
}

function renderMetrics(reportData: ReportData) {
  const { metrics } = reportData

  return `
    <section class="metrics">
      <div class="metric"><span>Duration</span><strong>${formatDuration(metrics.durationMs)}</strong><em>Total recorded time</em></div>
      <div class="metric"><span>Keystrokes</span><strong>${metrics.totalKeystrokes.toLocaleString()}</strong><em>Estimated edit volume</em></div>
      <div class="metric"><span>Runs</span><strong>${metrics.totalRuns.toLocaleString()}</strong><em>${metrics.runsPass} passed - ${metrics.runsFail} failed</em></div>
      <div class="metric"><span>Net lines written</span><strong>${metrics.netLines.toLocaleString()}</strong><em>${metrics.grossLines} gross lines seen</em></div>
    </section>
  `
}

function renderReplay() {
  return `
    <section class="card replay">
      <h2>Replay</h2>
      <p class="muted">Step through the session snapshots at recorded timing.</p>
      <textarea id="replay-editor" spellcheck="false"></textarea>
      <div class="replay-controls">
        <button id="play-toggle" type="button">Play</button>
        <label>
          Speed
          <select id="speed-select">
            <option value="1">1x</option>
            <option value="2">2x</option>
            <option value="4">4x</option>
            <option value="8">8x</option>
          </select>
        </label>
        <input id="progress" type="range" min="0" max="0" value="0" />
        <span id="replay-status">0:00 - snapshot 0 / 0</span>
      </div>
    </section>
  `
}

export function generateReportHTML(session: Session, reportData: ReportData): string {
  const payload = escapeScriptJson({ session, reportData })
  const date = new Date(session.startTime).toLocaleString()

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>CodeLapse Report - ${escapeHtml(session.filename)}</title>
  <style>
    :root { color-scheme: dark; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #020617; color: #f8fafc; }
    * { box-sizing: border-box; }
    body { margin: 0; background: #020617; color: #f8fafc; }
    main { width: min(1180px, calc(100% - 32px)); margin: 0 auto; padding: 32px 0 48px; }
    header { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; border-bottom: 1px solid #1e293b; padding-bottom: 28px; }
    h1 { margin: 0; font-size: 40px; letter-spacing: -0.02em; }
    h2 { margin: 0; font-size: 20px; }
    .muted { color: #94a3b8; margin: 6px 0 0; }
    .meta { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 12px; color: #94a3b8; }
    .meta strong { color: #e2e8f0; }
    .download-note { border: 1px solid #1e293b; border-radius: 8px; padding: 10px 12px; color: #94a3b8; font-size: 13px; }
    section { margin-top: 24px; }
    .card, .metric { border: 1px solid #1e293b; border-radius: 10px; background: rgba(15, 23, 42, 0.82); box-shadow: 0 20px 50px rgba(0, 0, 0, 0.22); }
    .card { padding: 20px; }
    .metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
    .metric { padding: 18px; }
    .metric span { display: block; color: #64748b; font-size: 12px; text-transform: uppercase; letter-spacing: 0.14em; font-weight: 700; }
    .metric strong { display: block; margin-top: 12px; font-size: 30px; }
    .metric em { display: block; margin-top: 4px; color: #94a3b8; font-style: normal; font-size: 14px; }
    .chart-scroll { overflow-x: auto; }
    .activity-chart { min-width: 720px; height: 220px; overflow: visible; }
    .activity-chart rect { cursor: pointer; transition: opacity 140ms ease; }
    .activity-chart rect:hover { opacity: 1; }
    .legend { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 14px; color: #94a3b8; font-size: 12px; }
    .legend span { display: inline-flex; align-items: center; gap: 8px; }
    .legend b { width: 10px; height: 10px; border-radius: 999px; display: inline-block; }
    .tooltip { position: fixed; z-index: 10; width: 220px; border: 1px solid #334155; background: #020617; border-radius: 10px; padding: 12px; color: #e2e8f0; font-size: 12px; box-shadow: 0 20px 60px rgba(0, 0, 0, 0.4); pointer-events: none; }
    .timeline { list-style: none; padding: 0; margin: 18px 0 0; display: grid; gap: 14px; }
    .timeline-row { display: grid; grid-template-columns: 18px 60px 1fr; gap: 12px; align-items: start; }
    .dot { width: 10px; height: 10px; border-radius: 999px; margin-top: 5px; }
    .time, .line-number { font-family: "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace; color: #64748b; font-size: 12px; }
    .timeline strong { display: block; font-size: 14px; }
    .timeline em { display: block; color: #94a3b8; font-style: normal; margin-top: 2px; }
    .heatmap { overflow: hidden; margin-top: 18px; border: 1px solid #1e293b; border-radius: 8px; background: #020617; font-family: "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace; }
    .heat-row { display: grid; grid-template-columns: 56px 1fr 70px; gap: 12px; padding: 7px 12px; align-items: center; }
    .heat-row:hover { outline: 2px solid rgba(34, 211, 238, 0.7); outline-offset: -2px; }
    .heat-row code { white-space: pre; overflow-x: auto; background: transparent; }
    .heat-0 { background: transparent; color: #f8fafc; }
    .heat-1 { background: #eff6ff; color: #020617; }
    .heat-2 { background: #dbeafe; color: #020617; }
    .heat-3 { background: #fef3c7; color: #020617; }
    .heat-4 { background: #fee2e2; color: #020617; }
    .badge { justify-self: end; border: 1px solid rgba(100, 116, 139, 0.7); border-radius: 999px; padding: 2px 8px; font-size: 12px; }
    .run-log { display: grid; gap: 10px; margin-top: 18px; }
    .run-row { display: grid; grid-template-columns: 82px 70px 1fr auto; gap: 12px; align-items: center; border: 1px solid #1e293b; border-radius: 8px; background: rgba(2, 6, 23, 0.6); padding: 12px; }
    .pill { width: fit-content; border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 700; }
    .pass { color: #86efac; background: rgba(52, 211, 153, 0.14); }
    .fail { color: #fca5a5; background: rgba(248, 113, 113, 0.14); }
    button, select { border: 1px solid #334155; border-radius: 7px; background: #0f172a; color: #e2e8f0; height: 34px; padding: 0 12px; cursor: pointer; }
    button:hover { background: #1e293b; }
    .replay textarea { width: 100%; min-height: 320px; resize: vertical; margin-top: 18px; border: 1px solid #1e293b; border-radius: 8px; background: #020617; color: #e2e8f0; padding: 14px; font: 14px/1.6 "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace; tab-size: 2; }
    .replay-controls { display: grid; grid-template-columns: auto auto 1fr auto; gap: 12px; align-items: center; margin-top: 14px; }
    .replay-controls label { display: inline-flex; align-items: center; gap: 8px; color: #94a3b8; font-size: 13px; }
    input[type="range"] { width: 100%; accent-color: #22d3ee; }
    .empty { color: #64748b; }
    @media (max-width: 820px) {
      header, .replay-controls { grid-template-columns: 1fr; display: grid; }
      .metrics { grid-template-columns: 1fr; }
      .run-row { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <script>window.__SESSION__ = ${payload};</script>
  <main>
    <header>
      <div>
        <h1>Session Report</h1>
        <div class="meta">
          <strong>${escapeHtml(session.filename)}</strong>
          <span>${escapeHtml(date)}</span>
          <span>${formatDuration(reportData.metrics.durationMs)}</span>
        </div>
      </div>
      <div class="download-note">Standalone CodeLapse HTML report</div>
    </header>
    ${renderMetrics(reportData)}
    ${renderActivityChart(reportData)}
    ${renderTimeline(session)}
    ${renderHeatmap(reportData)}
    ${renderRunLog(session)}
    ${renderReplay()}
  </main>
  <script>
    (function () {
      var data = window.__SESSION__;
      var snapshots = data.session.snapshots || [];
      var editor = document.getElementById('replay-editor');
      var playToggle = document.getElementById('play-toggle');
      var speedSelect = document.getElementById('speed-select');
      var progress = document.getElementById('progress');
      var status = document.getElementById('replay-status');
      var timer = null;
      var index = 0;

      function formatTime(ms) {
        var totalSeconds = Math.max(0, Math.floor(ms / 1000));
        var minutes = Math.floor(totalSeconds / 60);
        var seconds = String(totalSeconds % 60).padStart(2, '0');
        return minutes + ':' + seconds;
      }

      function renderSnapshot(nextIndex) {
        index = Math.max(0, Math.min(nextIndex, snapshots.length - 1));
        var snapshot = snapshots[index];
        editor.value = snapshot ? snapshot.content : '';
        progress.value = String(index);
        status.textContent = (snapshot ? formatTime(snapshot.timestamp) : '0:00') + ' - snapshot ' + (snapshots.length ? index + 1 : 0) + ' / ' + snapshots.length;
      }

      function stop() {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        playToggle.textContent = 'Play';
      }

      function scheduleNext() {
        if (index >= snapshots.length - 1) {
          stop();
          return;
        }
        var speed = Number(speedSelect.value) || 1;
        var current = snapshots[index];
        var next = snapshots[index + 1];
        var interval = Math.max(20, (next.timestamp - current.timestamp) / speed);
        timer = setTimeout(function () {
          renderSnapshot(index + 1);
          scheduleNext();
        }, interval);
      }

      function play() {
        if (!snapshots.length) return;
        if (index >= snapshots.length - 1) renderSnapshot(0);
        playToggle.textContent = 'Pause';
        scheduleNext();
      }

      window.__jumpReplayTo = function (timestamp) {
        var nearestIndex = 0;
        var nearestDistance = Infinity;
        snapshots.forEach(function (snapshot, snapshotIndex) {
          var distance = Math.abs(snapshot.timestamp - timestamp);
          if (distance < nearestDistance) {
            nearestDistance = distance;
            nearestIndex = snapshotIndex;
          }
        });
        stop();
        renderSnapshot(nearestIndex);
        document.querySelector('.replay').scrollIntoView({ behavior: 'smooth', block: 'start' });
      };

      progress.max = String(Math.max(0, snapshots.length - 1));
      renderSnapshot(0);
      playToggle.addEventListener('click', function () {
        if (timer) stop();
        else play();
      });
      speedSelect.addEventListener('change', function () {
        if (timer) {
          stop();
          play();
        }
      });
      progress.addEventListener('input', function () {
        stop();
        renderSnapshot(Number(progress.value));
      });

      document.querySelectorAll('[data-jump-replay]').forEach(function (button) {
        button.addEventListener('click', function () {
          window.__jumpReplayTo(Number(button.getAttribute('data-jump-replay')));
        });
      });

      var tooltip = document.getElementById('activity-tooltip');
      document.querySelectorAll('.activity-chart rect').forEach(function (bar) {
        bar.addEventListener('mousemove', function (event) {
          tooltip.hidden = false;
          tooltip.style.left = event.clientX + 14 + 'px';
          tooltip.style.top = event.clientY + 14 + 'px';
          tooltip.innerHTML = '<strong>' + bar.dataset.range + '</strong><br>Snapshots: ' + bar.dataset.snapshots + '<br>Lines: ' + bar.dataset.lines + '<br>Event: ' + bar.dataset.event;
        });
        bar.addEventListener('mouseleave', function () {
          tooltip.hidden = true;
        });
      });
    })();
  </script>
</body>
</html>`
}
