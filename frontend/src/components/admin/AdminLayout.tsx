import { useState } from 'react'
import { NavLink, Outlet, Link } from 'react-router-dom'
import {
  ArrowLeft,
  Gauge,
  List,
  Package,
  Receipt,
  SignOut,
  Stack,
  Tag,
  Trophy,
  Users,
} from '@phosphor-icons/react'
import { useAuth } from '../../context/AuthContext'

const ADMIN_NAV = [
  { to: '/admin', label: 'Dashboard', icon: Gauge, end: true },
  { to: '/admin/products', label: 'Products', icon: Package, end: false },
  { to: '/admin/inventory', label: 'Inventory', icon: Stack, end: false },
  { to: '/admin/prices', label: 'Prices', icon: Tag, end: false },
  { to: '/admin/orders', label: 'Orders', icon: Receipt, end: false },
  { to: '/admin/customers', label: 'Customers', icon: Users, end: false },
  { to: '/admin/rewards', label: 'Rewards', icon: Trophy, end: false },
]

export function AdminLayout() {
  const { user, logout } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition duration-200 cursor-pointer ${
      isActive
        ? 'bg-sidebar-active text-white shadow-sm'
        : 'text-sidebar-muted hover:bg-white/8 hover:text-white'
    }`

  const nav = ADMIN_NAV.map(({ to, label, icon: Icon, end }) => (
    <NavLink key={to} to={to} end={end} className={linkClass} onClick={() => setMobileOpen(false)}>
      <Icon size={18} aria-hidden="true" />
      {label}
    </NavLink>
  ))

  return (
    <div className="flex min-h-screen flex-col bg-canvas md:flex-row">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col bg-sidebar md:flex">
        <div className="flex items-center gap-3 px-5 py-5">
          <span
            className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white/80 font-display text-lg font-semibold text-white"
            aria-hidden="true"
          >
            R
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-bold tracking-[0.18em] text-white">ROOVEKA</span>
            <span className="block text-[10px] font-semibold tracking-[0.3em] text-sidebar-muted">
              ADMIN
            </span>
          </span>
        </div>

        <nav className="flex flex-1 flex-col gap-1 px-3" aria-label="Admin">
          {nav}
        </nav>

        <div className="mt-auto flex flex-col gap-1 border-t border-white/10 px-3 py-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-muted transition duration-200 hover:bg-white/8 hover:text-white cursor-pointer"
          >
            <ArrowLeft size={17} aria-hidden="true" />
            Back to store
          </Link>
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
            <p className="truncate text-xs text-sidebar-muted">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-muted transition duration-200 hover:bg-white/8 hover:text-white cursor-pointer"
          >
            <SignOut size={17} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-40 bg-sidebar md:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Link to="/admin" className="flex items-center gap-2.5 cursor-pointer">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white/80 font-display text-base font-semibold text-white"
              aria-hidden="true"
            >
              R
            </span>
            <span className="leading-tight">
              <span className="block text-sm font-bold tracking-[0.18em] text-white">ROOVEKA</span>
              <span className="block text-[9px] font-semibold tracking-[0.3em] text-sidebar-muted">
                ADMIN
              </span>
            </span>
          </Link>
          <button
            type="button"
            className="cursor-pointer rounded-lg p-2 text-white transition duration-200 hover:bg-white/10"
            onClick={() => setMobileOpen((o) => !o)}
            aria-expanded={mobileOpen}
            aria-controls="admin-mobile-nav"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          >
            <List size={22} aria-hidden="true" />
          </button>
        </div>
        {mobileOpen && (
          <nav
            id="admin-mobile-nav"
            className="flex flex-col gap-1 px-3 pb-3"
            aria-label="Admin mobile"
          >
            {nav}
            <Link
              to="/"
              className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-muted transition duration-200 hover:bg-white/8 hover:text-white cursor-pointer"
            >
              <ArrowLeft size={17} aria-hidden="true" />
              Back to store
            </Link>
            <button
              type="button"
              onClick={logout}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-muted transition duration-200 hover:bg-white/8 hover:text-white cursor-pointer"
            >
              <SignOut size={17} aria-hidden="true" />
              Sign out
            </button>
          </nav>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <main className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
