import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import axiosClient, { TOKEN_STORAGE_KEY, extractApiError } from '../api/axiosClient';
import { ROLES } from '../utils/authHelpers';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!storedToken) {
      clearSession();
      setLoading(false);
      return null;
    }
    try {
      const { data } = await axiosClient.get('/api/auth/me');
      setToken(storedToken);
      setUser(data);
      return data;
    } catch {
      clearSession();
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  // Verify existing token with FastAPI backend on initial mount
  useEffect(() => {
    let active = true;
    const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!storedToken) {
      return undefined;
    }

    axiosClient
      .get('/api/auth/me')
      .then(({ data }) => {
        if (!active) return;
        setToken(storedToken);
        setUser(data);
      })
      .catch(() => {
        if (!active) return;
        clearSession();
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [clearSession]);

  // Listen for 401 unauthorized events broadcast by Axios interceptor
  useEffect(() => {
    const handleUnauthorized = () => clearSession();
    window.addEventListener('dep:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('dep:unauthorized', handleUnauthorized);
  }, [clearSession]);

  const performLogin = useCallback(
    async ({ username, password }, expectedRole) => {
      try {
        const { data } = await axiosClient.post('/api/auth/login', {
          username: username.trim(),
          password,
        });
        const loggedInUser = data?.user;
        const accessToken = data?.access_token;

        if (!accessToken || !loggedInUser) {
          throw new Error('Authentication server returned an incomplete response.');
        }

        if (expectedRole && loggedInUser.role !== expectedRole) {
          clearSession();
          if (expectedRole === ROLES.ADMIN) {
            return {
              ok: false,
              error:
                'Access denied. Administrator credentials are required for the Admin Portal.',
            };
          }
          return {
            ok: false,
            error:
              'This account is an Administrator account. Please sign in through the Admin Login portal.',
          };
        }

        localStorage.setItem(TOKEN_STORAGE_KEY, accessToken);
        setToken(accessToken);
        setUser(loggedInUser);
        return { ok: true, user: loggedInUser };
      } catch (error) {
        clearSession();
        return {
          ok: false,
          error: extractApiError(error, 'Invalid username or password.'),
        };
      }
    },
    [clearSession],
  );

  const loginUser = useCallback(
    (credentials) => performLogin(credentials, ROLES.USER),
    [performLogin],
  );

  const loginAdmin = useCallback(
    (credentials) => performLogin(credentials, ROLES.ADMIN),
    [performLogin],
  );

  const registerUser = useCallback(async ({ full_name, username, email, password }) => {
    try {
      // Normal user registration only — never allow admin role assignment from UI
      const { data } = await axiosClient.post('/api/auth/register', {
        full_name: full_name.trim(),
        username: username.trim(),
        email: email.trim().toLowerCase(),
        password,
        role: ROLES.USER,
      });
      return { ok: true, user: data };
    } catch (error) {
      return {
        ok: false,
        error: extractApiError(error, 'Registration failed. Please check your details.'),
      };
    }
  }, []);

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(user && token),
      loading,
      loginUser,
      loginAdmin,
      registerUser,
      logout,
      refreshUser,
    }),
    [user, token, loading, loginUser, loginAdmin, registerUser, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
