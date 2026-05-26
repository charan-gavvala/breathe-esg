import React from 'react'
import { CheckCircle, XCircle, AlertTriangle, Info, X } from 'lucide-react'
import { useToast } from '../context/ToastContext'

const ToastIcon = ({ type }) => {
  switch (type) {
    case 'success':
      return <CheckCircle className="h-5 w-5 text-emerald-400 shrink-0" />
    case 'error':
      return <XCircle className="h-5 w-5 text-rose-400 shrink-0" />
    case 'warning':
      return <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
    case 'info':
    default:
      return <Info className="h-5 w-5 text-sky-400 shrink-0" />
  }
}

const ToastCard = ({ toast }) => {
  const { removeToast } = useToast()

  const typeStyles = {
    success: 'bg-emerald-950/90 border-emerald-500/30 text-emerald-100 shadow-emerald-950/20',
    error: 'bg-rose-950/90 border-rose-500/30 text-rose-100 shadow-rose-950/20',
    warning: 'bg-amber-950/90 border-amber-500/30 text-amber-100 shadow-amber-950/20',
    info: 'bg-sky-950/90 border-sky-500/30 text-sky-100 shadow-sky-950/20'
  }

  return (
    <div
      role="alert"
      className={`flex items-start justify-between p-4 rounded-xl border glass backdrop-blur-lg shadow-xl translate-x-0 transition-all duration-300 w-80 md:w-96 animate-slide-in ${typeStyles[toast.type]}`}
    >
      <div class="flex items-start gap-3">
        <ToastIcon type={toast.type} />
        <p class="text-sm font-medium leading-5">{toast.message}</p>
      </div>
      
      <button
        onClick={() => removeToast(toast.id)}
        className="ml-4 shrink-0 p-0.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/40 transition-colors focus:outline-none focus:ring-1 focus:ring-slate-500"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}

export const ToastContainer = () => {
  const { toasts } = useToast()

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-full">
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} />
      ))}
    </div>
  )
}

export default ToastContainer
