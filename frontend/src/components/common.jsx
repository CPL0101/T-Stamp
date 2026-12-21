import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';

export const TEN_TRANG_THAI = {
  ChoCoc: 'Chờ cọc', DaCoc: 'Đã cọc', DaXepLich: 'Đã xếp lịch', DaChup: 'Đã chụp',
  DangHauKy: 'Đang hậu kỳ', ChoDuyetLayout: 'Chờ duyệt layout', ChoTatToan: 'Chờ tất toán',
  DangIn: 'Đang in', HoanThanh: 'Hoàn thành', DaHuy: 'Đã hủy',
};
export const LUONG_TRANG_THAI = ['ChoCoc', 'DaCoc', 'DaXepLich', 'DaChup', 'DangHauKy', 'ChoDuyetLayout', 'ChoTatToan', 'DangIn', 'HoanThanh'];
export const TEN_LOAI_GOI = { Cuoi: 'Ảnh cưới', KyYeuCaNhan: 'Kỷ yếu cá nhân', KyYeuTapThe: 'Kỷ yếu tập thể', Khac: 'Khác' };
export const TEN_LOAI_TT = { Coc: 'Đặt cọc', ConLai: 'Thanh toán còn lại', PhuThu: 'Phụ thu', HoanTien: 'Hoàn tiền' };
export const TEN_PHUONG_THUC = { CongThanhToan: 'Cổng thanh toán', ChuyenKhoan: 'Chuyển khoản', TienMat: 'Tiền mặt' };

export function StatusBadge({ trangThai }) {
  return <span className={`badge st-${trangThai}`}>{TEN_TRANG_THAI[trangThai] || trangThai}</span>;
}

export const fmtNgayGio = (s) => (s ? new Date(s).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
export const fmtNgay = (s) => (s ? new Date(s).toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
export const fmtGio = (s) => new Date(s).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

// Thông báo kết quả thao tác
export function Msg({ msg }) {
  if (!msg) return null;
  return <div className={`alert ${msg.type || 'error'}`}>{msg.text}</div>;
}

// Đếm ngược hạn giữ chỗ
export function Countdown({ den, onHet }) {
  const [con, setCon] = useState(() => new Date(den) - Date.now());
  useEffect(() => {
    const t = setInterval(() => {
      const v = new Date(den) - Date.now();
      setCon(v);
      if (v <= 0) { clearInterval(t); onHet?.(); }
    }, 1000);
    return () => clearInterval(t);
  }, [den]); // eslint-disable-line
  if (con <= 0) return <b>đã hết hạn</b>;
  const p = Math.floor(con / 60000); const g = Math.floor((con % 60000) / 1000);
  return <b className="countdown">{String(p).padStart(2, '0')}:{String(g).padStart(2, '0')}</b>;
}

// Chuông thông báo trong ứng dụng
export function NotificationBell() {
  const [data, setData] = useState({ chuaDoc: 0, ds: [] });
  const [open, setOpen] = useState(false);
  const load = () => api('/thong-bao').then(setData).catch(() => {});
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, []);
  const toggle = async () => {
    setOpen(!open);
    if (!open && data.chuaDoc) { await api('/thong-bao/da-doc', { method: 'POST' }).catch(() => {}); setTimeout(load, 300); }
  };
  return (
    <div className="bell-wrap">
      <button className="bell" onClick={toggle} title="Thông báo">🔔{data.chuaDoc > 0 && <span className="bell-count">{data.chuaDoc}</span>}</button>
      {open && (
        <div className="bell-panel" onMouseLeave={() => setOpen(false)}>
          <div className="bell-title">Thông báo</div>
          {data.ds.length === 0 && <p className="muted small-text">Chưa có thông báo.</p>}
          {data.ds.map((t) => (
            <div key={t.IDThongBao} className={`bell-item ${t.DaDoc ? '' : 'unread'}`}>
              <b>{t.TieuDe}</b>
              <span>{t.NoiDung}</span>
              <small>{fmtNgayGio(t.ThoiGianGui)}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Dòng thời gian tiến độ đơn hàng (từ LichSuTrangThai)
export function Timeline({ don }) {
  const daHuy = don.TrangThai === 'DaHuy';
  const idx = LUONG_TRANG_THAI.indexOf(don.TrangThai);
  const moc = Object.fromEntries(don.lichSu.map((l) => [l.TrangThaiMoi, l]));
  return (
    <div className="timeline">
      {LUONG_TRANG_THAI.map((tt, i) => {
        const xong = !daHuy && i <= idx;
        return (
          <div key={tt} className={`tl-step ${xong ? 'done' : ''} ${i === idx && !daHuy ? 'current' : ''}`}>
            <span className="tl-dot">{xong ? '✓' : i + 1}</span>
            <span className="tl-label">{TEN_TRANG_THAI[tt]}</span>
            {moc[tt] && <small>{fmtNgayGio(moc[tt].ThoiGian)}</small>}
          </div>
        );
      })}
      {daHuy && (
        <div className="tl-step cancelled current">
          <span className="tl-dot">✕</span><span className="tl-label">Đã hủy</span>
          {moc.DaHuy && <small>{fmtNgayGio(moc.DaHuy.ThoiGian)}</small>}
        </div>
      )}
    </div>
  );
}

export function BackLink({ to, children }) {
  return <Link to={to} className="back-link">← {children}</Link>;
}
