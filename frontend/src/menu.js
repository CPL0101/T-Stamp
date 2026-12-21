// Menu quản trị theo vai trò (khớp mục IV – Thiết kế giao diện của báo cáo).
// "dot" = đợt xây dựng; màn hình của đợt chưa làm hiển thị trang "Đang xây dựng".
// Quản lý studio thấy mọi mục của Sale (kế thừa quyền).
export const MENU_NHAN_VIEN = [
  { nhom: 'Tổng quan', items: [
    { path: '/quan-tri', label: 'Bảng điều khiển', icon: '◧', roles: ['QuanLy'], dot: 5, end: true },
  ]},
  { nhom: 'Kinh doanh', items: [
    { path: '/quan-tri/don-hang', label: 'Đơn hàng', icon: '▤', roles: ['Sale'], dot: 2 },
    { path: '/quan-tri/khach-hang', label: 'Khách hàng', icon: '☺', roles: ['Sale'], dot: 2 },
    { path: '/quan-tri/cham-soc', label: 'Chăm sóc khách hàng', icon: '✉', roles: ['Sale'], dot: 5 },
  ]},
  { nhom: 'Điều hành', items: [
    { path: '/quan-tri/dieu-phoi', label: 'Điều phối lịch chụp', icon: '▦', roles: ['QuanLy'], dot: 2 },
    { path: '/quan-tri/phan-cong-hau-ky', label: 'Phân công hậu kỳ', icon: '⇄', roles: ['QuanLy'], dot: 4 },
    { path: '/quan-tri/phe-duyet', label: 'Phê duyệt', icon: '✓', roles: ['QuanLy'], dot: 3 },
    { path: '/quan-tri/goi-dich-vu', label: 'Gói & dịch vụ phụ trợ', icon: '◈', roles: ['QuanLy'], dot: 2 },
    { path: '/quan-tri/tai-khoan', label: 'Tài khoản & phân quyền', icon: '⚿', roles: ['QuanLy'], dot: 1 },
    { path: '/quan-tri/bao-cao', label: 'Báo cáo', icon: '▲', roles: ['QuanLy'], dot: 5 },
  ]},
  { nhom: 'Nhiếp ảnh', items: [
    { path: '/quan-tri/lich-chup', label: 'Lịch chụp của tôi', icon: '◷', roles: ['NhiepAnh'], dot: 3 },
    { path: '/quan-tri/tai-anh', label: 'Tải ảnh lên', icon: '⇪', roles: ['NhiepAnh'], dot: 3 },
  ]},
  { nhom: 'Hậu kỳ', items: [
    { path: '/quan-tri/album', label: 'Album được giao', icon: '❒', roles: ['HauKy'], dot: 4 },
    { path: '/quan-tri/xuat-file', label: 'Xuất file in', icon: '⎙', roles: ['HauKy'], dot: 5 },
  ]},
];

export function menuCho(vaiTro) {
  const coQuyen = (roles) => roles.includes(vaiTro) || (vaiTro === 'QuanLy' && roles.includes('Sale'));
  return MENU_NHAN_VIEN
    .map((g) => ({ ...g, items: g.items.filter((i) => coQuyen(i.roles)) }))
    .filter((g) => g.items.length);
}

export const MENU_KHACH = [
  { path: '/', label: 'Gói chụp', end: true },
  { path: '/dat-lich', label: 'Đặt lịch', dot: 2 },
  { path: '/don-cua-toi', label: 'Đơn của tôi', dot: 2 },
];
