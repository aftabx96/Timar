import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Avatar, Logo, LogoMark } from './ui'
import { useAuth } from '../lib/auth'
import ProfilePage from './ProfilePage'
import NotificationBell from './NotificationBell'

const roleName = {
  coordinator: 'Field coordinator',
  volunteer: 'Volunteer',
  company: 'Company',
  admin: 'Saltwater Marina',
}

// Small glyphs drawn for the nav. Kept deliberately plain: a shape per area, not an icon set.
const GLYPHS = {
  overview: <path d="M3 3h6v6H3zM11 3h6v4h-6zM11 9h6v8h-6zM3 11h6v6H3z" />,
  plots: <path d="M3 6l5-3 4 2 5-2v11l-5 2-4-2-5 3z M8 3v14 M12 5v14" />,
  photos: <path d="M3 5h14v11H3z M3 13l4-4 3 3 2-2 5 5" />,
  trips: <path d="M2 13c3-2 5-2 8 0s5 2 8 0 M5 11V6l5-3 5 3v5" />,
  learn: <path d="M3 4h5c1.5 0 2 1 2 2v10c0-1-.5-2-2-2H3z M17 4h-5c-1.5 0-2 1-2 2v10c0-1 .5-2 2-2h5z" />,
  report: <path d="M5 17V3 M5 4h10l-2 3.5L15 11H5" />,
  tasks: <path d="M4 5h2 M4 10h2 M4 15h2 M9 5h7 M9 10h7 M9 15h7" />,
  hours: <path d="M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M10 6v4l3 2" />,
  portfolio: <path d="M3 7h14v9H3z M7 7V4h6v3" />,
  reports: <path d="M5 3h7l3 3v11H5z M8 10h4 M8 13h4" />,
  people: <path d="M7 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M2 17c0-3 2-5 5-5s5 2 5 5 M14 9a2.5 2.5 0 1 0 0-5 M15 12c2 .5 3 2 3 5" />,
  alerts: <path d="M10 3l8 14H2z M10 8v4 M10 14.5v.5" />,
  log: <path d="M4 4h12 M4 8h12 M4 12h8 M4 16h6" />,
  more: <path d="M4.5 10h.01 M10 10h.01 M15.5 10h.01" strokeWidth="2.6" />,
}

export function Glyph({ name, className = 'h-[18px] w-[18px]' }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {GLYPHS[name]}
    </svg>
  )
}

