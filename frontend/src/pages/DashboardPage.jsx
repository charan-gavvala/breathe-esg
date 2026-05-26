import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useToast } from '../context/ToastContext'
import { useAuth } from '../context/AuthContext'
import { getDashboardSummary, getDataSources } from '../api/dashboard'
import { lockEmissionRecordsForAudit } from '../api/records'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { Flame, Lightbulb, Plane, AlertTriangle, ShieldAlert, CheckSquare, Info, History, ArrowRight, Loader2 } from 'lucide-react'

import SourceBadge from '../components/SourceBadge'
import LockModal from '../components/LockModal'

export const DashboardPage = () => {
  const { user } = useAuth()
  const { addToast } = useToast()
  const queryClient = useQueryClient()
  const [lockModalOpen, setLockModalOpen] = useState(false)

  // 1. Fetch dashboard summaries and recent jobs
  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: getDashboardSummary
  })

  const { data: sourcesData, isLoading: sourcesLoading } = useQuery({
    queryKey: ['datasources'],
    queryFn: () => getDataSources({ page: 1 })
  })

  // 2. Bulk lock mutation
  const lockMutation = useMutation({
    mutationFn: lockEmissionRecordsForAudit,
    onSuccess: (res) => {
      addToast(`Successfully locked ${res.locked_count} records for external audit!`, 'success')
      setLockModalOpen(false)
      queryClient.invalidateQueries({ queryKey: ['records'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['datasources'] })
    },
    onError: (err) => {
      const errorMsg = err?.response?.data?.error || 'Failed to lock records for audit.'
      addToast(errorMsg, 'error')
    }
  })

  // Format month text ("2024-01" -> "Jan 2024")
  const formatMonth = (mStr) => {
    if (!mStr) return ''
    const [year, month] = mStr.split('-')
    const d = new Date(year, parseInt(month) - 1, 1)
    return new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' }).format(d)
  }

  // Get original filename by stripping UUID prefix
  const getFilename = (path) => {
    if (!path) return 'unknown_file.csv'
    const basename = path.split('/').pop().split('\\').pop()
    const parts = basename.split('_')
    // Check if parts[0] is standard UUID length (36 chars)
    if (parts.length > 1 && parts[0].length === 36) {
      return parts.slice(1).join('_')
    }
    return basename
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

  // Aggregate numbers
  const s1Emissions = summary?.by_scope?.['1']?.total_co2e_kg || 0
  const s2Emissions = summary?.by_scope?.['2']?.total_co2e_kg || 0
  const s3Emissions = summary?.by_scope?.['3']?.total_co2e_kg || 0

  const pendingCount = summary?.by_status?.PENDING || 0
  const flaggedCount = summary?.by_status?.FLAGGED || 0
  const approvedCount = summary?.by_status?.APPROVED || 0
  const lockedCount = summary?.by_status?.LOCKED || 0

  const recentJobs = sourcesData?.results?.slice(0, 10) || []

  // Pre-process Recharts Monthly series (divides co2e values by 1000 to show in tCO2e)
  const chartData = (summary?.monthly_series || []).map((series) => ({
    month: formatMonth(series.month),
    'Scope 1': parseFloat((series.scope1_co2e / 1000).toFixed(3)),
    'Scope 2': parseFloat((series.scope2_co2e / 1000).toFixed(3)),
    'Scope 3': parseFloat((series.scope3_co2e / 1000).toFixed(3))
  }))

  const isLoading = summaryLoading || sourcesLoading

  return (
    <div className="space-y-8 animate-slide-in focus:outline-none select-none">
      {/* Page Header */}
      <div>
        <h1 className="text-3xl font-extrabold font-sans text-white tracking-tight">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500 max-w-xl">
          Overview of total emissions and review operations for <span className="font-bold text-slate-400">{user?.tenant_name || 'Acme Corp'}</span>.
        </p>
      </div>

      {/* TOP STAT CARDS (Scope 1, 2, 3) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Card 1: Scope 1 */}
        <div className="relative rounded-2xl glass p-6 shadow-xl flex items-start gap-4">
          <div className="absolute top-0 inset-x-0 h-1 bg-slate-500 rounded-t-2xl"></div>
          <div className="p-3 rounded-xl bg-slate-500/10 border border-slate-500/20 text-slate-400 shrink-0">
            <Flame className="h-6 w-6" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Scope 1</div>
            <div className="mt-1 text-2xl font-black text-white font-mono">
              {isLoading ? '—' : `${(s1Emissions / 1000).toFixed(2)} t`}
            </div>
            <p className="mt-1.5 text-xs text-slate-500 leading-normal">
              Direct emissions (fuel combustion)
            </p>
          </div>
        </div>

        {/* Card 2: Scope 2 */}
        <div className="relative rounded-2xl glass p-6 shadow-xl flex items-start gap-4">
          <div className="absolute top-0 inset-x-0 h-1 bg-teal-500 rounded-t-2xl"></div>
          <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-500/20 text-teal-400 shrink-0">
            <Lightbulb className="h-6 w-6" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Scope 2</div>
            <div className="mt-1 text-2xl font-black text-white font-mono">
              {isLoading ? '—' : `${(s2Emissions / 1000).toFixed(2)} t`}
            </div>
            <p className="mt-1.5 text-xs text-slate-500 leading-normal">
              Indirect purchased electricity
            </p>
          </div>
        </div>

        {/* Card 3: Scope 3 */}
        <div className="relative rounded-2xl glass p-6 shadow-xl flex items-start gap-4">
          <div className="absolute top-0 inset-x-0 h-1 bg-purple-500 rounded-t-2xl"></div>
          <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 shrink-0">
            <Plane className="h-6 w-6" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Scope 3</div>
            <div className="mt-1 text-2xl font-black text-white font-mono">
              {isLoading ? '—' : `${(s3Emissions / 1000).toFixed(2)} t`}
            </div>
            <p className="mt-1.5 text-xs text-slate-500 leading-normal">
              Business flights, hotels, and ground transport
            </p>
          </div>
        </div>
      </div>

      {/* MONTHLY RECHARTS GRAPH */}
      <div className="rounded-2xl glass p-6 shadow-xl flex flex-col">
        <h3 className="text-sm font-bold text-slate-300 mb-6">Monthly emissions by scope (tCO2e)</h3>
        
        {isLoading ? (
          <div className="h-72 w-full flex items-center justify-center bg-slate-950/20 rounded-xl border border-slate-800/40 animate-pulse">
            <Loader2 className="animate-spin h-6 w-6 text-slate-600" />
          </div>
        ) : chartData.length === 0 ? (
          <div className="h-72 w-full flex flex-col items-center justify-center bg-slate-950/20 rounded-xl border border-slate-800/40 text-center py-10 px-4">
            <Info className="h-7 w-7 text-slate-600 mb-3" />
            <p className="text-xs font-bold text-slate-400">No emissions data yet</p>
            <p className="text-[10px] text-slate-600 mt-1">Upload records in the Ingestion menu to populate analytical trends.</p>
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                <XAxis dataKey="month" stroke="#64748b" fontSize={10} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    border: '1px solid rgba(51, 65, 85, 0.5)',
                    borderRadius: '12px',
                    color: '#f1f5f9'
                  }}
                  cursor={{ fill: 'rgba(30, 41, 59, 0.2)' }}
                />
                <Legend
                  wrapperStyle={{ paddingTop: '20px', fontSize: '11px', fontWeight: '500' }}
                  iconType="circle"
                  iconSize={8}
                />
                <Bar dataKey="Scope 1" stackId="a" fill="#64748b" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Scope 2" stackId="a" fill="#0d9488" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Scope 3" stackId="a" fill="#7c3aed" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* SECOND ROW PANELS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Left Panel: Record status */}
        <div className="rounded-2xl glass p-6 shadow-xl flex flex-col justify-between">
          <h3 className="text-sm font-bold text-slate-300 mb-6">Emissions ledger review status</h3>
          
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-950/40 border border-slate-800/60 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Pending</div>
                <div className="mt-1 text-xl font-black text-white font-mono">{isLoading ? '—' : pendingCount}</div>
              </div>
              <div className="h-2 w-2 rounded-full bg-slate-500"></div>
            </div>

            <div className="p-4 rounded-xl bg-slate-950/40 border border-slate-800/60 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Flagged</div>
                <div className="mt-1 text-xl font-black text-white font-mono">{isLoading ? '—' : flaggedCount}</div>
              </div>
              <div className="h-2 w-2 rounded-full bg-amber-500"></div>
            </div>

            <div className="p-4 rounded-xl bg-slate-950/40 border border-slate-800/60 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Approved</div>
                <div className="mt-1 text-xl font-black text-white font-mono">{isLoading ? '—' : approvedCount}</div>
              </div>
              <div className="h-2 w-2 rounded-full bg-emerald-500"></div>
            </div>

            <div className="p-4 rounded-xl bg-slate-950/40 border border-slate-800/60 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Locked</div>
                <div className="mt-1 text-xl font-black text-white font-mono">{isLoading ? '—' : lockedCount}</div>
              </div>
              <div className="h-2 w-2 rounded-full bg-sky-500"></div>
            </div>
          </div>
        </div>

        {/* Right Panel: By Source */}
        <div className="rounded-2xl glass p-6 shadow-xl flex flex-col justify-between">
          <h3 className="text-sm font-bold text-slate-300 mb-6">Ingestion rows distribution</h3>
          
          <div className="space-y-3.5">
            {/* SAP */}
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-950/40 border border-slate-800/60">
              <span className="text-xs font-semibold text-slate-300">SAP Export (Fuel combustion)</span>
              <span className="text-sm font-bold font-mono text-blue-400 bg-blue-500/10 px-2.5 py-0.5 rounded-md border border-blue-500/20">
                {isLoading ? '—' : summary?.by_source?.SAP || 0}
              </span>
            </div>

            {/* Utility */}
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-950/40 border border-slate-800/60">
              <span className="text-xs font-semibold text-slate-300">Utility Data (Purchased electricity)</span>
              <span className="text-sm font-bold font-mono text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-md border border-emerald-500/20">
                {isLoading ? '—' : summary?.by_source?.UTILITY || 0}
              </span>
            </div>

            {/* Travel */}
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-950/40 border border-slate-800/60">
              <span className="text-xs font-semibold text-slate-300">Corporate Travel (Air, Hotel, Ground)</span>
              <span className="text-sm font-bold font-mono text-amber-400 bg-amber-500/10 px-2.5 py-0.5 rounded-md border border-amber-500/20">
                {isLoading ? '—' : summary?.by_source?.TRAVEL || 0}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* RECENT INGESTION JOBS TABLE */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/40 overflow-hidden shadow-xl">
        <div className="px-6 py-5 border-b border-slate-800/80 bg-slate-950/20 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-300 flex items-center gap-2">
            <History className="h-4.5 w-4.5 text-emerald-400 shrink-0" />
            <span>Recent data ingestion jobs</span>
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/30 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-6 py-4">Source</th>
                <th className="px-6 py-4">Filename</th>
                <th className="px-6 py-4">Ingested At</th>
                <th className="px-6 py-4">Total Rows</th>
                <th className="px-6 py-4">Errors Flag</th>
                <th className="px-6 py-4 text-right">Job Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {isLoading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td className="px-6 py-4"><div className="h-5 w-20 bg-slate-800 rounded"></div></td>
                    <td className="px-6 py-4"><div className="h-4 w-48 bg-slate-800 rounded"></div></td>
                    <td className="px-6 py-4"><div className="h-4 w-24 bg-slate-800 rounded"></div></td>
                    <td className="px-6 py-4"><div className="h-4 w-12 bg-slate-800 rounded"></div></td>
                    <td className="px-6 py-4"><div className="h-4 w-12 bg-slate-800 rounded"></div></td>
                    <td className="px-6 py-4 text-right"><div className="h-5 w-16 bg-slate-800 rounded ml-auto"></div></td>
                  </tr>
                ))
              ) : recentJobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-xs text-slate-500">
                    No ingestion jobs recorded yet. Go to Upload Data to parse carbon exports.
                  </td>
                </tr>
              ) : (
                recentJobs.map((job) => (
                  <tr key={job.id} className="hover:bg-slate-800/10 transition-colors">
                    <td className="px-6 py-4">
                      <SourceBadge source={job.source_type} />
                    </td>
                    <td className="px-6 py-4 text-xs font-semibold text-slate-200 font-mono truncate max-w-[200px]" title={job.raw_file_path}>
                      {getFilename(job.raw_file_path)}
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-400 font-mono">
                      {getRelativeTime(job.ingested_at)}
                    </td>
                    <td className="px-6 py-4 text-xs font-bold text-slate-300 font-mono">
                      {job.row_count}
                    </td>
                    <td className="px-6 py-4">
                      {job.error_count > 0 ? (
                        <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20 font-mono">
                          {job.error_count} errored
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-600 font-semibold font-sans">No errors</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        job.status === 'LOCKED' ? 'bg-sky-500/10 text-sky-400 border border-sky-500/20' :
                        job.status === 'REVIEWED' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                        'bg-slate-800 text-slate-400 border border-slate-700/50'
                      }`}>
                        {job.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* LOCK FOR AUDIT CONTROL PANEL */}
      <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-6 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-500 leading-none">
            <ShieldAlert className="h-4.5 w-4.5 shrink-0 animate-pulse" />
            <span>Audit compliance control</span>
          </div>
          <h3 className="text-base font-extrabold text-white tracking-tight leading-snug">Lock Ledger Records for Audit</h3>
          
          {isLoading ? (
            <p className="text-xs text-slate-500">Checking ledger stats...</p>
          ) : pendingCount > 0 ? (
            <p className="text-xs text-slate-400 leading-relaxed max-w-xl">
              Resolve and review the remaining <span className="font-bold text-amber-500 font-mono">{pendingCount}</span> pending emissions record{pendingCount > 1 ? 's' : ''} in the reviewer ledger before executing bulk audit locking.
            </p>
          ) : approvedCount > 0 ? (
            <p className="text-xs text-slate-400 leading-relaxed max-w-xl">
              Ledger is audited and ready. You have <span className="font-bold text-emerald-400 font-mono">{approvedCount}</span> approved record{approvedCount > 1 ? 's' : ''} ready to lock for compliance reporting. This action is final.
            </p>
          ) : (
            <p className="text-xs text-slate-500 leading-relaxed max-w-xl">
              All records are currently locked for external auditing. No new approved records are available to lock.
            </p>
          )}
        </div>

        <div className="shrink-0 w-full md:w-auto" title={
          pendingCount > 0 ? 'All pending records must be reviewed first' :
          approvedCount === 0 ? 'No approved records available to lock' : ''
        }>
          <button
            onClick={() => setLockModalOpen(true)}
            disabled={isLoading || pendingCount > 0 || approvedCount === 0}
            className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-xs font-extrabold transition-all border border-amber-500/20 bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-30 disabled:hover:bg-amber-500 disabled:cursor-not-allowed shadow-lg shadow-amber-500/5 focus:outline-none"
          >
            <span>Lock {isLoading ? '—' : approvedCount} records for audit</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* COMPLIANCE CHECKLIST LOCK MODAL */}
      <LockModal
        isOpen={lockModalOpen}
        onClose={() => setLockModalOpen(false)}
        approvedCount={approvedCount}
        isPending={lockMutation.isPending}
        onConfirm={() => lockMutation.mutate()}
      />
    </div>
  )
}

export default DashboardPage
