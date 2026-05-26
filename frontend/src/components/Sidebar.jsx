import React, { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Upload, ClipboardList, LogOut, Menu, X, Leaf } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export const Sidebar = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false)
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const navItems = [
    { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { name: 'Upload Data', path: '/upload', icon: Upload },
    { name: 'Review', path: '/review', icon: ClipboardList }
  ]

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-slate-900 border-r border-slate-800 text-slate-200">
      {/* Top Header */}
      <div className="flex items-center gap-3 px-6 py-6 border-b border-slate-800">
        <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
          <Leaf className="h-6 w-6" />
        </div>
        <div>
          <h1 className="font-sans font-bold text-lg leading-tight text-white tracking-wide">Breathe ESG</h1>
          <p className="text-xs font-semibold text-emerald-400/80 uppercase tracking-wider truncate max-w-[140px]">
            {user?.tenant_name || 'Acme Corp'}
          </p>
        </div>
      </div>

      {/* Nav Links */}
      <nav className="flex-1 px-4 py-6 space-y-1.5">
        {navItems.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={() => setIsOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 group ${
                  isActive
                    ? 'bg-slate-800/80 border-l-4 border-emerald-500 text-white shadow-inner shadow-slate-950/20'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/30 border-l-4 border-transparent'
                }`
              }
            >
              <Icon className="h-5 w-5 shrink-0 transition-transform duration-200 group-hover:scale-105" />
              <span>{item.name}</span>
            </NavLink>
          )
        })}
      </nav>

      {/* Bottom Profile / Logout */}
      <div className="p-4 border-t border-slate-800 bg-slate-950/20">
        <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-950/40 border border-slate-800/50">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-100 truncate">{user?.username || 'analyst'}</p>
            <p className="text-xs text-slate-500 truncate">SaaS User</p>
          </div>
          <button
            onClick={handleLogout}
            title="Logout"
            className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-all duration-200"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex h-full min-h-screen bg-slate-950 text-slate-100 overflow-hidden">
      {/* Desktop Sidebar (Fixed Left) */}
      <aside className="hidden md:flex flex-col w-60 shrink-0 h-full fixed top-0 bottom-0 left-0">
        <SidebarContent />
      </aside>

      {/* Mobile Sidebar overlay drawer */}
      <div className={`md:hidden fixed inset-0 z-40 transition-opacity duration-300 ${isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
        {/* Backdrop */}
        <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setIsOpen(false)} />
        {/* Drawer */}
        <div className={`absolute top-0 bottom-0 left-0 w-64 transform transition-transform duration-300 ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}>
          <SidebarContent />
        </div>
      </div>

      {/* Main Layout Area */}
      <div className="flex-1 flex flex-col min-w-0 md:pl-60 h-full min-h-screen">
        {/* Mobile Header bar */}
        <header className="md:hidden flex items-center justify-between px-6 py-4 bg-slate-900 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            <Leaf className="h-5 w-5 text-emerald-400" />
            <span className="font-bold text-white tracking-wide">Breathe ESG</span>
          </div>
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            {isOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </header>

        {/* Dynamic children router slot */}
        <main className="flex-1 overflow-y-auto focus:outline-none">
          <div className="py-8 px-6 md:px-10 max-w-7xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}

export default Sidebar
