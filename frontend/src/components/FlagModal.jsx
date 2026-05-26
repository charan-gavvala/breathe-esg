import React, { useState } from 'react'
import { AlertTriangle, X, ArrowRight } from 'lucide-react'

export const FlagModal = ({ isOpen, onClose, record, onConfirm, isPending }) => {
  const [flagReason, setFlagReason] = useState('')

  React.useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen || !record) return null

  const handleConfirm = (e) => {
    e.preventDefault()
    if (flagReason.trim().length < 10) return
    onConfirm(flagReason.trim())
    setFlagReason('')
  }

  const formatPeriod = (start, end) => {
    if (!start || !end) return ''
    const fmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    return `${fmt.format(new Date(start))} – ${fmt.format(new Date(end))}`
  }

  const charCount = flagReason.trim().length
  const isValid = charCount >= 10

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-hidden select-none">
      {/* Backdrop overlay */}
      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm transition-opacity" onClick={onClose} />

      {/* Modal Card container */}
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl z-10 animate-slide-in">
        {/* Close Button top corner */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-500 hover:text-white hover:bg-slate-800/40 transition-colors focus:outline-none"
        >
          <X className="h-4.5 w-4.5" />
        </button>

        {/* Title */}
        <div className="flex items-center gap-3 mb-4 pr-6">
          <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h2 className="text-lg font-bold text-white tracking-tight">Flag this record</h2>
        </div>

        {/* Context metadata */}
        <div className="mb-5 p-3 rounded-xl bg-slate-950/40 border border-slate-800/60 space-y-1">
          <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Target Context</div>
          <div className="text-xs font-semibold text-slate-200">
            {record.category === 'fuel_combustion' ? 'Fuel Combustion' :
             record.category === 'purchased_electricity' ? 'Purchased Electricity' :
             record.category === 'business_travel_air' ? 'Air Travel' :
             record.category === 'business_travel_hotel' ? 'Hotel Stay' :
             'Ground Transport'}
          </div>
          <div className="text-[10px] text-slate-500 font-mono">
            {formatPeriod(record.period_start, record.period_end)}
          </div>
        </div>

        <form onSubmit={handleConfirm} className="space-y-4">
          <div>
            <label htmlFor="flag_reason" className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
              Reason for flagging
            </label>
            <textarea
              id="flag_reason"
              rows={4}
              required
              disabled={isPending}
              value={flagReason}
              onChange={(e) => setFlagReason(e.target.value)}
              placeholder="e.g., Unusually high utility reading compared to prior months..."
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 text-sm placeholder-slate-600 focus:outline-none focus:border-slate-600 focus:ring-1 focus:ring-slate-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all leading-relaxed resize-none"
            />
            <div className="mt-1 flex items-center justify-between text-[10px]">
              <span className={isValid ? 'text-slate-500' : 'text-amber-500 font-medium'}>
                Minimum 10 characters required
              </span>
              <span className="text-slate-500 font-mono">{charCount} chars</span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white transition-colors focus:outline-none"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isValid || isPending}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-lg shadow-amber-500/10 focus:outline-none"
            >
              <span>Confirm Flag</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default FlagModal