function MenuGlyph({ d, className = 'h-[18px] w-[18px]' }) {
  return (
    <svg viewBox="0 0 20 20" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

export default function DashboardShell({ nav, active, onNavigate, title, subtitle, actions, children }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [menu, setMenu] = useState(false)
  // the profile page opens over any dashboard section; picking a section closes it
  const [profile, setProfile] = useState(false)
  // phones: the bottom bar holds five places; with more sections, four of them and a More sheet
  const [more, setMore] = useState(false)
  const go = (key) => {
    setProfile(false)
    onNavigate(key)
  }
  const openProfile = () => {
    setMenu(false)
    setProfile(true)
    window.scrollTo({ top: 0 })
  }
  const menuRef = useRef(null)

  useEffect(() => {
    if (!menu) return
    const close = (e) => !menuRef.current?.contains(e.target) && setMenu(false)
    const esc = (e) => e.key === 'Escape' && setMenu(false)
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [menu])

  // Leave the protected page first, otherwise the route guard sends us to /login.
  const signOut = () => {
    navigate('/')
    logout()
  }

  // what the account is called; a plain visitor is just a person, so they get no label
  const roleLabel = user.role === 'visitor' ? (user.adopted > 0 ? 'Mangrove adopter' : '') : roleName[user.role]

  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="dashboard-app min-h-dvh lg:grid lg:grid-cols-[224px_1fr]">
      {/* sidebar, desktop */}
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-line bg-paper-2/50 px-4 py-6 lg:flex">
        <div className="px-2">
          <Logo to="/" />
        </div>
        {roleLabel ? <p className="eyebrow mt-8 px-3">{roleLabel}</p> : <div className="mt-8" />}
        <nav className="mt-3 flex-1">
          <ul className="space-y-0.5">
            {nav.map((n) => {
              const on = !profile && active === n.key
              return (
                <li key={n.key}>
                  <button
                    onClick={() => go(n.key)}
                    className={`group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[0.92rem] transition-colors ${on ? 'text-paper' : 'text-ink-2 hover:text-ink'}`}
                  >
                    {on ? <motion.span layoutId="side-active" className="absolute inset-0 rounded-xl bg-ink" transition={{ type: 'spring', stiffness: 420, damping: 36 }} /> : null}
                    <span className="relative transition-transform duration-300 group-hover:translate-x-0.5">
                      <Glyph name={n.glyph} />
                    </span>
                    <span className="relative">{n.label}</span>
                    {n.count ? (
                      <span className={`relative ml-auto rounded-full px-2 py-0.5 font-mono text-[0.68rem] ${on ? 'bg-paper/15 text-paper' : 'bg-paper-3 text-ink-2'}`}>{n.count}</span>
                    ) : null}
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>
        {/* who is signed in: an open row under a hairline, like the dashboard sections */}
        <div className="mt-6 shrink-0 border-t border-line px-2 pt-4">
          <button onClick={openProfile} className="group flex w-full items-center gap-3 text-left" aria-current={profile ? 'page' : undefined}>
            <Avatar name={user.name} src={user.profile?.photo} className={`h-9 w-9 text-xs ${profile ? 'ring-2 ring-ink ring-offset-2 ring-offset-paper' : ''}`} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium group-hover:underline">{user.name}</p>
              <p className="truncate text-xs text-muted">{user.email}</p>
            </div>
          </button>
          <div className="ml-12 mt-2 flex gap-4">
            <button onClick={openProfile} className="link-grow pb-0.5 text-sm text-ink-2 hover:text-ink">
              Profile
            </button>
            <button onClick={signOut} className="link-grow pb-0.5 text-sm text-ink-2 hover:text-rust">
              Sign out
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0 pb-24 lg:pb-0">
        {/* top bar */}
        <header className="sticky top-0 z-30 border-b border-line bg-paper">
          <div className="flex h-16 items-center justify-between gap-4 px-5 sm:px-8">
            <div className="flex items-center gap-3 lg:hidden">
              <LogoMark className="h-8 w-8" />
            </div>
            <p className="hidden font-mono text-xs text-muted lg:block">{today}</p>
            <div className="flex items-center gap-3">
              {actions}
              <NotificationBell nav={nav} onOpen={go} />
              <div className="relative" ref={menuRef}>
                <button onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-label="Account menu" className="rounded-full ring-offset-2 ring-offset-paper transition-shadow hover:ring-2 hover:ring-line">
                  <Avatar name={user.name} src={user.profile?.photo} className="h-9 w-9 text-xs" />
                </button>
                <AnimatePresence>
                  {menu ? (
                    <motion.div
                      role="menu"
                      aria-label="Account"
                      initial={{ clipPath: 'inset(0 0 100% 30% round 20px)' }}
                      animate={{ clipPath: 'inset(0 0 0% 0% round 20px)' }}
                      exit={{ clipPath: 'inset(0 0 100% 30% round 20px)' }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute right-0 top-12 w-72 rounded-[20px] border border-line bg-paper p-2 shadow-[0_24px_48px_-24px_rgba(19,41,29,.5)]"
                    >
                      {/* who is signed in */}
                      <button role="menuitem" onClick={openProfile} className="group flex w-full items-center gap-3 rounded-2xl bg-paper-2 p-3 text-left transition-colors hover:bg-paper-3">
                        <Avatar name={user.name} src={user.profile?.photo} className="h-11 w-11 shrink-0 text-sm" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{user.name}</span>
                          <span className="block truncate text-xs text-muted">{user.email}</span>
                          {roleLabel ? <span className="mt-1.5 inline-block rounded-full bg-paper px-2 py-0.5 text-[0.7rem] text-ink-2 ring-1 ring-inset ring-line">{roleLabel}</span> : null}
                        </span>
                      </button>

                      <div className="mt-1.5 space-y-0.5">
                        <button role="menuitem" onClick={openProfile} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors text-ink-2 hover:bg-paper-2 hover:text-ink">
                          <MenuGlyph d="M10 9.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M4 17c.5-3 3-4.5 6-4.5s5.5 1.5 6 4.5" />
                          Your profile
                        </button>
                        <button role="menuitem" onClick={() => navigate('/')} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors group text-ink-2 hover:bg-paper-2 hover:text-ink">
                          <MenuGlyph d="M3 9.5L10 4l7 5.5 M5 8v8h10V8 M8.5 16v-4h3v4" />
                          Public site
                          <MenuGlyph d="M8 5h7v7 M15 5l-9 9" className="ml-auto h-3.5 w-3.5 text-muted transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                        </button>
                      </div>

                      <div className="mt-1.5 border-t border-line pt-1.5">
                        <button role="menuitem" onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors text-rust hover:bg-rust-pale">
                          <MenuGlyph d="M8 4H4v12h4 M12 6.5L15.5 10 12 13.5 M15.5 10H8" />
                          Sign out
                        </button>
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </header>

        <main className="px-5 py-6 sm:px-8 lg:py-7">
          <div className="mb-6">
            <p className="font-mono text-xs text-muted lg:hidden">{today}</p>
            <h1 className="mt-1 font-display text-[clamp(1.75rem,3vw,2.25rem)] leading-[1.08]">
              {profile ? 'Your profile' : title ?? (user.role === 'company' ? user.profile?.company || 'Company overview' : user.role === 'volunteer' ? 'Field work' : user.adopted > 0 ? 'Your mangroves' : 'Overview')}
            </h1>
            {subtitle && !profile ? <p className="mt-2 max-w-2xl text-ink-2">{subtitle}</p> : null}
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={profile ? 'profile' : active} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
              {profile ? <ProfilePage /> : children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* bottom bar, phones (SRS 3.1: bottom navigation on small screens). Five places at most: with more
          sections than that, the first four and a More button that opens the rest. */}
      <BottomBar nav={nav} active={profile ? null : active} onGo={go} more={more} setMore={setMore} />
    </div>
  )
}

/* ---------- building blocks used by every dashboard ---------- */

export function Panel({ title, meta, action, className = '', children, pad = true }) {
  return (
    <section className={`dashboard-panel ${className}`}>
      {title ? (
        <header className="flex items-start justify-between gap-4 pt-5">
          <div>
            <h2 className="font-medium text-ink">{title}</h2>
            {meta ? <p className="mt-0.5 text-sm text-muted">{meta}</p> : null}
          </div>
          {action}
        </header>
      ) : null}
      <div className={pad ? 'pt-4 pb-2' : ''}>{children}</div>
    </section>
  )
}

export function Stat({ label, value, note, tone }) {
  return (
    <div className="dashboard-stat">
      <p className="text-sm text-muted">{label}</p>
      <p className={`mt-1.5 font-display text-[1.85rem] leading-none ${tone === 'rust' ? 'text-rust' : 'text-ink'}`}>{value}</p>
      {note ? <p className="mt-2 text-xs text-muted">{note}</p> : null}
    </div>
  )
}

export function Upcoming({ section }) {
  return (
    <div className="ruled rounded-[22px] border border-dashed border-line px-6 py-16 text-center">
      <p className="eyebrow">Next on the build list</p>
      <p className="mx-auto mt-3 max-w-md font-display text-2xl">{section.label}</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-ink-2">{section.plan}</p>
    </div>
  )
}

export function TextButton({ children, onClick, className = '' }) {
  return (
    <button onClick={onClick} className={`link-grow shrink-0 pb-0.5 text-sm font-medium text-ink ${className}`}>
      {children}
    </button>
  )
}

function BottomBar({ nav, active, onGo, more, setMore }) {
  const fits = nav.length <= 5
  const bar = fits ? nav : nav.slice(0, 4)
  const rest = fits ? [] : nav.slice(4)
  const inRest = rest.some((n) => n.key === active)
  const restCount = rest.reduce((t, n) => t + (n.count || 0), 0)
  const pick = (key) => {
    setMore(false)
    onGo(key)
  }
  const item = (on) => `relative flex w-full flex-col items-center gap-1 py-2.5 text-[0.7rem] ${on ? 'text-ink' : 'text-muted'}`
  return (
    <div className="lg:hidden">
      <AnimatePresence>
        {more ? (
          <>
            <motion.button
              key="shade"
              aria-label="Close the menu"
              className="fixed inset-0 z-30 bg-ink/30"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMore(false)}
            />
            <motion.ul
              key="sheet"
              className="fixed inset-x-0 bottom-[calc(3.9rem+env(safe-area-inset-bottom))] z-30 mx-3 overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_-10px_30px_-15px_rgba(19,41,29,.4)]"
              initial={{ y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 16, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            >
              {rest.map((n) => (
                <li key={n.key}>
                  <button
                    onClick={() => pick(n.key)}
                    className={`flex w-full items-center gap-3 px-4 py-3.5 text-left text-[0.95rem] ${active === n.key ? 'bg-paper-2 font-medium text-ink' : 'text-ink-2'}`}
                  >
                    <Glyph name={n.glyph} className="h-5 w-5" />
                    {n.label}
                    {n.count ? <span className="ml-auto rounded-full bg-paper-3 px-2 py-0.5 font-mono text-[0.7rem] text-ink-2">{n.count}</span> : null}
                  </button>
                </li>
              ))}
            </motion.ul>
          </>
        ) : null}
      </AnimatePresence>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)]">
        <ul className="flex">
          {bar.map((n) => {
            const on = active === n.key
            return (
              <li key={n.key} className="flex-1">
                <button onClick={() => pick(n.key)} className={item(on)}>
                  {on ? <motion.span layoutId="bottom-active" className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-ink" /> : null}
                  <Glyph name={n.glyph} className="h-5 w-5" />
                  {n.short || n.label}
                  {n.count ? <span className="absolute right-[22%] top-1.5 h-2 w-2 rounded-full bg-rust" aria-hidden="true" /> : null}
                </button>
              </li>
            )
          })}
          {rest.length ? (
            <li className="flex-1">
              <button onClick={() => setMore((v) => !v)} aria-expanded={more} className={item(inRest || more)}>
                {inRest ? <motion.span layoutId="bottom-active" className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-ink" /> : null}
                <Glyph name="more" className="h-5 w-5" />
                {inRest && !more ? rest.find((n) => n.key === active).short || rest.find((n) => n.key === active).label : 'More'}
                {restCount ? <span className="absolute right-[22%] top-1.5 h-2 w-2 rounded-full bg-rust" aria-hidden="true" /> : null}
              </button>
            </li>
          ) : null}
        </ul>
      </nav>
    </div>
  )
}
