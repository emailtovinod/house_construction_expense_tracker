import React, { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

const NAV = [
  { to: '/', label: 'Dashboard', icon: '🏠' },
  { to: '/expenses', label: 'Expenses', icon: '💸' },
  { to: '/vendors', label: 'Vendors', icon: '👷' },
  { to: '/analytics', label: 'Analytics', icon: '📊' },
  { to: '/import', label: 'Import', icon: '📥' },
  { to: '/reports', label: 'Reports', icon: '📁' },
  { to: '/settings', label: 'Settings', icon: '⚙️' },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const onLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-full bg-slate-50">
      {/* Sidebar (desktop) */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:border-r md:border-slate-200 md:bg-white">
        <div className="flex h-16 items-center gap-2 border-b border-slate-200 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white font-bold">B</div>
          <div>
            <div className="text-sm font-semibold text-slate-900">BuildLedger</div>
            <div className="text-[10px] uppercase tracking-wide text-slate-400">Construction Tracker</div>
          </div>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
                }`
              }
            >
              <span aria-hidden="true">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-3">
          <div className="truncate text-xs text-slate-500">Signed in as</div>
          <div className="truncate text-sm font-semibold text-slate-800">{user?.name}</div>
          <button onClick={onLogout} className="mt-2 btn-ghost w-full justify-start text-xs">
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 md:hidden">
          <button onClick={() => setOpen((v) => !v)} aria-label="Menu" className="rounded-lg p-2 hover:bg-slate-100">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="4" x2="20" y1="6" y2="6" />
              <line x1="4" x2="20" y1="12" y2="12" />
              <line x1="4" x2="20" y1="18" y2="18" />
            </svg>
          </button>
          <Link to="/" className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-600 text-white text-sm font-bold">B</div>
            <span className="text-sm font-semibold">BuildLedger</span>
          </Link>
          <Link to="/expenses/new" className="rounded-full bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white">+ Add</Link>
        </header>

        {/* Mobile drawer */}
        {open && (
          <div className="fixed inset-0 z-30 bg-slate-900/40 md:hidden" onClick={() => setOpen(false)}>
            <nav
              className="absolute left-0 top-0 h-full w-72 bg-white p-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white font-bold">B</div>
                <div className="text-sm font-semibold">BuildLedger</div>
              </div>
              {NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-700'
                    }`
                  }
                >
                  <span>{item.icon}</span>{item.label}
                </NavLink>
              ))}
              <button onClick={onLogout} className="mt-3 btn-ghost w-full justify-start">Sign out</button>
            </nav>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 md:p-8 pb-24 md:pb-8">{children}</main>

        {/* Mobile bottom nav */}
        <nav className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-slate-200 bg-white md:hidden">
          {NAV.slice(0, 5).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium ${
                  isActive ? 'text-brand-600' : 'text-slate-500'
                }`
              }
            >
              <span className="text-base">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Floating add (mobile) */}
        <Link
          to="/expenses/new"
          className="fixed bottom-20 right-4 z-10 flex h-14 w-14 items-center justify-center rounded-full bg-brand-600 text-2xl font-bold text-white shadow-lg md:hidden"
          aria-label="Add expense"
        >
          +
        </Link>
      </div>
    </div>
  );
}
