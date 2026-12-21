import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, tokenStore } from './api.js';

const AuthContext = createContext(null);

export const TEN_VAI_TRO = {
  KhachHang: 'Khách hàng',
  QuanLy: 'Quản lý studio',
  Sale: 'Sale',
  NhiepAnh: 'Nhiếp ảnh viên',
  HauKy: 'Hậu kỳ',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) { setUser(null); setLoading(false); return; }
    try { setUser(await api('/auth/me')); }
    catch { tokenStore.clear(); setUser(null); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    const onLogout = () => { tokenStore.clear(); setUser(null); };
    window.addEventListener('tstamp:logout', onLogout);
    return () => window.removeEventListener('tstamp:logout', onLogout);
  }, []);

  const applySession = (data) => { tokenStore.set(data.token); setUser(data.user); return data.user; };

  const login = async (email, matKhau) => applySession(await api('/auth/dang-nhap', { method: 'POST', body: { email, matKhau } }));
  const loginDemo = async (email) => applySession(await api('/demo/dang-nhap-nhanh', { method: 'POST', body: { email } }));
  const logout = () => { tokenStore.clear(); setUser(null); };

  return (
    <AuthContext.Provider value={{ user, loading, login, loginDemo, logout, applySession, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

// Nhân viên dùng khu vực /quan-tri, khách hàng dùng khu vực website
export const laNhanVien = (u) => u && u.vaiTro !== 'KhachHang';
