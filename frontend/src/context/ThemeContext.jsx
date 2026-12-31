import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ThemeContext } from './useTheme';

const STORAGE_KEYS = {
  userTheme: 'ev_theme_mode_user',
  adminTheme: 'ev_theme_mode_admin',
  density: 'ev_table_density',
  autoRefresh: 'ev_settings_auto_refresh',
  utcMode: 'ev_prefer_utc_time',
};

function readInitial(key, fallback) {
  try {
    const val = window.localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
}

function normalizeThemeMode(val) {
  return ['light', 'dark', 'system'].includes(val) ? val : 'light';
}

function getSystemPrefersDark() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function ThemeProvider({ children }) {
  const { pathname } = useLocation();

  // Strictly separate portal scopes: 'admin' | 'user' | 'public'
  const portalScope = pathname.startsWith('/admin')
    ? 'admin'
    : pathname.startsWith('/user')
      ? 'user'
      : 'public';

  const [userThemeMode, setUserThemeMode] = useState(() =>
    normalizeThemeMode(readInitial(STORAGE_KEYS.userTheme, 'light')),
  );
  const [adminThemeMode, setAdminThemeMode] = useState(() =>
    normalizeThemeMode(readInitial(STORAGE_KEYS.adminTheme, 'light')),
  );
  const [systemDark, setSystemDark] = useState(getSystemPrefersDark);

  const [density, setDensity] = useState(() => {
    const saved = readInitial(STORAGE_KEYS.density, 'comfortable');
    return saved === 'compact' ? 'compact' : 'comfortable';
  });
  const [autoRefreshSec, setAutoRefreshSec] = useState(() => {
    const num = Number(readInitial(STORAGE_KEYS.autoRefresh, '0'));
    return [0, 15, 30, 60].includes(num) ? num : 0;
  });
  const [preferUtc, setPreferUtc] = useState(
    () => readInitial(STORAGE_KEYS.utcMode, 'false') === 'true',
  );

  // Track OS theme preference changes when either portal uses 'system'
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Active theme mode strictly follows the current portal scope
  const activeThemeMode =
    portalScope === 'admin'
      ? adminThemeMode
      : portalScope === 'user'
        ? userThemeMode
        : 'light';

  const resolvedTheme =
    portalScope === 'public'
      ? 'light'
      : activeThemeMode === 'system'
        ? systemDark
          ? 'dark'
          : 'light'
        : activeThemeMode;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedTheme === 'dark');
    root.setAttribute('data-theme', resolvedTheme);
    root.setAttribute('data-portal', portalScope);
  }, [resolvedTheme, portalScope]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.userTheme, userThemeMode);
    } catch {
      // ignore storage quota errors
    }
  }, [userThemeMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.adminTheme, adminThemeMode);
    } catch {
      // ignore storage quota errors
    }
  }, [adminThemeMode]);

  useEffect(() => {
    document.documentElement.setAttribute('data-density', density);
    try {
      window.localStorage.setItem(STORAGE_KEYS.density, density);
    } catch {
      // ignore
    }
  }, [density]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.autoRefresh, String(autoRefreshSec));
    } catch {
      // ignore
    }
  }, [autoRefreshSec]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.utcMode, String(preferUtc));
    } catch {
      // ignore
    }
  }, [preferUtc]);

  const value = useMemo(() => {
    const setThemeForScope = (nextMode) => {
      const normalized = normalizeThemeMode(nextMode);
      if (portalScope === 'admin') {
        setAdminThemeMode(normalized);
      } else if (portalScope === 'user') {
        setUserThemeMode(normalized);
      }
    };

    return {
      portalScope,
      // Active portal theme controls (isolated per portal)
      themeMode: activeThemeMode,
      setThemeMode: setThemeForScope,
      resolvedTheme,
      toggleDarkMode: () => setThemeForScope(resolvedTheme === 'dark' ? 'light' : 'dark'),
      // Explicit scope accessors when needed
      userThemeMode,
      setUserThemeMode: (mode) => setUserThemeMode(normalizeThemeMode(mode)),
      adminThemeMode,
      setAdminThemeMode: (mode) => setAdminThemeMode(normalizeThemeMode(mode)),
      density,
      setDensity,
      autoRefreshSec,
      setAutoRefreshSec,
      preferUtc,
      setPreferUtc,
    };
  }, [
    portalScope,
    activeThemeMode,
    resolvedTheme,
    userThemeMode,
    adminThemeMode,
    density,
    autoRefreshSec,
    preferUtc,
  ]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
