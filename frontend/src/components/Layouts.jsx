import { useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, TEN_VAI_TRO, laNhanVien } from '../auth.jsx';
import { menuCho, MENU_KHACH } from '../menu.js';
import DemoSwitcher from './DemoSwitcher.jsx';
import { NotificationBell } from './common.jsx';

export function Logo({ light }) {
  return (
    <Link to="/" className={`logo ${light ? 'logo-light' : ''}`}>
      <span className="logo-mark">T</span>
      <span className="logo-text">T-STAMP<small>STUDIO</small></span>
    </Link>
  );
}

// Chặn truy cập theo vai trò ở giao diện (backend cũng kiểm tra lại)
export function RequireRole({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="page-loading">Đang tải…</div>;
  if (!user) return <Navigate to="/dang-nhap" replace state={{ from: location.pathname + location.search }} />;
  const ok = roles.includes(user.vaiTro) || (user.vaiTro === 'QuanLy' && roles.includes('Sale'));
  if (!ok) return <KhongCoQuyen />;
  return children;
}

function KhongCoQuyen() {
  const { user } = useAuth();
  return (
    <div className="empty-state">
      <div className="empty-icon">⚠</div>
      <h2>Bạn không có quyền truy cập trang này</h2>
      <p>Vai trò hiện tại: <b>{TEN_VAI_TRO[user.vaiTro]}</b></p>
      <Link className="btn" to={user.trangChu}>Về trang của tôi</Link>
    </div>
  );
}

function UserMenu({ dark }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  const hoSo = user.vaiTro === 'KhachHang' ? '/tai-khoan' : '/quan-tri/ho-so';
  return (
    <div className={`user-menu ${dark ? 'dark' : ''}`}>
      <NotificationBell />
      <Link to={hoSo} className="avatar" title="Tài khoản của tôi">{user.hoTen?.split(' ').pop()?.[0] || '?'}</Link>
      <Link to={hoSo} className="user-info">
        <b>{user.hoTen}</b>
        <span>{TEN_VAI_TRO[user.vaiTro]}</span>
      </Link>
      <button className="btn-ghost small" onClick={() => { logout(); navigate('/dang-nhap'); }}>Đăng xuất</button>
    </div>
  );
}

// ---------------------------------------------------------------- Website khách hàng
export function CustomerLayout() {
  const { user } = useAuth();
  return (
    <div className="site">
      <header className="site-header">
        <Logo />
        <nav className="site-nav">
          {MENU_KHACH.map((m) => (
            <NavLink key={m.path} to={m.path} end={m.end}>{m.label}</NavLink>
          ))}
          {laNhanVien(user) && <NavLink to={user.trangChu}>Trang quản trị →</NavLink>}
        </nav>
        {user ? <UserMenu /> : (
          <div className="site-auth">
            <Link to="/dang-nhap" className="btn-ghost">Đăng nhập</Link>
            <Link to="/dang-ky" className="btn">Đăng ký</Link>
          </div>
        )}
      </header>
      <main className="site-main"><Outlet /></main>
      <footer className="site-footer">
        <Logo light />
        <p>Studio chụp ảnh cưới, kỷ yếu · Studio 08:00–21:00 · Ngoại cảnh đến 23:00</p>
        <p className="muted">Đồ án môn Nhập môn Công nghệ phần mềm – Nhóm 6 – PTIT HCM</p>
      </footer>
      <DemoSwitcher />
    </div>
  );
}

// ---------------------------------------------------------------- Khu vực nhân viên
export function StaffLayout() {
  const { user } = useAuth();
  const nhom = menuCho(user.vaiTro);
  const [moMenu, setMoMenu] = useState(false); // chỉ có tác dụng trên màn hình hẹp
  return (
    <div className="admin">
      <aside className={`sidebar ${moMenu ? 'open' : ''}`}>
        <Logo light />
        <button type="button" className="menu-toggle" aria-expanded={moMenu} onClick={() => setMoMenu(!moMenu)}>{moMenu ? '✕ Đóng' : '☰ Menu'}</button>
        <div className="role-badge">{TEN_VAI_TRO[user.vaiTro]}</div>
        <nav>
          {nhom.map((g) => (
            <div key={g.nhom} className="nav-group">
              <div className="nav-group-title">{g.nhom}</div>
              {g.items.map((i) => (
                <NavLink key={i.path} to={i.path} end={i.end} className="nav-item" onClick={() => setMoMenu(false)}>
                  <span className="nav-icon">{i.icon}</span>{i.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <Link to="/" className="nav-item back-site">↩ Xem website khách hàng</Link>
      </aside>
      <div className="admin-body">
        <header className="topbar">
          <div className="topbar-title">Hệ thống quản lý T-Stamp Studio</div>
          <UserMenu dark />
        </header>
        <main className="admin-main"><Outlet /></main>
      </div>
      <DemoSwitcher />
    </div>
  );
}
