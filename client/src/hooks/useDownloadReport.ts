import { useCallback } from 'react'
import { generateReportHTML } from '../utils/generateReport'
import type { ReportData } from '../types/report'

function sanitizeFilename(filename: string) {
  return filename.replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
}

export function useDownloadReport() {
  return useCallback(async (sessionId: string) => {
    const res = await fetch(`/api/session/${sessionId}/report`)

    if (!res.ok) {
      throw new Error('Unable to download report')
    }

    const reportData = (await res.json()) as ReportData
    const html = generateReportHTML(reportData.session, reportData)
    const blob = new Blob([html], { type: 'text/html' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')

    a.href = url
    a.download = `codelapse-${sanitizeFilename(reportData.session.filename)}-${Date.now()}.html`
    a.click()
    URL.revokeObjectURL(url)
  }, [])
}
