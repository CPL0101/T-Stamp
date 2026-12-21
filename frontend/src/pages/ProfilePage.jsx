// Tài khoản của tôi: xem/sửa thông tin (khách hàng) và đổi mật khẩu (mọi vai trò)
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAuth, TEN_VAI_TRO } from '../auth.jsx';
import { Msg, fmtNgayGio } from '../components/common.jsx';

const TEN_NGUON = { Website: 'Website', Facebook: 'Facebook', Zalo: 'Zalo', DienThoai: 'Điện thoại', TrucTiep: 'Trực tiếp' };

export default function ProfilePage() {
  const { user, refresh } = useAuth();
  const laKhach = user.vaiTro === 'KhachHang';
  const [hs, setHs] = useState(null);
  const [hoTen, setHoTen] = useState('');
  const [mk, setMk] = useState({ matKhauCu: '', matKhauMoi: '', xacNhan: '' });
  const [msg, setMsg] = useState(null);
  const [msgMk, setMsgMk] = useState(null);

  useEffect(() => {
    if (laKhach) api('/khach-hang/toi').then((d) => { setHs(d); setHoTen(d.HoTen); });
  }, [laKhach]);

  const luu = async (e) => {
    e.preventDefault();
    try { setMsg({ type: 'success', text: (await api('/khach-hang/toi', { method: 'PATCH', body: { hoTen } })).message }); refresh(); }
    catch (e2) { setMsg({ text: e2.message }); }
  };
  const doiMk = async (e) => {
    e.preventDefault();
    if (mk.matKhauMoi !== mk.xacNhan) return setMsgMk({ text: 'Xác nhận mật khẩu không khớp' });
    try {
      setMsgMk({ type: 'success', text: (await api('/auth/doi-mat-khau', { method: 'POST', body: mk })).message });
      setMk({ matKhauCu: '', matKhauMoi: '', xacNhan: '' });
    } catch (e2) { setMsgMk({ text: e2.message }); }
  };

  return (
    <div className="page narrow">
      <h1>Tài khoản của tôi</h1>
      <div className="card">
        <h3>Thông tin</h3>
        <dl className="info-list">
          <dt>Email đăng nhập</dt><dd>{user.email}</dd>
          <dt>Số điện thoại</dt><dd>{user.soDienThoai}</dd>
          <dt>Vai trò</dt><dd>{TEN_VAI_TRO[user.vaiTro]}</dd>
          {hs && <>
            <dt>Ngày tạo tài khoản</dt><dd>{fmtNgayGio(hs.NgayTaoTaiKhoan)}</dd>
            <dt>Đồng ý xử lý dữ liệu cá nhân</dt><dd>{hs.NgayDongY ? fmtNgayGio(hs.NgayDongY) : '—'}</dd>
            <dt>Nguồn</dt><dd>{TEN_NGUON[hs.NguonKhach] || '—'}</dd>
            <dt>Điểm tích lũy</dt><dd>{hs.DiemTichLuy} điểm</dd>
            <dt>Số đơn hàng</dt><dd>{hs.SoDon}</dd>
          </>}
        </dl>
        {laKhach && (
          <form className="form" onSubmit={luu}>
            <label>Họ và tên<input required value={hoTen} onChange={(e) => setHoTen(e.target.value)} /></label>
            <Msg msg={msg} />
            <button className="btn">Lưu thay đổi</button>
          </form>
        )}
      </div>
      <form className="card form" onSubmit={doiMk}>
        <h3>Đổi mật khẩu</h3>
        <label>Mật khẩu hiện tại<input type="password" required value={mk.matKhauCu} onChange={(e) => setMk({ ...mk, matKhauCu: e.target.value })} /></label>
        <div className="grid-2">
          <label>Mật khẩu mới<input type="password" required minLength={8} value={mk.matKhauMoi} onChange={(e) => setMk({ ...mk, matKhauMoi: e.target.value })} /></label>
          <label>Xác nhận<input type="password" required value={mk.xacNhan} onChange={(e) => setMk({ ...mk, xacNhan: e.target.value })} /></label>
        </div>
        <Msg msg={msgMk} />
        <button className="btn">Đổi mật khẩu</button>
      </form>
    </div>
  );
}
