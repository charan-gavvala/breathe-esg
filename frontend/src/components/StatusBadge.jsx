import React from 'react'
import { AlertTriangle, Check, Lock, HelpCircle } from 'lucide-react'

export const StatusBadge = ({ status, flagReason }) => {
  const normalizedStatus = (status || '').toUpperCase()

  switch (normalizedStatus) {
    case 'PENDING':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-800 text-slate-300 border border-slate-700/50">
          Pending
        </span>
      )
    case 'FLAGGED':
      return (
        <span
          title={flagReason || 'This record contains ingestion anomalies.'}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20 cursor-help"
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          Flagged
        </span>
      )
    case 'APPROVED':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          <Check className="h-3.5 w-3.5" />
          Approved
        </span>
      )
    case 'LOCKED':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/20">
          <Lock className="h-3.5 w-3.5" />
          Locked
        </span>
      )
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-800 text-slate-400 border border-slate-700/50">
          <HelpCircle className="h-3.5 w-3.5" />
          {status || 'Unknown'}
        </span>
      )
  }
}

export default StatusBadge
