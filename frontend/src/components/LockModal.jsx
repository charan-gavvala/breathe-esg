import React, { useState } from 'react'
import { Lock, X, ArrowRight, Loader2 } from 'lucide-react'

export const LockModal = ({ isOpen, onClose, approvedCount, onConfirm, isPending }) => {
  const [checks, setChecks] = useState({
    reviewedFlagged: false,
    factorsApplied: false,
    readyForAudit: false
  })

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

  if (!isOpen) return null

  const handleToggle = (key) => {
    setChecks((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const allChecked = checks.reviewedFlagged && checks.factorsApplied && checks.readyForAudit

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!allChecked || isPending) return
    onConfirm()
    // Reset checks on confirm
    setChecks({
      reviewedFlagged: false,
      factorsApplied: false,
      readyForAudit: false
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-hidden select-none">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm transition-opacity" onClick={onClose} />

      {/* Modal Card */}
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl z-10 animate-slide-in">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-500 hover:text-white hover:bg-slate-800/40 transition-colors focus:outline-none"
        >
          <X className="h-4.5 w-4.5" />
        </button>

        {/* Title */}
        <div className="flex items-center gap-3 mb-4 pr-6">
          <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
            <Lock className="h-5 w-5" />
          </div>
          <h2 className="text-lg font-bold text-white tracking-tight">Lock records for audit</h2>
        </div>

        <p className="text-xs leading-relaxed text-slate-400 mb-5">
          You are about to lock <span className="font-bold text-slate-200 font-mono">{approvedCount}</span> approved records. Once locked, they cannot be modified, flagged, approved, or deleted. This action is final and cannot be undone.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-3 p-4 rounded-xl bg-slate-950/40 border border-slate-800/60">
            {/* Checklist Item 1 */}
            <label className="flex items-start gap-3 cursor-pointer group">
              <input
                type="checkbox"
                checked={checks.reviewedFlagged}
                onChange={() => handleToggle('reviewedFlagged')}
                disabled={isPending}
                className="mt-0.5 h-4 w-4 rounded bg-slate-950 border-slate-800 text-emerald-500 focus:ring-emerald-500"
              />
              <span className="text-xs text-slate-400 group-hover:text-slate-200 transition-colors leading-snug">
                I have reviewed all flagged records
              </span>
            </label>

            {/* Checklist Item 2 */}
            <label className="flex items-start gap-3 cursor-pointer group">
              <input
                type="checkbox"
                checked={checks.factorsApplied}
                onChange={() => handleToggle('factorsApplied')}
                disabled={isPending}
                className="mt-0.5 h-4 w-4 rounded bg-slate-950 border-slate-800 text-emerald-500 focus:ring-emerald-500"
              />
              <span className="text-xs text-slate-400 group-hover:text-slate-200 transition-colors leading-snug">
                Emission factors have been applied where available
              </span>
            </label>

            {/* Checklist Item 3 */}
            <label className="flex items-start gap-3 cursor-pointer group">
              <input
                type="checkbox"
                checked={checks.readyForAudit}
                onChange={() => handleToggle('readyForAudit')}
                disabled={isPending}
                className="mt-0.5 h-4 w-4 rounded bg-slate-950 border-slate-800 text-emerald-500 focus:ring-emerald-500"
              />
              <span className="text-xs text-slate-400 group-hover:text-slate-200 transition-colors leading-snug">
                This data is ready for external audit
              </span>
            </label>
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
              disabled={!allChecked || isPending}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-lg shadow-amber-500/10 focus:outline-none"
            >
              {isPending ? (
                <>
                  <Loader2 className="animate-spin h-3.5 w-3.5 text-slate-950" />
                  Locking...
                </>
              ) : (
                <>
                  <span>Lock {approvedCount} Records</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default LockModal
