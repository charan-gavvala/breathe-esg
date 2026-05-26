import React, { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useToast } from '../context/ToastContext'
import { getEmissionRecords, approveEmissionRecord, flagEmissionRecord, updateEmissionRecord } from '../api/records'
import { Check, Flag, RotateCcw, AlertTriangle, ArrowRight, X, ChevronLeft, ChevronRight, Filter, RefreshCw, Layers } from 'lucide-react'

import StatusBadge from '../components/StatusBadge'
import SourceBadge from '../components/SourceBadge'
import ScopeBadge from '../components/ScopeBadge'
import RecordDrawer from '../components/RecordDrawer'
import FlagModal from '../components/FlagModal'
import SkeletonTable from '../components/SkeletonRow'
import EmptyState from '../components/EmptyState'

export const ReviewPage = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const { addToast } = useToast()

  // 1. Local Drawer & Selection States
  const [selectedIds, setSelectedIds] = useState([])
  const [activeRecord, setActiveRecord] = useState(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  
  // Flag modal states
  const [flagRecordItem, setFlagRecordItem] = useState(null)
  const [flagModalOpen, setFlagModalOpen] = useState(false)

  // Bulk actions status
  const [isBulkApproving, setIsBulkApproving] = useState(false)
  const [bulkProgress, setBulkProgress] = useState({ current: 0, total: 0 })

  // 2. Read query params from URL
  const statusFilter = searchParams.get('status') || 'All'
  const sourceFilter = searchParams.get('source_type') || 'All'
  const scopeFilters = searchParams.getAll('scope')
  const dateFrom = searchParams.get('date_from') || ''
  const dateTo = searchParams.get('date_to') || ''
  const page = parseInt(searchParams.get('page') || '1', 10)

  // 3. Sync Filters to URL
  const updateFilters = (updated) => {
    const newParams = new URLSearchParams(searchParams)
    
    // Reset page to 1 on filter changes, unless we are explicitly changing page
    if (!updated.hasOwnProperty('page')) {
      newParams.set('page', '1')
    }

    Object.entries(updated).forEach(([key, value]) => {
      if (key === 'scope') {
        if (value === 'All') {
          newParams.delete('scope')
        } else {
          const currentScopes = newParams.getAll('scope')
          if (currentScopes.includes(value)) {
            const filtered = currentScopes.filter((s) => s !== value)
            newParams.delete('scope')
            filtered.forEach((s) => newParams.append('scope', s))
          } else {
            newParams.append('scope', value)
          }
        }
      } else {
        if (!value || value === 'All' || value === '') {
          newParams.delete(key)
        } else {
          newParams.set(key, value)
        }
      }
    })

    setSearchParams(newParams)
  }

  const handleClearFilters = () => {
    setSearchParams({})
  }

  // 4. TanStack Query data fetching
  const paramsKey = {
    page,
    status: statusFilter,
    source_type: sourceFilter,
    scopes: scopeFilters,
    date_from: dateFrom,
    date_to: dateTo
  }

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['records', paramsKey],
    queryFn: () => {
      const search = new URLSearchParams()
      search.append('page', String(page))
      if (statusFilter !== 'All') search.append('status', statusFilter)
      if (sourceFilter !== 'All') search.append('source_type', sourceFilter)
      if (dateFrom) search.append('date_from', dateFrom)
      if (dateTo) search.append('date_to', dateTo)
      scopeFilters.forEach((s) => {
        search.append('scope', s)
      })
      return getEmissionRecords(search)
    },
    placeholderData: (prev) => prev
  })

  const records = data?.results || []
  const count = data?.count || 0
  const totalPages = Math.ceil(count / 20) || 1

  // Update active record in drawer if it is refetched
  useEffect(() => {
    if (activeRecord) {
      const refreshed = records.find((r) => r.id === activeRecord.id)
      if (refreshed) setActiveRecord(refreshed)
    }
  }, [records, activeRecord])

  // 5. Individual Mutations
  const approveMutation = useMutation({
    mutationFn: approveEmissionRecord,
    onSuccess: (res, id) => {
      addToast('Record approved successfully.', 'success')
      queryClient.invalidateQueries({ queryKey: ['records'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (err) => {
      addToast(err?.response?.data?.error || 'Failed to approve record.', 'error')
    }
  })

  const flagMutation = useMutation({
    mutationFn: ({ id, reason }) => flagEmissionRecord(id, reason),
    onSuccess: () => {
      addToast('Record flagged with warning.', 'warning')
      setFlagModalOpen(false)
      setFlagRecordItem(null)
      queryClient.invalidateQueries({ queryKey: ['records'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (err) => {
      addToast(err?.response?.data?.error || 'Failed to flag record.', 'error')
    }
  })

  // Undo approval (resets to PENDING via PATCH status=PENDING, falls back if unsupported)
  const undoMutation = useMutation({
    mutationFn: (id) => updateEmissionRecord(id, { status: 'PENDING' }),
    onSuccess: () => {
      addToast('Approval reset to Pending.', 'info')
      queryClient.invalidateQueries({ queryKey: ['records'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (err) => {
      // Backend status PATCH check fallback
      addToast('Contact administrator to undo approved records.', 'warning')
    }
  })

  // 6. Keyboard & Arrow key Row Swapping logic
  const handleNavigateRow = (direction) => {
    if (!activeRecord) return
    const idx = records.findIndex((r) => r.id === activeRecord.id)
    if (idx === -1) return

    if (direction === 'UP' && idx > 0) {
      setActiveRecord(records[idx - 1])
    } else if (direction === 'DOWN' && idx < records.length - 1) {
      setActiveRecord(records[idx + 1])
    }
  }

  // 7. Bulk Selection handlers
  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleSelectAll = () => {
    const pendingApprovedIds = records
      .filter((r) => r.status === 'PENDING' || r.status === 'APPROVED')
      .map((r) => r.id)

    if (selectedIds.length === pendingApprovedIds.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(pendingApprovedIds)
    }
  }

  // Sequential Bulk approvals
  const handleBulkApprove = async () => {
    if (selectedIds.length === 0) return
    setIsBulkApproving(true)
    setBulkProgress({ current: 0, total: selectedIds.length })

    let successCount = 0
    let failCount = 0

    for (let i = 0; i < selectedIds.length; i++) {
      const id = selectedIds[i]
      try {
        await approveEmissionRecord(id)
        successCount++
      } catch (e) {
        failCount++
      }
      setBulkProgress((prev) => ({ ...prev, current: i + 1 }))
    }

    setIsBulkApproving(false)
    setSelectedIds([])
    queryClient.invalidateQueries({ queryKey: ['records'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })

    if (successCount > 0) {
      addToast(`Bulk approved ${successCount} records successfully.`, 'success')
    }
    if (failCount > 0) {
      addToast(`Failed to approve ${failCount} records.`, 'error')
    }
  }

  // Native dates formatter helpers
  const formatPeriod = (start, end) => {
    if (!start || !end) return '—'
    const s = new Date(start)
    const e = new Date(end)
    const fmtShort = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
    const fmtFull = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    
    if (s.getFullYear() === e.getFullYear()) {
      return `${fmtShort.format(s)} – ${fmtFull.format(e)}`
    }
    return `${fmtFull.format(s)} – ${fmtFull.format(e)}`
  }

  const formatCategory = (cat) => {
    switch (cat) {
      case 'fuel_combustion':
        return 'Fuel Combustion'
      case 'purchased_electricity':
        return 'Purchased Electricity'
      case 'business_travel_air':
        return 'Air Travel'
      case 'business_travel_hotel':
        return 'Hotel Stay'
      case 'business_travel_ground':
        return 'Ground Transport'
      default:
        return cat || '—'
    }
  }

  return (
    <div className="space-y-6 focus:outline-none">
      {/* Title */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold font-sans text-white tracking-tight">Data Ledger</h1>
          <p className="mt-1 text-sm text-slate-500 max-w-xl leading-relaxed">
            Review, edit, flag, and approve carbon emissions data records. Lock records for external auditing once finalized.
          </p>
        </div>
        <button
          onClick={() => refetch()}
          title="Refresh Data"
          className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 transition-all focus:outline-none shrink-0"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {/* FILTER BAR HEADER */}
      <div className="p-5 rounded-2xl glass space-y-4">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          <Filter className="h-4 w-4 text-emerald-400" />
          <span>Filter Ledger Records</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          {/* Source dropdown */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Source Type
            </label>
            <select
              value={sourceFilter}
              onChange={(e) => updateFilters({ source_type: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 text-xs focus:outline-none focus:border-slate-700"
            >
              <option value="All">All Sources</option>
              <option value="SAP">SAP Export</option>
              <option value="UTILITY">Utility Data</option>
              <option value="TRAVEL">Travel Log</option>
            </select>
          </div>

          {/* Status dropdown */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Review Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => updateFilters({ status: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 text-xs focus:outline-none focus:border-slate-700"
            >
              <option value="All">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="FLAGGED">Flagged</option>
              <option value="APPROVED">Approved</option>
              <option value="LOCKED">Locked</option>
            </select>
          </div>

          {/* Date Range Start */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Start Date
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => updateFilters({ date_from: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 text-xs focus:outline-none focus:border-slate-700 font-mono"
            />
          </div>

          {/* Date Range End */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              End Date
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => updateFilters({ date_to: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 text-xs focus:outline-none focus:border-slate-700 font-mono"
            />
          </div>
        </div>

        {/* Scope pill select segment */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-800/60">
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Scope Type:</span>
            <div className="flex items-center gap-1.5">
              {['All', '1', '2', '3'].map((sc) => {
                const isActive = sc === 'All'
                  ? scopeFilters.length === 0
                  : scopeFilters.includes(sc)
                return (
                  <button
                    key={sc}
                    onClick={() => updateFilters({ scope: sc })}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all ${
                      isActive
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {sc === 'All' ? 'All Scopes' : `Scope ${sc}`}
                  </button>
                )
              })}
            </div>
          </div>

          {(statusFilter !== 'All' || sourceFilter !== 'All' || scopeFilters.length > 0 || dateFrom || dateTo) && (
            <button
              onClick={handleClearFilters}
              className="text-xs font-bold text-slate-500 hover:text-slate-300 transition-colors focus:outline-none flex items-center gap-1"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* BULK ACTIONS FLOATING BAR */}
      {selectedIds.length > 0 && (
        <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-950/20 text-slate-200 flex items-center justify-between gap-4 animate-slide-in select-none">
          <div className="flex items-center gap-2">
            <Layers className="h-4.5 w-4.5 text-emerald-400" />
            <span className="text-xs font-bold">
              {selectedIds.length} record{selectedIds.length > 1 ? 's' : ''} selected
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedIds([])}
              disabled={isBulkApproving}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-400 hover:text-slate-200 focus:outline-none"
            >
              Clear
            </button>
            <button
              onClick={handleBulkApprove}
              disabled={isBulkApproving}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors disabled:opacity-50"
            >
              {isBulkApproving ? (
                <>
                  <RefreshCw className="animate-spin h-3.5 w-3.5 text-slate-950" />
                  Approving ({bulkProgress.current}/{bulkProgress.total})
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Approve Selection
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* LEDGER DATA TABLE */}
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 shadow-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/40 text-[10px] font-bold uppercase tracking-wider text-slate-500 select-none">
                <th className="px-6 py-4 w-12 text-center">
                  <input
                    type="checkbox"
                    checked={records.length > 0 && selectedIds.length === records.filter(r => r.status === 'PENDING' || r.status === 'APPROVED').length}
                    onChange={handleSelectAll}
                    disabled={isLoading || records.length === 0}
                    className="h-3.5 w-3.5 rounded bg-slate-950 border-slate-800 text-emerald-500 focus:ring-emerald-500"
                  />
                </th>
                <th className="px-6 py-4">Source</th>
                <th className="px-6 py-4">Period</th>
                <th className="px-6 py-4">Category</th>
                <th className="px-6 py-4">Scope</th>
                <th className="px-6 py-4">Activity</th>
                <th className="px-6 py-4">Total Carbon</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {isLoading ? (
                <SkeletonTable />
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-0">
                    <EmptyState
                      title="No emissions records"
                      description="No records matched your current query criteria. Try adjusting your filters or importing new files."
                      actionLabel="Import Data"
                      onAction={() => handleClearFilters()}
                    />
                  </td>
                </tr>
              ) : (
                records.map((rec) => {
                  const isSelected = selectedIds.includes(rec.id)
                  return (
                    <tr
                      key={rec.id}
                      onClick={() => {
                        setActiveRecord(rec)
                        setDrawerOpen(true)
                      }}
                      className="hover:bg-slate-800/20 transition-colors cursor-pointer group"
                    >
                      {/* Checkbox column */}
                      <td className="px-6 py-4 w-12 text-center" onClick={(e) => e.stopPropagation()}>
                        {(rec.status === 'PENDING' || rec.status === 'APPROVED') ? (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleSelectRow(rec.id)}
                            className="h-3.5 w-3.5 rounded bg-slate-950 border-slate-800 text-emerald-500 focus:ring-emerald-500"
                          />
                        ) : (
                          <div className="h-3.5 w-3.5"></div>
                        )}
                      </td>

                      {/* Source badge */}
                      <td className="px-6 py-4">
                        <SourceBadge source={rec.data_source?.source_type} />
                      </td>

                      {/* Period dates */}
                      <td className="px-6 py-4 text-xs font-semibold text-slate-300 font-mono">
                        {formatPeriod(rec.period_start, rec.period_end)}
                      </td>

                      {/* Human readable category */}
                      <td className="px-6 py-4 text-xs font-semibold text-slate-200">
                        {formatCategory(rec.category)}
                      </td>

                      {/* Scope indicator badge */}
                      <td className="px-6 py-4">
                        <ScopeBadge scope={rec.scope} />
                      </td>

                      {/* Activity value */}
                      <td className="px-6 py-4 text-xs font-bold text-white font-mono">
                        {parseFloat(rec.activity_value).toFixed(2)}{' '}
                        <span className="text-[10px] font-normal text-slate-500 font-sans">
                          {rec.activity_unit}
                        </span>
                      </td>

                      {/* Carbon tCO2e */}
                      <td className="px-6 py-4 text-xs font-extrabold text-emerald-400 font-mono">
                        {rec.co2e_kg !== null ? (
                          `${(parseFloat(rec.co2e_kg) / 1000).toFixed(3)} t`
                        ) : (
                          <span className="text-slate-600 font-sans font-normal">—</span>
                        )}
                      </td>

                      {/* Review status */}
                      <td className="px-6 py-4">
                        <StatusBadge status={rec.status} flagReason={rec.flag_reason} />
                      </td>

                      {/* Actions */}
                      <td className="px-6 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex gap-1.5">
                          {rec.status === 'PENDING' && (
                            <>
                              <button
                                onClick={() => approveMutation.mutate(rec.id)}
                                title="Approve"
                                className="p-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 transition-all focus:outline-none"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => {
                                  setFlagRecordItem(rec)
                                  setFlagModalOpen(true)
                                }}
                                title="Flag Record"
                                className="p-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/20 transition-all focus:outline-none"
                              >
                                <Flag className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}

                          {rec.status === 'FLAGGED' && (
                            <button
                              onClick={() => approveMutation.mutate(rec.id)}
                              title="Approve Flagged Record"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 transition-all text-xs font-semibold focus:outline-none flex items-center gap-1"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </button>
                          )}

                          {rec.status === 'APPROVED' && (
                            <button
                              onClick={() => undoMutation.mutate(rec.id)}
                              title="Undo approval"
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/50 transition-all text-xs font-semibold focus:outline-none flex items-center gap-1"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Undo
                            </button>
                          )}

                          {rec.status === 'LOCKED' && (
                            <span className="p-1.5 text-slate-600 block">
                              Locked
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION PANEL FOOTER */}
        {records.length > 0 && (
          <div className="px-6 py-4 bg-slate-950/20 border-t border-slate-800 flex items-center justify-between gap-4 text-xs font-medium text-slate-400 select-none">
            <div>
              Showing <span className="font-bold text-slate-200">{(page - 1) * 20 + 1}</span>–
              <span className="font-bold text-slate-200">{Math.min(page * 20, count)}</span> of{' '}
              <span className="font-bold text-slate-200">{count}</span> records
            </div>

            <div className="flex items-center gap-1.5">
              <button
                disabled={page <= 1}
                onClick={() => updateFilters({ page: String(page - 1) })}
                className="p-1.5 rounded-lg border border-slate-800 bg-slate-950 text-slate-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-all focus:outline-none"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }).map((_, i) => {
                  const pNum = i + 1
                  // Display page numbers cleanly
                  return (
                    <button
                      key={pNum}
                      onClick={() => updateFilters({ page: String(pNum) })}
                      className={`px-3 py-1.5 rounded-lg font-bold transition-all focus:outline-none ${
                        page === pNum
                          ? 'bg-emerald-500 text-slate-950 font-extrabold shadow'
                          : 'border border-slate-800 bg-slate-950 hover:text-white'
                      }`}
                    >
                      {pNum}
                    </button>
                  )
                })}
              </div>

              <button
                disabled={page >= totalPages}
                onClick={() => updateFilters({ page: String(page + 1) })}
                className="p-1.5 rounded-lg border border-slate-800 bg-slate-950 text-slate-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-all focus:outline-none"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* DETAIL DRAWER OVERLAY */}
      <RecordDrawer
        isOpen={drawerOpen}
        onClose={() => {
          setDrawerOpen(false)
          setActiveRecord(null)
        }}
        record={activeRecord}
        onNavigate={handleNavigateRow}
      />

      {/* FLAG OVERLAY MODAL */}
      <FlagModal
        isOpen={flagModalOpen}
        onClose={() => {
          setFlagModalOpen(false)
          setFlagRecordItem(null)
        }}
        record={flagRecordItem}
        isPending={flagMutation.isPending}
        onConfirm={(reason) => {
          if (flagRecordItem) {
            flagMutation.mutate({ id: flagRecordItem.id, reason })
          }
        }}
      />
    </div>
  )
}

export default ReviewPage
