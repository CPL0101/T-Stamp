import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth, TEN_VAI_TRO } from '../auth.jsx';

// Nút "Đổi vai trò nhanh" – chỉ hiện khi backend bật DEMO_MODE (phục vụ buổi bảo vệ)
export default function DemoSwitcher() {
  const { user, loginDemo, logout } = useAuth();
  const navigate = useNavigate();
  const [ds, setDs] = useState(null);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    api('/demo/tai-khoan').then(setDs).catch(() => setDs(null));
  }, []);

  if (!ds || !ds.length) return null;

  const chon = async (email) => {
    setErr('');
    try {
      const u = await loginDemo(email);
      setOpen(false);
      navigate(u.trangChu);
    } catch (e) { setErr(e.message); }
  };

  const napLai = async () => {
    if (!window.confirm('Nạp lại dữ liệu mẫu? Mọi đơn, tài khoản tự tạo và ảnh tải lên sẽ bị xóa.')) return;
    setErr('');
    try {
      await api('/demo/nap-lai-du-lieu', { method: 'POST' });
      logout();
      window.location.href = '/dang-nhap';
    } catch (e) { setErr(e.message); }
  };

  return (
    <div className={`demo-switch ${open ? 'open' : ''}`}>
      {open && (
        <div className="demo-panel">
          <div className="demo-title">Đổi vai trò nhanh <span className="muted">(chế độ demo)</span></div>
          {ds.map((a) => (
            <button key={a.Email} className={`demo-item ${user?.email === a.Email ? 'active' : ''}`} onClick={() => chon(a.Email)}>
              <span className={`role-dot r-${a.VaiTro}`} />
              <span><b>{a.HoTen}</b><small>{TEN_VAI_TRO[a.VaiTro]} · {a.Email}</small></span>
            </button>
          ))}
          <a className="demo-inbox" href="/hop-thu-demo" target="_blank" rel="noreferrer">📬 Hộp thư demo (email của tài khoản demo)</a>
          {user?.vaiTro === 'QuanLy' && (
            <button className="demo-inbox demo-reset" onClick={napLai}>↺ Nạp lại dữ liệu mẫu</button>
          )}
          {err && <div className="alert error">{err}</div>}
        </div>
      )}
      <button className="demo-fab" onClick={() => setOpen(!open)} title="Đổi vai trò nhanh">
        {open ? '✕' : '⇆'} <span>Vai trò</span>
      </button>
    </div>
  );
}
