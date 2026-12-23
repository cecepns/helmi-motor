import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { API_ENDPOINTS } from '@/utils/endpoints';
import { requestGet, requestPost } from '@/utils/request';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('hmfs_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem('hmfs_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await requestGet(API_ENDPOINTS.AUTH.PROFILE);
      if (res.success) {
        setUser(res.data);
        localStorage.setItem('hmfs_user', JSON.stringify(res.data));
      }
    } catch {
      localStorage.removeItem('hmfs_token');
      localStorage.removeItem('hmfs_user');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const login = async (credentials) => {
    const res = await requestPost(API_ENDPOINTS.AUTH.LOGIN, credentials);
    if (res.success) {
      localStorage.setItem('hmfs_token', res.data.token);
      localStorage.setItem('hmfs_user', JSON.stringify(res.data.user));
      setUser(res.data.user);
    }
    return res;
  };

  const logout = () => {
    localStorage.removeItem('hmfs_token');
    localStorage.removeItem('hmfs_user');
    setUser(null);
  };

  const isGlobalRole = user?.role === 'owner' || user?.role === 'kantor_pusat';

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshProfile, isGlobalRole }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider');
  }
  return context;
}
