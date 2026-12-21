import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { CustomerLayout, StaffLayout, RequireRole } from './components/Layouts.jsx';
import { LoginPage, RegisterPage, ForgotPasswordPage, SetPasswordPage } from './pages/AuthPages.jsx';
import HomePage from './pages/HomePage.jsx';
import AccountsPage from './pages/AccountsPage.jsx';
import Placeholder from './pages/Placeholder.jsx';
import { MENU_NHAN_VIEN, MENU_KHACH } from './menu.js';

const NHAN_VIEN = ['QuanLy', 'Sale', 'NhiepAnh', 'HauKy'];

// Các màn hình đã hoàn thành; còn lại hiển thị Placeholder theo đợt
const DA_XONG = {
  '/quan-tri/tai-khoan': <AccountsPage />,
};

function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Navigate to={user.trangChu} replace /> : children;
}

// Trang gốc /quan-tri: chuyển tới trang đầu tiên phù hợp vai trò
function StaffIndex() {
  const { user } = useAuth();
  if (user.vaiTro === 'QuanLy') return <Placeholder title="Bảng điều khiển" dot={5} moTa="Tổng quan đơn hàng, doanh thu và công việc trong ngày." />;
  return <Navigate to={user.trangChu} replace />;
}

export default function App() {
  const staffItems = MENU_NHAN_VIEN.flatMap((g) => g.items).filter((i) => i.path !== '/quan-tri');
  return (
    <Routes>
      <Route path="/dang-nhap" element={<GuestOnly><LoginPage /></GuestOnly>} />
      <Route path="/dang-ky" element={<GuestOnly><RegisterPage /></GuestOnly>} />
      <Route path="/quen-mat-khau" element={<ForgotPasswordPage />} />
      <Route path="/dat-mat-khau" element={<SetPasswordPage />} />

      <Route element={<CustomerLayout />}>
        <Route index element={<HomePage />} />
        {MENU_KHACH.filter((m) => m.path !== '/').map((m) => (
          <Route key={m.path} path={m.path} element={
            <RequireRole roles={['KhachHang']}><Placeholder title={m.label} dot={m.dot} /></RequireRole>
          } />
        ))}
      </Route>

      <Route path="/quan-tri" element={<RequireRole roles={NHAN_VIEN}><StaffLayout /></RequireRole>}>
        <Route index element={<StaffIndex />} />
        {staffItems.map((i) => (
          <Route key={i.path} path={i.path.replace('/quan-tri/', '')} element={
            <RequireRole roles={i.roles}>{DA_XONG[i.path] || <Placeholder title={i.label} dot={i.dot} />}</RequireRole>
          } />
        ))}
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
