import React, { useState, useEffect } from 'react'
import { X, Copy, ChevronDown, ChevronRight, Check, History, Save, HelpCircle, Loader2 } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useToast } from '../context/ToastContext'
import { updateEmissionRecord } from '../api/records'
import StatusBadge from './StatusBadge'
import SourceBadge from './SourceBadge'
import ScopeBadge from './ScopeBadge'

export const RecordDrawer = ({ isOpen, onClose, record, onNavigate }) => {
  const [isRawExpanded, setIsRawExpanded] = useState(false)
  const [copied, setCopied] = useState(false)
  
  // Edit form state
  const [activityValue, setActivityValue] = useState('')
  const [emissionFactor, setEmissionFactor] = useState('')
  const [co2eKg, setCo2eKg] = useState('')

  const { addToast } = useToast()
  const queryClient = useQueryClient()

  // Reset fields when record changes
  useEffect(() => {
    if (record) {
      setActivityValue(String(record.activity_value))
      setEmissionFactor(record.emission_factor !== null ? String(record.emission_factor) : '')
      setCo2eKg(record.co2e_kg !== null ? String(record.co2e_kg) : '')
    }
  }, [record])

  // Live calculation of CO2e
  useEffect(() => {
    if (record && activityValue && emissionFactor) {
      const act = parseFloat(activityValue)
      const ef = parseFloat(emissionFactor)
      if (!isNaN(act) && !isNaN(ef)) {
        // Calculate conversion ratio of normalized vs activity value
        const rawAct = parseFloat(record.activity_value) || 1.0
        const rawNorm = parseFloat(record.normalized_value) || 0.0
        const ratio = rawAct > 0 ? (rawNorm / rawAct) : 1.0
        
        const estNormalized = act * ratio
        const calculated = estNormalized * ef
        setCo2eKg(calculated.toFixed(6))
      } else {
        setCo2eKg('')
      }
    } else {
      setCo2eKg('')
    }
  }, [activityValue, emissionFactor, record])

  // Keyboard navigation and escape bindings
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose()
      } else if (e.key === 'ArrowUp' && onNavigate) {
        e.preventDefault()
        onNavigate('UP')
      } else if (e.key === 'ArrowDown' && onNavigate) {
        e.preventDefault()
        onNavigate('DOWN')
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose, onNavigate])

  // Mutation for patching record
  const editMutation = useMutation({
    mutationFn: (data) => updateEmissionRecord(record.id, data),
    onSuccess: () => {
      addToast('Record modified successfully.', 'success')
      queryClient.invalidateQueries({ queryKey: ['records'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (err) => {
      const errorMsg = err?.response?.data?.error || 'Failed to modify record details.'
      addToast(errorMsg, 'error')
    }
  })

  if (!isOpen || !record) return null

  const handleCopyRaw = () => {
    try {
      navigator.clipboard.writeText(JSON.stringify(record.raw_json, null, 2))
      setCopied(true)
      addToast('Raw JSON copied to clipboard.', 'success')
      setTimeout(() => setCopied(false), 2000)
    } catch (e) {
      addToast('Failed to copy text.', 'error')
    }
  }

  const handleSave = (e) => {
    e.preventDefault()
    
    const act = parseFloat(activityValue)
    const ef = parseFloat(emissionFactor)
    const co2 = parseFloat(co2eKg)

    if (isNaN(act) || act < 0) {
      addToast('Activity value must be a valid positive number.', 'warning')
      return
    }

    const payload = {
      activity_value: act,
      emission_factor: isNaN(ef) ? null : ef,
      co2e_kg: isNaN(co2) ? null : co2
    }

    editMutation.mutate(payload)
  }

  // Relative time helper
  const getRelativeTime = (isoString) => {
    try {
      const d = new Date(isoString)
      const diffMs = Date.now() - d.getTime()
      const diffSec = Math.floor(diffMs / 1000)
      const diffMin = Math.floor(diffSec / 60)
      const diffHr = Math.floor(diffMin / 60)
      const diffDay = Math.floor(diffHr / 24)

      const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
      if (diffSec < 60) return rtf.format(-diffSec, 'second')
      if (diffMin < 60) return rtf.format(-diffMin, 'minute')
      if (diffHr < 24) return rtf.format(-diffHr, 'hour')
      return rtf.format(-diffDay, 'day')
    } catch (e) {
      return 'just now'
    }
  }

  const formatPeriod = (start, end) => {
    if (!start || !end) return ''
    const fmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    return `${fmt.format(new Date(start))} – ${fmt.format(new Date(end))}`
  }

  const isEditable = record.status === 'PENDING' || record.status === 'FLAGGED'

  return (
    <div className="fixed inset-y-0 right-0 z-40 w-full max-w-[480px] bg-slate-900 border-l border-slate-800 shadow-2xl flex flex-col animate-slide-in select-none">
      {/* Drawer Header */}
      <div className="flex items-start justify-between px-6 py-5 border-b border-slate-800 bg-slate-950/20 shrink-0">
        <div className="space-y-1.5 min-w-0 pr-4">
          <div className="flex items-center gap-2">
            <SourceBadge source={record.data_source?.source_type} />
            <span className="text-xs font-semibold text-slate-500 font-mono">
              S{record.scope}
            </span>
          </div>
          <h2 className="text-lg font-bold text-white tracking-tight leading-tight truncate">
            {record.category === 'fuel_combustion' ? 'Fuel Combustion' :
             record.category === 'purchased_electricity' ? 'Purchased Electricity' :
             record.category === 'business_travel_air' ? 'Air Travel' :
             record.category === 'business_travel_hotel' ? 'Hotel Stay' :
             'Ground Transport'}
          </h2>
          <p className="text-[10px] font-mono text-slate-500 select-all truncate" title={record.id}>
            ID: {record.id}
          </p>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-500 hover:text-white hover:bg-slate-800/40 transition-colors focus:outline-none"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Drawer Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
        
        {/* Section 1: Record Details */}
        <section className="space-y-3.5">
          <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Record details</h3>
          
          <div className="grid grid-cols-2 gap-y-4 gap-x-6 p-4 rounded-xl bg-slate-950/40 border border-slate-800/60">
            <div>
              <div className="text-[10px] text-slate-500">Scope Level</div>
              <div className="mt-1 text-sm font-semibold text-slate-200">
                <ScopeBadge scope={record.scope} />
              </div>
            </div>
            
            <div>
              <div className="text-[10px] text-slate-500">Review Status</div>
              <div className="mt-1 text-sm font-semibold text-slate-200">
                <StatusBadge status={record.status} flagReason={record.flag_reason} />
              </div>
            </div>

            <div className="col-span-2">
              <div className="text-[10px] text-slate-500">Billing Period</div>
              <div className="mt-1 text-xs font-semibold text-slate-200 font-mono">
                {formatPeriod(record.period_start, record.period_end)}
              </div>
            </div>

            <div>
              <div className="text-[10px] text-slate-500">Activity Level</div>
              <div className="mt-0.5 text-sm font-bold text-white font-mono">
                {parseFloat(record.activity_value).toFixed(2)} <span className="text-xs font-normal text-slate-400 font-sans">{record.activity_unit}</span>
              </div>
            </div>

            <div>
              <div className="text-[10px] text-slate-500">Normalized Value</div>
              <div className="mt-0.5 text-sm font-bold text-white font-mono">
                {parseFloat(record.normalized_value).toFixed(2)} <span className="text-xs font-normal text-slate-400 font-sans">{record.normalized_unit}</span>
              </div>
            </div>

            <div>
              <div className="text-[10px] text-slate-500">Emission Factor</div>
              <div className="mt-0.5 text-sm font-semibold text-slate-200 font-mono">
                {record.emission_factor !== null ? parseFloat(record.emission_factor).toFixed(4) : '—'}
              </div>
            </div>

            <div>
              <div className="text-[10px] text-slate-500">Total Carbon</div>
              <div className="mt-0.5 text-sm font-extrabold text-emerald-400 font-mono">
                {record.co2e_kg !== null ? `${(parseFloat(record.co2e_kg) / 1000).toFixed(3)} tCO2e` : '—'}
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Collapsible Raw JSON block */}
        <section className="space-y-2.5">
          <button
            onClick={() => setIsRawExpanded(!isRawExpanded)}
            className="w-full flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500 hover:text-slate-300 transition-colors focus:outline-none"
          >
            <span>Raw source data</span>
            {isRawExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>

          {isRawExpanded && (
            <div className="relative rounded-xl border border-slate-800 bg-slate-950 overflow-hidden animate-slide-in">
              <button
                onClick={handleCopyRaw}
                className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition-colors"
                title="Copy raw JSON"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
              <pre className="p-4 text-[10px] font-mono text-slate-400 max-h-72 overflow-y-auto leading-relaxed select-text">
                {JSON.stringify(record.raw_json, null, 2)}
              </pre>
            </div>
          )}
        </section>

        {/* Section 3: Edit Form (Visible only if editable status PENDING/FLAGGED) */}
        {isEditable ? (
          <section className="space-y-3.5">
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Edit record</h3>
            
            <form onSubmit={handleSave} className="space-y-4 p-4 rounded-xl border border-slate-800 bg-slate-950/20">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="edit_act" className="block text-[10px] text-slate-500 mb-1">
                    Activity ({record.activity_unit})
                  </label>
                  <input
                    id="edit_act"
                    type="number"
                    step="any"
                    required
                    value={activityValue}
                    onChange={(e) => setActivityValue(e.target.value)}
                    disabled={editMutation.isPending}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-xs font-mono focus:outline-none focus:border-slate-600 focus:ring-1 focus:ring-slate-600 disabled:opacity-50"
                  />
                </div>
                
                <div>
                  <label htmlFor="edit_ef" className="block text-[10px] text-slate-500 mb-1">
                    Emission Factor
                  </label>
                  <input
                    id="edit_ef"
                    type="number"
                    step="any"
                    value={emissionFactor}
                    onChange={(e) => setEmissionFactor(e.target.value)}
                    disabled={editMutation.isPending}
                    placeholder="e.g. 0.85"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-xs font-mono focus:outline-none focus:border-slate-600 focus:ring-1 focus:ring-slate-600 disabled:opacity-50"
                  />
                </div>
              </div>

              <div>
                <div className="text-[10px] text-slate-500 mb-1 flex items-center gap-1">
                  <span>Estimated Carbon (kg CO2e)</span>
                  <HelpCircle className="h-3 w-3 text-slate-600 cursor-help" title="CO2e = Activity * Unit Ratio * Emission Factor" />
                </div>
                <div className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800/60 text-slate-400 text-xs font-bold font-mono">
                  {co2eKg ? `${parseFloat(co2eKg).toFixed(4)} kg` : '—'}
                </div>
              </div>

              <button
                type="submit"
                disabled={editMutation.isPending}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg text-xs font-bold bg-slate-800 text-white hover:bg-slate-700 transition-colors border border-slate-700/50 focus:outline-none disabled:opacity-50"
              >
                {editMutation.isPending ? (
                  <>
                    <Loader2 className="animate-spin h-3.5 w-3.5 text-white" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    Save Record Changes
                  </>
                )}
              </button>
            </form>
          </section>
        ) : (
          /* LOCKED / APPROVED WARNING NOTIFICATION */
          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-[11px] text-slate-500 leading-normal">
            This record is in a read-only <span className="font-semibold text-slate-400">{record.status}</span> state. To perform edits, contact your system administrator.
          </div>
        )}

        {/* Section 4: Edit History */}
        {record.edit_history && record.edit_history.length > 0 && (
          <section className="space-y-3.5">
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <History className="h-3.5 w-3.5 shrink-0" />
              <span>Edit history</span>
            </div>

            <div className="relative pl-4 border-l border-slate-800 space-y-5 py-1 select-text">
              {record.edit_history.slice().reverse().map((entry, idx) => (
                <div key={idx} className="relative text-xs leading-normal">
                  {/* Timeline dot */}
                  <div className="absolute -left-[20.5px] top-1 h-2 w-2 rounded-full bg-slate-600 ring-4 ring-slate-900 shrink-0"></div>
                  
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span className="font-bold text-slate-400">{entry.edited_by}</span>
                    <span className="font-mono">{getRelativeTime(entry.timestamp)}</span>
                  </div>

                  <div className="mt-1 font-mono text-[10px] text-slate-400 space-y-0.5">
                    {Object.keys(entry.new_values).map((key) => {
                      const oldV = entry.old_values[key]
                      const newV = entry.new_values[key]
                      if (oldV !== newV) {
                        return (
                          <div key={key}>
                            <span className="text-slate-500 font-sans">{key}:</span>{' '}
                            <span className="text-rose-400 line-through">{oldV !== null ? oldV : 'null'}</span>{' '}
                            <span className="text-slate-500">→</span>{' '}
                            <span className="text-emerald-400 font-bold">{newV !== null ? newV : 'null'}</span>
                          </div>
                        )
                      }
                      return null
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

      </div>
    </div>
  )
}

export default RecordDrawer
