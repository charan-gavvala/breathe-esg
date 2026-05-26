import React from 'react'

export const ScopeBadge = ({ scope }) => {
  const scopeStr = String(scope)

  switch (scopeStr) {
    case '1':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-800 text-slate-300 border border-slate-700/50">
          Scope 1
        </span>
      )
    case '2':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-500/10 text-teal-400 border border-teal-500/20">
          Scope 2
        </span>
      )
    case '3':
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-500/10 text-purple-400 border border-purple-500/20">
          Scope 3
        </span>
      )
    default:
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-800 text-slate-400 border border-slate-700/50">
          Scope {scope || '?'}
        </span>
      )
  }
}

export default ScopeBadge
