import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/useTheme';
import { formatRoleLabel } from '../utils/authHelpers';

function getInitials(name, username) {
  const source = (name || username || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function DashboardShell({
  portalLabel,
  portalBadge,
  navItems,
  logoutRedirect = '/login',
}) {
  const { user, logout } = useAuth();
  const { resolvedTheme, toggleDarkMode } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeItem = navItems.find(
    (item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`),
  );
  const headerTitle = /^\/(user|admin)\/evidence\/[^/]+$/.test(location.pathname)
    ? 'Evidence Details'
    : /^\/(user|admin)\/cases\/[^/]+$/.test(location.pathname)
      ? 'Case Details'
      : activeItem?.label || 'Dashboard';

  const handleLogout = () => {
    logout();
    navigate(logoutRedirect, { replace: true });
  };

  const renderSidebarContent = ({ isMobile = false }) => {
    const compact = collapsed && !isMobile;

    return (
      <div className="flex flex-col h-full bg-[#0B1220] text-slate-200 border-r border-slate-800/90">
        {/* Brand */}
        <div
          className={`h-16 px-4 flex items-center border-b border-slate-800/90 shrink-0 ${
            compact ? 'justify-center' : 'justify-between gap-2'
          }`}
        >
          <Link
            to={navItems[0]?.to || '/'}
            className="flex items-center gap-3 min-w-0"
            onClick={() => isMobile && setMobileOpen(false)}
          >
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center shadow-lg shadow-blue-900/40 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            {!compact && (
              <div className="min-w-0 leading-tight">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-blue-400 truncate">
                  {portalBadge}
                </span>
                <span className="block text-sm font-bold text-white truncate">
                  EvidenceVault
                </span>
              </div>
            )}
          </Link>

          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Close sidebar"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1" aria-label={portalLabel}>
          {!compact && (
            <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
              {portalLabel}
            </p>
          )}
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={compact ? item.label : undefined}
                onClick={() => isMobile && setMobileOpen(false)}
                className={({ isActive }) =>
                  `group flex items-center rounded-lg text-sm font-medium transition-all duration-150 ${
                    compact ? 'justify-center p-2.5' : 'gap-3 px-3 py-2.5'
                  } ${
                    isActive
                      ? 'bg-blue-600/20 text-blue-300 border border-blue-500/35 shadow-sm shadow-blue-950/50'
                      : 'text-slate-400 border border-transparent hover:bg-slate-800/70 hover:text-slate-100'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                        isActive ? 'text-blue-400' : 'text-slate-500 group-hover:text-slate-200'
                      }`}
                    />
                    {!compact && <span className="truncate">{item.label}</span>}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom User Card + Collapse Control */}
        <div className="p-3 border-t border-slate-800/90 space-y-2 shrink-0">
          {!compact && user && (
            <div className="px-3 py-2.5 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-blue-600/25 border border-blue-500/40 text-blue-300 text-xs font-bold flex items-center justify-center shrink-0">
                {getInitials(user.full_name, user.username)}
              </div>
              <div className="min-w-0 leading-tight">
                <p className="text-xs font-semibold text-white truncate">
                  {user.full_name || user.username}
                </p>
                <p className="text-[11px] text-slate-400 truncate">
                  {formatRoleLabel(user.role)}
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleLogout}
            title={compact ? 'Logout' : undefined}
            className={`w-full flex items-center rounded-lg text-sm font-medium text-slate-300 hover:text-red-300 hover:bg-red-950/40 border border-transparent hover:border-red-900/50 transition-colors cursor-pointer ${
              compact ? 'justify-center p-2.5' : 'gap-3 px-3 py-2.5'
            }`}
          >
            <LogOut className="w-[18px] h-[18px] shrink-0" />
            {!compact && <span>Logout</span>}
          </button>

          {!isMobile && (
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              className={`w-full flex items-center rounded-lg text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 transition-colors cursor-pointer ${
                compact ? 'justify-center p-2' : 'justify-between px-3 py-2'
              }`}
              aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {!compact && <span>Collapse sidebar</span>}
              {compact ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="dashboard-root min-h-screen flex bg-[#F1F5F9] text-slate-900 font-sans">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-[78px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent({ isMobile: false })}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full shadow-2xl">
            {renderSidebarContent({ isMobile: true })}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Header */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 border border-slate-200 cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {headerTitle}
              </h1>
              <p className="hidden sm:block text-[11px] text-slate-500 truncate">
                Secure Digital Evidence Preservation Platform
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={toggleDarkMode}
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
              title={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label="Toggle dark mode"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
              {formatRoleLabel(user?.role)}
            </span>

            <div className="flex items-center gap-2.5 pl-2 sm:pl-3 sm:border-l sm:border-slate-200">
              <div className="w-8 h-8 rounded-full bg-[#0F172A] text-blue-300 text-xs font-bold flex items-center justify-center shrink-0">
                {getInitials(user?.full_name, user?.username)}
              </div>
              <div className="hidden md:block leading-tight text-right">
                <p className="text-xs font-semibold text-slate-900">
                  {user?.full_name || user?.username}
                </p>
                <p className="text-[11px] text-slate-500">@{user?.username}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-red-50 hover:text-red-700 border border-slate-200 hover:border-red-200 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        {/* Nested Route Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
