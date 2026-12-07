import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowUpRight,
  BookOpen,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  Users,
  X
} from 'lucide-react'
import { clearAdminAccessToken } from '../lib/apiClient'

const NAV_GROUPS = [
  {
    label: 'Learn',
    items: [
      { name: 'Overview', href: '/', icon: LayoutDashboard, end: true },
      { name: 'Courses', href: '/courses', icon: BookOpen }
    ]
  },
  {
    label: 'Business',
    items: [
      { name: 'Learners', href: '/learners', icon: Users },
      { name: 'Orders', href: '/orders', icon: CreditCard }
    ]
  }
]

const TITLES = [
  ['/courses', 'Courses'],
  ['/learners', 'Learners'],
  ['/orders', 'Orders'],
  ['/', 'Overview']
]

const learnerSite = import.meta.env.VITE_WEB_URL || 'http://localhost:5173'

const initials = (value) =>
  (value || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'LH'

export default function Layout({ children }) {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const closeRef = useRef(null)
  const admin = (() => {
    try {
      return JSON.parse(localStorage.getItem('adminUser') || 'null')
    } catch {
      return null
    }
  })()

  const close = useCallback(() => {
    setOpen(false)
    window.requestAnimationFrame(() => {
      document.querySelector('[aria-controls="admin-navigation"]')?.focus()
    })
  }, [])

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!open) return undefined
    closeRef.current?.focus()
    const onKeyDown = (event) => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, close])

  const signOut = () => {
    clearAdminAccessToken()
    localStorage.removeItem('adminUser')
    navigate('/')
    window.location.reload()
  }

  const title =
    location.pathname === '/'
      ? 'Overview'
      : TITLES.find(([path]) => path !== '/' && location.pathname.startsWith(path))?.[1] || 'Overview'

  const displayName = admin?.name || admin?.email || 'Admin'

  const nav = (
    <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Admin">
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="mb-6 last:mb-0">
          <p className="px-3 pb-2 text-[9px] font-semibold uppercase tracking-[0.16em] text-chalk/35">
            {group.label}
          </p>
          <ul className="space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon
              return (
                <li key={item.href}>
                  <NavLink
                    to={item.href}
                    end={item.end}
                    onClick={close}
                    className={({ isActive }) =>
                      `flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                        isActive
                          ? 'bg-acid font-semibold text-ink shadow-[0_12px_30px_-20px_rgba(0,0,0,0.8)]'
                          : 'text-chalk/60 hover:bg-chalk/5 hover:text-chalk'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {item.name}
                  </NavLink>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )

  return (
    <div className="admin-shell flex h-screen overflow-hidden lg:gap-3 lg:p-3">
      {open && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-ink/60 lg:hidden"
          aria-label="Close admin menu"
          onClick={close}
        />
      )}

      <aside
        id="admin-navigation"
        aria-label="Admin navigation"
        className={`
          learnhub-sidebar fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-chalk/10
          transition-transform duration-300 ease-out
          lg:static lg:z-auto lg:h-[calc(100dvh-1.5rem)] lg:w-[244px] lg:translate-x-0
          lg:rounded-[28px] lg:border lg:border-chalk/10 lg:shadow-[0_30px_80px_-40px_rgba(0,0,0,0.55)]
          ${open ? 'translate-x-0' : '-translate-x-full'}
          ${open ? '' : 'invisible lg:visible'}
        `}
      >
        <div className="flex h-[72px] shrink-0 items-center justify-between gap-2 border-b border-chalk/10 px-4">
          <Link to="/" className="flex items-center gap-2.5" onClick={close} aria-label="LearnHub admin">
            <span className="grid h-9 w-9 shrink-0 grid-cols-2 gap-0.5" aria-hidden="true">
              <span className="col-span-1 row-span-2 bg-cobalt" />
              <span className="bg-acid" />
              <span className="border border-chalk" />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-display text-[20px] leading-none tracking-[-0.01em] text-chalk">
                LearnHub
              </span>
              <span className="mt-1.5 block font-mono text-[9px] uppercase tracking-[0.16em] text-chalk/50">
                Course ledger
              </span>
            </span>
          </Link>
          <button
            ref={closeRef}
            type="button"
            onClick={close}
            className="rounded-full p-2 text-chalk/55 transition-colors hover:bg-chalk/5 hover:text-chalk lg:hidden"
            aria-label="Close admin menu"
          >
            <X className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </div>

        {nav}

        <div className="border-t border-chalk/10 px-3 py-4">
          <div className="mb-2 flex items-center gap-3 rounded-xl px-3 py-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-chalk/10 text-[10px] font-semibold text-chalk">
              {initials(displayName)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-chalk">{displayName}</p>
              <p className="truncate text-[11px] text-chalk/55">Course administration</p>
            </div>
            <span className="shrink-0 rounded-full border border-acid/30 bg-acid/10 px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.08em] text-acid">
              Admin
            </span>
          </div>
          <a
            href={learnerSite}
            className="flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm text-chalk/60 transition-colors hover:bg-chalk/5 hover:text-chalk"
          >
            Learner site
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <button
            type="button"
            onClick={signOut}
            className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-chalk/60 transition-colors hover:bg-chalk/5 hover:text-acid"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="admin-workspace flex flex-1 flex-col overflow-hidden">
        <header className="learnhub-topbar sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line px-4 lg:px-7">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--muted)] transition-colors hover:bg-[var(--clay)] hover:text-[var(--ink)] lg:hidden"
              aria-label="Open admin menu"
              aria-expanded={open}
              aria-controls="admin-navigation"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <p className="truncate text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)] sm:text-base">{title}</p>
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <a
              href={learnerSite}
              className="hidden items-center gap-2 rounded-xl px-3 py-2 text-[12px] text-[var(--muted)] transition-colors hover:bg-[var(--clay)] hover:text-[var(--ink)] sm:inline-flex"
            >
              Learner site
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </a>
            <div className="flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--clay)] p-1 pr-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--cobalt)] text-[10px] font-semibold text-[var(--chalk)]">
                {initials(displayName)}
              </span>
              <span className="hidden max-w-[12rem] truncate text-[13px] font-medium text-[var(--ink)] sm:inline">
                {displayName}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-auto">{children}</main>
      </div>
    </div>
  )
}
