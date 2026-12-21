import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { CustomerLayout, StaffLayout, RequireRole } from './components/Layouts.jsx';
import { LoginPage, RegisterPage, ForgotPasswordPage, SetPasswordPage } from './pages/AuthPages.jsx';
import HomePage from './pages/HomePage.jsx';
import AccountsPage from './pages/AccountsPage.jsx';
import BookingPage from './pages/BookingPage.jsx';
import { OrderList, OrderDetail, GatewayPage, ReceiptPage } from './pages/OrderPages.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import CustomersPage from './pages/CustomersPage.jsx';
import PackagesPage from './pages/PackagesPage.jsx';
import DispatchPage from './pages/DispatchPage.jsx';
import { ShootSchedulePage, UploadPage } from './pages/PhotographerPages.jsx';
import PhotoSelectPage from './pages/PhotoSelectPage.jsx';
import ApprovalPage from './pages/ApprovalPage.jsx';
import Placeholder from './pages/Placeholder.jsx';
import { AlbumReviewPage, AlbumWorkPage, AssignPostPage, MyAlbumsPage } from './pages/AlbumPages.jsx';
import { CarePage, DashboardPage, ExportPage, FinishedPhotosPage, ReportsPage } from './pages/FinishPages.jsx';
import DemoInboxPage from './pages/DemoInboxPage.jsx';
import { MENU_NHAN_VIEN } from './menu.js';

const NHAN_VIEN = ['QuanLy', 'Sale', 'NhiepAnh', 'HauKy'];
const MOI_NGUOI = ['KhachHang', ...NHAN_VIEN];

// Các màn hình quản trị đã hoàn thành; còn lại hiển thị Placeholder theo đợt
const DA_XONG = {
  '/quan-tri/tai-khoan': <AccountsPage />,
  '/quan-tri/don-hang': <OrderList staff />,
  '/quan-tri/khach-hang': <CustomersPage />,
  '/quan-tri/goi-dich-vu': <PackagesPage />,
  '/quan-tri/dieu-phoi': <DispatchPage />,
  '/quan-tri/phe-duyet': <ApprovalPage />,
  '/quan-tri/lich-chup': <ShootSchedulePage />,
  '/quan-tri/tai-anh': <UploadPage />,
  '/quan-tri/phan-cong-hau-ky': <AssignPostPage />,
  '/quan-tri/album': <MyAlbumsPage />,
  '/quan-tri/xuat-file': <ExportPage />,
  '/quan-tri/cham-soc': <CarePage />,
  '/quan-tri/bao-cao': <ReportsPage />,
};

function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Navigate to={user.trangChu} replace /> : children;
}

// Trang gốc /quan-tri: chuyển tới trang đầu tiên phù hợp vai trò
function StaffIndex() {
  const { user } = useAuth();
  if (user.vaiTro === 'QuanLy') return <DashboardPage />;
  return <Navigate to={user.trangChu} replace />;
}

const K = (el) => <RequireRole roles={['KhachHang']}>{el}</RequireRole>;

export default function App() {
  const staffItems = MENU_NHAN_VIEN.flatMap((g) => g.items).filter((i) => i.path !== '/quan-tri');
  return (
    <Routes>
      <Route path="/dang-nhap" element={<GuestOnly><LoginPage /></GuestOnly>} />
      <Route path="/dang-ky" element={<GuestOnly><RegisterPage /></GuestOnly>} />
      <Route path="/quen-mat-khau" element={<ForgotPasswordPage />} />
      <Route path="/dat-mat-khau" element={<SetPasswordPage />} />
      <Route path="/cong-thanh-toan" element={<GatewayPage />} />
      <Route path="/hop-thu-demo" element={<DemoInboxPage />} />
      <Route path="/phieu-thu/:id" element={<RequireRole roles={MOI_NGUOI}><ReceiptPage /></RequireRole>} />

      <Route element={<CustomerLayout />}>
        <Route index element={<HomePage />} />
        <Route path="/dat-lich" element={K(<BookingPage />)} />
        <Route path="/don-cua-toi" element={K(<OrderList />)} />
        <Route path="/don-cua-toi/:id" element={K(<OrderDetail />)} />
        <Route path="/don-cua-toi/:id/chon-anh" element={K(<PhotoSelectPage />)} />
        <Route path="/don-cua-toi/:id/album/:idAlbum" element={K(<AlbumReviewPage />)} />
        <Route path="/don-cua-toi/:id/thanh-pham" element={K(<FinishedPhotosPage />)} />
        <Route path="/tai-khoan" element={K(<ProfilePage />)} />
      </Route>

      <Route path="/quan-tri" element={<RequireRole roles={NHAN_VIEN}><StaffLayout /></RequireRole>}>
        <Route index element={<StaffIndex />} />
        <Route path="don-hang/tao" element={<RequireRole roles={['Sale']}><BookingPage staff /></RequireRole>} />
        <Route path="don-hang/:id" element={<RequireRole roles={['Sale']}><OrderDetail staff /></RequireRole>} />
        <Route path="ho-so" element={<ProfilePage />} />
        <Route path="album/:id" element={<RequireRole roles={['HauKy', 'Sale']}><AlbumWorkPage /></RequireRole>} />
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
