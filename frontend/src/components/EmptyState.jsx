import React from 'react'
import { Inbox } from 'lucide-react'

export const EmptyState = ({
  icon: Icon = Inbox,
  title = "No records found",
  description = "There are no entries matching your current filters or selection.",
  actionLabel,
  onAction
}) => {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center rounded-2xl glass bg-slate-900/20 border-slate-800/40">
      <div className="p-4 rounded-full bg-slate-950/80 text-slate-500 mb-4 border border-slate-800/60 shadow-inner">
        <Icon className="h-8 w-8" />
      </div>
      <h3 className="text-base font-bold text-slate-200 tracking-wide">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-500 max-w-xs md:max-w-sm mx-auto leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors shadow-lg shadow-emerald-500/10 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 focus:ring-offset-slate-950"
        >
          {actionLabel}
        </button>
      )}
    </div>
  )
}

export default EmptyState
