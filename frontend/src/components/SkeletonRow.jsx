import React from 'react'

export const SkeletonRow = () => {
  return (
    <tr className="border-b border-slate-900 animate-pulse bg-slate-900/10">
      {/* Checkbox column */}
      <td className="px-6 py-4">
        <div className="h-4 w-4 bg-slate-800 rounded"></div>
      </td>
      {/* Source column */}
      <td className="px-6 py-4">
        <div className="h-5 w-20 bg-slate-800 rounded-md"></div>
      </td>
      {/* Period column */}
      <td className="px-6 py-4">
        <div className="h-4 w-32 bg-slate-800 rounded"></div>
      </td>
      {/* Category column */}
      <td className="px-6 py-4">
        <div className="h-4 w-28 bg-slate-800 rounded"></div>
      </td>
      {/* Scope badge */}
      <td className="px-6 py-4">
        <div className="h-5 w-16 bg-slate-800 rounded-full"></div>
      </td>
      {/* Activity column */}
      <td className="px-6 py-4">
        <div className="h-4 w-24 bg-slate-800 rounded"></div>
      </td>
      {/* CO2e column */}
      <td className="px-6 py-4">
        <div className="h-4 w-20 bg-slate-800 rounded"></div>
      </td>
      {/* Status column */}
      <td className="px-6 py-4">
        <div className="h-5 w-16 bg-slate-800 rounded-full"></div>
      </td>
      {/* Actions column */}
      <td className="px-6 py-4 text-right">
        <div className="inline-flex gap-2">
          <div className="h-8 w-16 bg-slate-800 rounded-lg"></div>
          <div className="h-8 w-10 bg-slate-800 rounded-lg"></div>
        </div>
      </td>
    </tr>
  )
}

export const SkeletonTable = ({ rows = 5 }) => {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <SkeletonRow key={i} />
      ))}
    </>
  )
}

export default SkeletonTable
