import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Gift, List, ShoppingBag, SignOut, User, X } from '@phosphor-icons/react'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import { useSettings } from '../context/SettingsContext'

const NAV_ITEMS = [
  { to: '/shop', label: 'Shop' },
  { to: '/guide/hot-chocolate', label: 'Hot Chocolate Guide' },
  { to: '/rewards', label: 'Rewards' },
  { to: '/track', label: 'Track order' },
]

const FOOTER_YEAR = new Date().getFullYear()

export function Header() {
  const { count } = useCart()
  const { user, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)

  const navItems =
    user?.role === 'admin' ? [...NAV_ITEMS, { to: '/admin', label: 'Admin' }] : NAV_ITEMS

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition duration-200 cursor-pointer whitespace-nowrap ${
      isActive ? 'text-accent' : 'text-ink/70 hover:text-ink hover:bg-muted/60'
    }`

  return (
    <header className="glass sticky top-0 z-40">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="font-display text-xl font-semibold uppercase tracking-[0.35em] text-primary cursor-pointer"
        >
          Rooveka
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} className={navLinkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          {user ? (
            <div className="hidden items-center gap-2 lg:flex">
              <span className="max-w-40 truncate text-sm font-medium text-ink/70">
                {user.name}
              </span>
              <button
                type="button"
                onClick={logout}
                className="btn-ghost !px-3 !py-2 text-sm"
                aria-label="Sign out"
                title="Sign out"
              >
                <SignOut size={18} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="hidden items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-ink/70 transition duration-200 hover:bg-muted/60 hover:text-ink cursor-pointer lg:flex"
            >
              <User size={18} aria-hidden="true" />
              Sign in
            </Link>
          )}

          <Link
            to="/cart"
            className="relative rounded-lg p-2.5 text-ink transition duration-200 hover:bg-muted/60 cursor-pointer"
            aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}
          >
            <ShoppingBag size={22} aria-hidden="true" />
            {count > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-accent-ink">
                {count}
              </span>
            )}
          </Link>

          <button
            type="button"
            className="rounded-lg p-2.5 text-ink transition duration-200 hover:bg-muted/60 cursor-pointer lg:hidden"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          >
            {menuOpen ? <X size={22} aria-hidden="true" /> : <List size={22} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div id="mobile-nav" className="border-t border-line/60 px-4 pb-4 pt-2 lg:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={navLinkClass}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </NavLink>
            ))}
            {user ? (
              <button
                type="button"
                onClick={() => {
                  logout()
                  setMenuOpen(false)
                }}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-ink/70 transition hover:bg-muted/60 cursor-pointer"
              >
                <SignOut size={18} aria-hidden="true" /> Sign out
              </button>
            ) : (
              <NavLink to="/login" className={navLinkClass} onClick={() => setMenuOpen(false)}>
                Sign in
              </NavLink>
            )}
          </nav>
        </div>
      )}
    </header>
  )
}

export function Footer() {
  const { freeShippingThreshold, loading } = useSettings()
  return (
    <footer className="mt-20 border-t border-line/60 bg-card">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <p className="font-display text-lg font-semibold uppercase tracking-[0.35em] text-primary">
            Rooveka
          </p>
          <p className="mt-3 max-w-xs text-sm text-muted-ink">
            Single-origin chocolate crafted from Andhra cocoa beans. Small batches, honest
            ingredients.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-ink">Explore</p>
          <ul className="mt-3 space-y-2 text-sm text-muted-ink">
            <li>
              <Link to="/shop" className="transition hover:text-accent cursor-pointer">
                Shop all
              </Link>
            </li>
            <li>
              <Link to="/rewards" className="transition hover:text-accent cursor-pointer">
                <Gift size={14} className="mr-1.5 inline" aria-hidden="true" />
                Rewards
              </Link>
            </li>
            <li>
              <Link to="/track" className="transition hover:text-accent cursor-pointer">
                Track your order
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-ink">Good to know</p>
          <ul className="mt-3 space-y-2 text-sm text-muted-ink">
            <li>
              {loading
                ? 'Free shipping on qualifying orders'
                : `Free shipping above ₹${freeShippingThreshold}`}
            </li>
            <li>Cash, UPI &amp; card accepted</li>
            <li>Made in Andhra Pradesh, India</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line/60 py-5 text-center text-xs text-muted-ink">
        © {FOOTER_YEAR} Rooveka. All rights reserved.
      </div>
    </footer>
  )
}
