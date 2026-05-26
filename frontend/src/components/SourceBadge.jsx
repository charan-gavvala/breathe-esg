import React from 'react'

export const SourceBadge = ({ source }) => {
  const normalizedSource = (source || '').toUpperCase()

  switch (normalizedSource) {
    case 'SAP':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20">
          SAP Export
        </span>
      )
    case 'UTILITY':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          Utility Data
        </span>
      )
    case 'TRAVEL':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
          Travel Log
        </span>
      )
    default:
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-slate-800 text-slate-400 border border-slate-700/50">
          {source || 'Unknown'}
        </span>
      )
  }
}

export default SourceBadge
