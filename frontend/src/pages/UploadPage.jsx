import React, { useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useToast } from '../context/ToastContext'
import { uploadSAPExport, uploadUtilityExport, uploadTravelExport } from '../api/ingest'
import { UploadCloud, FileText, CheckCircle, AlertTriangle, XCircle, ChevronDown, ChevronUp, ArrowRight, Loader2 } from 'lucide-react'

const UploadCard = ({ title, subtitle, colorTheme, acceptTypes, uploadFn, onUploadSuccess }) => {
  const [file, setFile] = useState(null)
  const [isDragActive, setIsDragActive] = useState(false)
  const [showErrors, setShowErrors] = useState(false)
  const [uploadResult, setUploadResult] = useState(null)
  const [errorMessage, setErrorMessage] = useState('')
  const fileInputRef = useRef(null)

  const { addToast } = useToast()
  const queryClient = useQueryClient()

  // React Query Mutation
  const mutation = useMutation({
    mutationFn: uploadFn,
    onSuccess: (data) => {
      setUploadResult(data)
      addToast(`${title} ingested successfully!`, 'success')
      // Invalidate queries to trigger dashboard and review table updates
      queryClient.invalidateQueries({ queryKey: ['records'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      onUploadSuccess()
    },
    onError: (error) => {
      const serverMsg = error?.response?.data?.error || error?.response?.data?.detail
      setErrorMessage(serverMsg || `Ingestion failed. Ensure file format is correct.`)
      addToast(`${title} upload failed.`, 'error')
    }
  })

  // Drag and drop handlers
  const handleDrag = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragActive(true)
    } else if (e.type === "dragleave") {
      setIsDragActive(false)
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragActive(false)
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0]
      if (droppedFile.name.endsWith('.csv')) {
        setFile(droppedFile)
        setErrorMessage('')
      } else {
        setErrorMessage('Invalid file type. Please select a .csv file.')
      }
    }
  }

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0])
      setErrorMessage('')
    }
  }

  const triggerFileInput = () => {
    fileInputRef.current.click()
  }

  const handleUpload = () => {
    if (!file) return
    setErrorMessage('')
    mutation.mutate(file)
  }

  const handleReset = () => {
    setFile(null)
    setUploadResult(null)
    setErrorMessage('')
    setShowErrors(false)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const formatSize = (bytes) => {
    if (!bytes) return '0 KB'
    return `${(bytes / 1024).toFixed(1)} KB`
  }

  // Color mappings
  const themes = {
    blue: {
      border: 'border-blue-500/20 hover:border-blue-500/40',
      activeBorder: 'border-blue-500 bg-blue-500/5',
      accentText: 'text-blue-400',
      iconBg: 'bg-blue-500/10 text-blue-400 border border-blue-500/20',
      btn: 'bg-blue-500 text-slate-950 hover:bg-blue-400 focus:ring-blue-500 shadow-blue-500/10'
    },
    green: {
      border: 'border-emerald-500/20 hover:border-emerald-500/40',
      activeBorder: 'border-emerald-500 bg-emerald-500/5',
      accentText: 'text-emerald-400',
      iconBg: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
      btn: 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 focus:ring-emerald-500 shadow-emerald-500/10'
    },
    amber: {
      border: 'border-amber-500/20 hover:border-amber-500/40',
      activeBorder: 'border-amber-500 bg-amber-500/5',
      accentText: 'text-amber-400',
      iconBg: 'bg-amber-500/10 text-amber-400 border border-amber-500/20',
      btn: 'bg-amber-500 text-slate-950 hover:bg-amber-400 focus:ring-amber-500 shadow-amber-500/10'
    }
  }

  const theme = themes[colorTheme] || themes.blue

  return (
    <div className="flex flex-col rounded-2xl glass p-6 shadow-xl relative overflow-hidden h-full">
      {/* Glow header band */}
      <div className={`absolute top-0 inset-x-0 h-1 bg-gradient-to-r ${
        colorTheme === 'blue' ? 'from-blue-600 to-indigo-500' :
        colorTheme === 'green' ? 'from-emerald-600 to-teal-500' :
        'from-amber-600 to-orange-500'
      }`}></div>

      {/* Header Info */}
      <div className="flex items-start gap-4 mb-6">
        <div className={`p-3 rounded-xl shrink-0 ${theme.iconBg}`}>
          <FileText className="h-6 w-6" />
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-200 leading-tight">{title}</h3>
          <p className="mt-1 text-xs text-slate-500 leading-normal">{subtitle}</p>
        </div>
      </div>

      {/* Dynamic Main Body Content */}
      <div className="flex-1 flex flex-col justify-center">
        {uploadResult ? (
          /* STATE 4: SUCCESS VIEW SUMMARY */
          <div className="space-y-5 animate-slide-in">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-semibold text-emerald-400 leading-normal">
                <CheckCircle className="h-4 w-4 shrink-0" />
                <span>{uploadResult.rows_ingested} rows ingested successfully</span>
              </div>
              
              {uploadResult.rows_flagged > 0 && (
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs font-semibold text-amber-400 leading-normal">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{uploadResult.rows_flagged} records flagged with warnings</span>
                </div>
              )}

              {uploadResult.rows_errored > 0 && (
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs font-semibold text-rose-400 leading-normal">
                  <XCircle className="h-4 w-4 shrink-0" />
                  <span>{uploadResult.rows_errored} rows failed to parse</span>
                </div>
              )}
            </div>

            {/* Error Accordion toggles if any failed lines exist */}
            {uploadResult.rows_errored > 0 && uploadResult.errors && uploadResult.errors.length > 0 && (
              <div className="border border-slate-800 rounded-xl bg-slate-950/40 overflow-hidden">
                <button
                  onClick={() => setShowErrors(!showErrors)}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-bold text-slate-400 hover:text-slate-200 transition-colors focus:outline-none"
                >
                  <span>Line errors log ({uploadResult.errors.length})</span>
                  {showErrors ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
                {showErrors && (
                  <div className="border-t border-slate-800 px-3 py-2 max-h-36 overflow-y-auto text-[11px] font-mono space-y-1.5 bg-slate-950/80">
                    {uploadResult.errors.map((err, i) => (
                      <div key={i} className="text-rose-400 leading-normal">
                        <span className="text-slate-600">[Row {err.row}]</span> {err.reason}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              onClick={handleReset}
              className="w-full text-center text-xs font-bold text-slate-500 hover:text-slate-300 transition-colors pt-2 block focus:outline-none"
            >
              Upload another file
            </button>
          </div>
        ) : (
          /* INGEST / DRAG FILE UPLOAD FORM */
          <div className="space-y-4 flex-1 flex flex-col justify-between">
            {/* Input target invisible */}
            <input
              ref={fileInputRef}
              type="file"
              accept={acceptTypes}
              onChange={handleFileChange}
              className="hidden"
              disabled={mutation.isPending}
            />

            {!file ? (
              /* STATE 1: READY / DRAG ZONE */
              <div
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                onClick={triggerFileInput}
                className={`flex-1 flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
                  isDragActive ? theme.activeBorder : `${theme.border} bg-slate-950/30 hover:bg-slate-900/20`
                }`}
              >
                <UploadCloud className={`h-8 w-8 mb-3 transition-transform ${isDragActive ? 'scale-110' : ''} ${theme.accentText}`} />
                <p className="text-xs font-bold text-slate-300">Drop CSV file here</p>
                <p className="text-[10px] text-slate-600 mt-1">or click to browse local files</p>
              </div>
            ) : (
              /* STATE 2: FILE SELECTED VIEW */
              <div className="flex-1 flex flex-col items-center justify-center p-6 border border-slate-800 bg-slate-950/40 rounded-xl relative">
                <FileText className={`h-8 w-8 mb-3 ${theme.accentText}`} />
                <p className="text-xs font-bold text-slate-200 truncate max-w-full px-2" title={file.name}>
                  {file.name}
                </p>
                <p className="text-[10px] text-slate-600 mt-1">{formatSize(file.size)}</p>

                {!mutation.isPending && (
                  <button
                    onClick={handleReset}
                    className="absolute top-2 right-2 p-1.5 rounded-lg text-slate-600 hover:text-slate-400 hover:bg-slate-800/40 transition-colors"
                  >
                    <XCircle className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}

            {/* Error Message Callout */}
            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs font-semibold text-rose-400 leading-normal select-none">
                {errorMessage}
              </div>
            )}

            {/* Upload Action Button */}
            {file && (
              <button
                onClick={handleUpload}
                disabled={mutation.isPending}
                className={`w-full flex items-center justify-center py-3 px-4 rounded-xl text-sm font-bold shadow-lg transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-slate-950 disabled:opacity-75 disabled:cursor-not-allowed ${theme.btn}`}
              >
                {mutation.isPending ? (
                  <>
                    <Loader2 className="animate-spin -ml-1 mr-2 h-4 w-4 text-slate-950" />
                    Uploading...
                  </>
                ) : (
                  'Upload File'
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export const UploadPage = () => {
  const [hasIngested, setHasIngested] = useState(false)

  const handleUploadSuccess = () => {
    setHasIngested(true)
  }

  return (
    <div className="space-y-8 animate-slide-in focus:outline-none">
      {/* Title block */}
      <div>
        <h1 className="text-3xl font-extrabold font-sans text-white tracking-tight">Ingest Data</h1>
        <p className="mt-2 text-sm text-slate-500 max-w-xl leading-relaxed">
          Upload raw CSV exports from your systems. Our emissions parser automatically parses, maps scopes, converts activity units, and flags database outliers.
        </p>
      </div>

      {/* Ingestion cards grid row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
        <UploadCard
          title="SAP Export"
          subtitle="Fuel & procurement data — pipe/tab delimited CSV"
          colorTheme="blue"
          acceptTypes=".csv"
          uploadFn={uploadSAPExport}
          onUploadSuccess={handleUploadSuccess}
        />
        <UploadCard
          title="Utility Data"
          subtitle="Electricity consumption — portal billing CSV export"
          colorTheme="green"
          acceptTypes=".csv"
          uploadFn={uploadUtilityExport}
          onUploadSuccess={handleUploadSuccess}
        />
        <UploadCard
          title="Corporate Travel"
          subtitle="Flights, hotels, ground transport — Concur/Navan CSV log"
          colorTheme="amber"
          acceptTypes=".csv"
          uploadFn={uploadTravelExport}
          onUploadSuccess={handleUploadSuccess}
        />
      </div>

      {/* Global redirect link shown on success upload */}
      {hasIngested && (
        <div className="flex items-center justify-end animate-slide-in pt-4 select-none">
          <Link
            to="/review"
            className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-bold bg-slate-900 border border-slate-800 text-slate-200 hover:text-emerald-400 hover:border-emerald-500/30 rounded-xl transition-all duration-300 shadow-xl focus:outline-none"
          >
            <span>Proceed to Review Ledger</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}
    </div>
  )
}

export default UploadPage
