// IV.1.5 Theo dõi tiến độ đơn hàng (khách) · IV.2.2 Danh sách đơn hàng · IV.2.3 Chi tiết đơn, thu tiền tại quầy (Sale)
import { AlbumBadge } from './AlbumPages.jsx';
import { HoanTatPanel } from './FinishPages.jsx';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, formatTien } from '../api.js';
import { useAuth } from '../auth.jsx';
import {
  StatusBadge, Timeline, Countdown, Msg, BackLink, fmtNgayGio, fmtNgay, fmtGio,
  TEN_TRANG_THAI, TEN_LOAI_TT, TEN_PHUONG_THUC,
} from '../components/common.jsx';

// ---------------------------------------------------------------- Danh sách
export function OrderList({ staff = false }) {
  const navigate = useNavigate();
  const [ds, setDs] = useState(null);
  const [trangThai, setTrangThai] = useState(() => (staff && new URLSearchParams(window.location.search).get('trangThai')) || '');
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams();
      if (trangThai) p.set('trangThai', trangThai);
      if (q) p.set('q', q);
      api(`/don-hang?${p}`).then(setDs).catch((e) => setErr(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [trangThai, q]);
  const base = staff ? '/quan-tri/don-hang' : '/don-cua-toi';

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{staff ? 'Đơn hàng' : 'Đơn của tôi'}</h1>
          <p className="muted">{staff ? 'Tra cứu đơn, thu tiền tại quầy, tạo đơn hộ khách.' : 'Theo dõi tiến độ và thanh toán các đơn chụp của bạn.'}</p>
        </div>
        <Link className="btn" to={staff ? '/quan-tri/don-hang/tao' : '/dat-lich'}>{staff ? '+ Tạo đơn hộ khách' : '+ Đặt lịch mới'}</Link>
      </div>
      {err && <div className="alert error">{err}</div>}
      <div className="card">
        {staff && (
          <div className="toolbar">
            <input className="search" placeholder="Mã đơn, tên khách, số điện thoại…" value={q} onChange={(e) => setQ(e.target.value)} />
            <select value={trangThai} onChange={(e) => setTrangThai(e.target.value)}>
              <option value="">Mọi trạng thái</option>
              {Object.entries(TEN_TRANG_THAI).map(([k, v]) => [
                <option key={k} value={k}>{v}</option>,
                k === 'ChoTatToan' && <option key="DaTatToan" value="DaTatToan">Đã tất toán, chờ xuất file</option>,
              ])}
            </select>
          </div>
        )}
        {!ds ? <p className="muted">Đang tải…</p> : ds.length === 0 ? (
          <div className="empty-inline">Chưa có đơn hàng nào. {!staff && <Link to="/dat-lich">Đặt lịch ngay →</Link>}</div>
        ) : (
          <div className="table-wrap">
            <table className="table-nowrap clickable">
              <thead><tr><th>Mã đơn</th>{staff && <th>Khách hàng</th>}<th>Gói</th><th>Ngày chụp</th><th>Trạng thái</th><th className="right">Tổng</th><th className="right">Còn lại</th></tr></thead>
              <tbody>
                {ds.map((d) => (
                  <tr key={d.IDDonHang} onClick={() => navigate(`${base}/${d.IDDonHang}`)}>
                    <td><Link to={`${base}/${d.IDDonHang}`} onClick={(e) => e.stopPropagation()}><b>{d.MaDonHang}</b></Link></td>
                    {staff && <td>{d.TenKhachHang}<br /><span className="muted">{d.SoDienThoai}</span></td>}
                    <td>{d.TenGoi}</td>
                    <td>{d.NgayChup ? fmtNgayGio(d.NgayChup) : '—'}</td>
                    <td><StatusBadge trangThai={d.TrangThai} conLai={d.TienConLai} /></td>
                    <td className="right">{formatTien(d.TongGiaTri)}</td>
                    <td className="right">{d.TrangThai === 'DaHuy' ? '—' : formatTien(d.TienConLai)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Đổi lịch buổi chụp (XL13)
const ngayCua = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
function FormDoiLich({ buoi, laQuanLy, onDong, onXong }) {
  const [ngay, setNgay] = useState(ngayCua(buoi.BatDau));
  const [thoiTiet, setThoiTiet] = useState(false);
  const [slots, setSlots] = useState(null);
  const [gio, setGio] = useState('');
  const [lyDo, setLyDo] = useState('');
  const [msg, setMsg] = useState(null);
  const conHon24h = new Date(buoi.BatDau).getTime() - Date.now() >= 24 * 3600000;
  useEffect(() => {
    setSlots(null); setGio('');
    api(`/doi-lich/buoi/${buoi.IDBuoiChup}/khung-gio?ngay=${ngay}${thoiTiet ? '&thoiTiet=1' : ''}`).then((d) => setSlots(d.slots)).catch((e) => setMsg({ text: e.message }));
  }, [ngay, thoiTiet, buoi.IDBuoiChup]);
  const chon = slots?.find((s) => s.gio === gio);
  const gui = async (e) => {
    e.preventDefault(); setMsg(null);
    try {
      const r = await api(`/doi-lich/buoi/${buoi.IDBuoiChup}`, { method: 'POST', body: { batDau: `${ngay}T${gio}`, lyDo, thoiTiet } });
      onXong(r.message);
    } catch (e2) { setMsg({ text: e2.message }); }
  };
  return (
    <form className="doi-lich form" onSubmit={gui}>
      <h4>Đổi lịch buổi chụp</h4>
      {!conHon24h && !thoiTiet && <div className="alert error">Còn dưới 24 giờ trước giờ chụp cũ: chỉ Quản lý studio được đổi gấp do thời tiết.</div>}
      <div className="grid-2">
        <label>Ngày mới<input type="date" value={ngay} onChange={(e) => setNgay(e.target.value)} /></label>
        {laQuanLy && <label className="check"><input type="checkbox" checked={thoiTiet} onChange={(e) => setThoiTiet(e.target.checked)} /> <span>Đổi gấp do thời tiết (bỏ qua quy định 24 giờ)</span></label>}
      </div>
      {!slots ? <p className="muted">Đang kiểm tra lịch trống…</p> : (
        <div className="slots">
          {slots.map((s) => (
            <button type="button" key={s.gio} disabled={!s.trong} title={s.lyDo || (s.thoBiGo.length ? `Trùng lịch: ${s.thoBiGo.join(', ')} sẽ bị gỡ` : 'Còn trống')}
              className={`slot ${gio === s.gio ? 'chosen' : ''} ${s.trong && s.thoBiGo.length ? 'warn' : ''}`} onClick={() => setGio(s.gio)}>{s.gio}</button>
          ))}
        </div>
      )}
      <p className="hint">Ô viền cam: còn phòng và còn thợ khác, nhưng thợ đang được phân công bị trùng lịch nên sẽ bị gỡ để Quản lý xếp lại.</p>
      {chon?.thoBiGo?.length > 0 && <div className="alert">{chon.thoBiGo.join(', ')} đã có lịch khác lúc {gio}: sẽ bị gỡ khỏi buổi chụp này.</div>}
      <label>Lý do đổi lịch<input required placeholder="VD: khách bận công tác, trời mưa…" value={lyDo} onChange={(e) => setLyDo(e.target.value)} /></label>
      <Msg msg={msg} />
      <div className="row-actions">
        <button className="btn small" disabled={!gio}>Xác nhận đổi sang {gio || '…'}</button>
        <button type="button" className="btn-ghost small" onClick={onDong}>Hủy</button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- Chi tiết
export function OrderDetail({ staff = false }) {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [don, setDon] = useState(null);
  const [msg, setMsg] = useState(null);
  const [thu, setThu] = useState({ soTien: '', phuongThuc: 'TienMat' });
  const [busy, setBusy] = useState(false);
  const [doiLich, setDoiLich] = useState(null);

  const load = useCallback(() => api(`/don-hang/${id}`).then(setDon).catch((e) => setMsg({ text: e.message })), [id]);
  useEffect(() => { load(); }, [load]);

  if (!don) return <div className="page"><Msg msg={msg} />{!msg && <p className="muted">Đang tải…</p>}</div>;
  const tc = don.taiChinh;
  const canCoc = don.TrangThai === 'ChoCoc' ? Math.max(0, tc.tienCoc - tc.daThanhToan) : 0;
  const laChuDon = user.vaiTro === 'KhachHang' && user.idKhachHang === don.IDKhachHang;
  const conHan = don.TrangThai === 'ChoCoc' && new Date(don.HanGiuCho) > new Date();

  const thanhToanOnline = async () => {
    setMsg(null); setBusy(true);
    try { const r = await api(`/thanh-toan/don/${don.IDDonHang}/tao-giao-dich`, { method: 'POST' }); navigate(r.url); }
    catch (e) { setMsg({ text: e.message }); setBusy(false); }
  };
  const thuTaiQuay = async (e) => {
    e.preventDefault(); setMsg(null); setBusy(true);
    try {
      const r = await api(`/thanh-toan/don/${don.IDDonHang}/thu-tai-quay`, { method: 'POST', body: { soTien: Number(thu.soTien), phuongThuc: thu.phuongThuc } });
      setMsg({ type: 'success', text: `${r.message}. ` });
      setThu({ soTien: '', phuongThuc: 'TienMat' });
      window.open(`/phieu-thu/${r.idThanhToan}`, '_blank');
      await load();
    } catch (e2) { setMsg({ text: e2.message }); }
    finally { setBusy(false); }
  };

  return (
    <div className="page">
      <BackLink to={staff ? '/quan-tri/don-hang' : '/don-cua-toi'}>{staff ? 'Danh sách đơn hàng' : 'Đơn của tôi'}</BackLink>
      <div className="page-head">
        <div>
          <h1>Đơn {don.MaDonHang} <StatusBadge trangThai={don.TrangThai} conLai={tc.conLai} /></h1>
          <p className="muted">{don.TenGoi} · tạo lúc {fmtNgayGio(don.NgayTao)}{don.TenNhanVienTao && ` · Sale tạo hộ: ${don.TenNhanVienTao}`}</p>
        </div>
      </div>
      <Msg msg={msg} />

      {don.TrangThai === 'ChoCoc' && (
        <div className={`hold-banner ${conHan ? '' : 'expired'}`}>
          {conHan ? <>Lịch đang được giữ chỗ, còn <Countdown den={don.HanGiuCho} onHet={load} /> để đặt cọc <b>{formatTien(canCoc)}</b>.</>
            : <>Đã quá hạn giữ chỗ. Hệ thống sẽ tự hủy đơn trong ít phút.</>}
          {laChuDon && conHan && <button className="btn" disabled={busy} onClick={thanhToanOnline}>Thanh toán cọc trực tuyến</button>}
        </div>
      )}
      {don.LyDoHuy && <div className="alert error">Lý do hủy: {don.LyDoHuy}</div>}
      <HoanTatPanel don={don} staff={staff} user={user} load={load} setMsg={setMsg} thanhToanOnline={thanhToanOnline} busy={busy} />

      <div className="card"><h3>Tiến độ</h3><Timeline don={don} /></div>

      <div className="detail-grid">
        <div>
          <div className="card">
            <h3>Lịch chụp</h3>
            {don.buoiChup.map((b, i) => (
              <div key={b.IDBuoiChup} className="buoi-row">
                <div className="buoi-date"><b>{fmtGio(b.BatDau)}–{fmtGio(b.KetThuc)}</b><span>{fmtNgay(b.BatDau)}</span></div>
                <div>
                  <div><b>Buổi {i + 1}</b> · {b.DiaDiem ? `Ngoại cảnh: ${b.DiaDiem}` : b.TenPhong || 'Trong studio (chờ xếp phòng)'}</div>
                  <div className="muted">
                    {b.PhanCong.length ? b.PhanCong.map((p) => `${p.hoTen} (${p.vaiTro === 'ThoChinh' ? 'thợ chính' : 'thợ phụ'})`).join(', ') : 'Chưa phân công nhiếp ảnh viên'}
                  </div>
                  {staff && b.GhiChuPhatSinh && <div className="muted pre-line">Ghi chú phát sinh: {b.GhiChuPhatSinh}</div>}
                  {staff && doiLich === b.IDBuoiChup && (
                    <FormDoiLich buoi={b} laQuanLy={user.vaiTro === 'QuanLy'} onDong={() => setDoiLich(null)}
                      onXong={(m) => { setDoiLich(null); setMsg({ type: 'success', text: m }); load(); }} />
                  )}
                </div>
                {staff && ['ChoCoc', 'DaCoc', 'DaXepLich'].includes(don.TrangThai) && ['ChoXepLich', 'DaXepLich'].includes(b.TrangThai) && doiLich !== b.IDBuoiChup && (
                  <button className="btn-ghost small buoi-action" onClick={() => setDoiLich(b.IDBuoiChup)}>Đổi lịch</button>
                )}
              </div>
            ))}
          </div>
          {(don.soAnh > 0 || don.phienChonAnh.length > 0) && (
            <div className="card">
              <h3>Ảnh & album</h3>
              <p>{don.soAnh} ảnh đã chụp{don.phienChonAnh.length > 0 && ' · bản preview có watermark để chọn'}</p>
              {don.phienChonAnh.map((p) => {
                const cuaToi = user.vaiTro === 'KhachHang' && p.IDKhachHang === user.idKhachHang;
                return (
                  <div key={p.IDPhienChon} className="phien-row">
                    <div>
                      <b>{p.HoTen}</b> · đã chọn {p.SoDaChon}/{p.SoAnhDuocChon} ảnh ·{' '}
                      <span className={`pp-st ${p.TrangThai === 'DaChot' ? 'pp-DaDuyet' : 'pp-ChoDuyet'}`}>{{ DangChon: 'Đang chọn', DaChot: 'Đã chốt', MoLai: 'Mở lại' }[p.TrangThai]}</span>
                      {p.ThoiGianChot && p.TrangThai === 'DaChot' && <small className="muted"> lúc {fmtNgayGio(p.ThoiGianChot)}</small>}
                    </div>
                    {cuaToi && (
                      <Link className={p.TrangThai === 'DaChot' ? 'btn-ghost small' : 'btn small'} to={`/don-cua-toi/${don.IDDonHang}/chon-anh`}>
                        {p.TrangThai === 'DaChot' ? 'Xem ảnh đã chọn' : 'Chọn ảnh →'}
                      </Link>
                    )}
                  </div>
                );
              })}
              {don.album.map((a) => (
                <div key={a.IDAlbum} className="phien-row">
                  <div><b>{a.TenAlbum}</b> · {a.SoTrangCamKet} trang · sửa tối đa {a.SoLanSuaToiDa} lần
                    {a.Deadline && <> · hạn bản nháp {fmtNgay(a.Deadline)}</>}{staff && <> · hậu kỳ: {a.TenHauKy || 'chưa phân công'}</>}
                    {' · '}<AlbumBadge tt={a.TrangThai} /></div>
                  {staff ? <Link className="btn-ghost small" to={`/quan-tri/album/${a.IDAlbum}`}>Xem album</Link>
                    : ['ChoDuyet', 'YeuCauSua', 'DaDuyet', 'DaXuatFile'].includes(a.TrangThai) && (
                      <Link className={a.TrangThai === 'ChoDuyet' ? 'btn small' : 'btn-ghost small'} to={`/don-cua-toi/${don.IDDonHang}/album/${a.IDAlbum}`}>
                        {a.TrangThai === 'ChoDuyet' ? 'Xem & duyệt album →' : 'Xem album'}
                      </Link>
                    )}
                </div>
              ))}
            </div>
          )}
          {staff && don.phuPhi.length > 0 && (
            <div className="card">
              <h3>Phụ phí phát sinh</h3>
              {don.phuPhi.map((p) => (
                <div key={p.IDPhuPhi} className="phien-row">
                  <div>{p.LyDo} · <b>{formatTien(p.SoTien)}</b>{p.LyDoTuChoi && <small className="muted"> – {p.LyDoTuChoi}</small>}</div>
                  <span className={`pp-st pp-${p.TrangThai}`}>{{ ChoDuyet: 'Chờ duyệt', DaDuyet: 'Đã duyệt', TuChoi: 'Từ chối' }[p.TrangThai]}</span>
                </div>
              ))}
            </div>
          )}
          {staff && (
            <div className="card">
              <h3>Khách hàng</h3>
              <p><b>{don.TenKhachHang}</b> · {don.SdtKhachHang}{don.EmailKhachHang && ` · ${don.EmailKhachHang}`}</p>
              {don.GhiChu && <p className="muted">Ghi chú: {don.GhiChu}</p>}
              <p className="muted">Cho phép dùng ảnh làm portfolio: {don.ChoPhepPortfolio ? 'Có' : 'Không'}</p>
              {don.MaMoi && <p>Mã mời thành viên kỷ yếu: <b>{don.MaMoi}</b></p>}
            </div>
          )}
          <div className="card">
            <h3>Lịch sử giao dịch</h3>
            {don.thanhToan.length === 0 ? <p className="muted">Chưa có giao dịch.</p> : (
              <table>
                <thead><tr><th>Thời gian</th><th>Loại</th><th>Phương thức</th><th>Kết quả</th><th className="right">Số tiền</th><th /></tr></thead>
                <tbody>
                  {don.thanhToan.map((t) => (
                    <tr key={t.IDThanhToan}>
                      <td>{fmtNgayGio(t.ThoiGian)}</td>
                      <td>{TEN_LOAI_TT[t.LoaiThanhToan]}</td>
                      <td>{TEN_PHUONG_THUC[t.PhuongThuc]}{t.TenNguoiGhiNhan && <><br /><small className="muted">{t.TenNguoiGhiNhan}</small></>}</td>
                      <td>{{ ThanhCong: '✓ Thành công', ThatBai: '✕ Thất bại', ChoXuLy: '… Chờ xử lý' }[t.TrangThai]}</td>
                      <td className="right">{formatTien(t.SoTien)}</td>
                      <td>{t.TrangThai === 'ThanhCong' && <a href={`/phieu-thu/${t.IDThanhToan}`} target="_blank" rel="noreferrer">Phiếu thu</a>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
        <aside>
          <div className="card summary">
            <h3>Thanh toán</h3>
            <div className="sum-row"><span>Gói {don.TenGoi}</span><span>{formatTien(don.GiaGoi)}</span></div>
            {don.phuTro.map((p) => (
              <div key={p.IDDichVuPT} className="sum-row"><span>{p.TenDichVu} × {p.SoLuong}</span><span>{formatTien(p.SoLuong * p.DonGia)}</span></div>
            ))}
            {don.phuPhi.filter((p) => p.TrangThai === 'DaDuyet').map((p) => (
              <div key={p.IDPhuPhi} className="sum-row"><span>Phụ phí: {p.LyDo}</span><span>{formatTien(p.SoTien)}</span></div>
            ))}
            {don.GiamGia > 0 && <div className="sum-row"><span>Khuyến mãi</span><span>−{formatTien(don.GiamGia)}</span></div>}
            <hr />
            <div className="sum-row total"><span>Tổng giá trị</span><b>{formatTien(tc.tongGiaTri)}</b></div>
            <div className="sum-row"><span>Tiền cọc ({don.PhanTramCoc}%)</span><span>{formatTien(tc.tienCoc)}</span></div>
            <div className="sum-row"><span>Đã thanh toán</span><span>{formatTien(tc.daThanhToan)}</span></div>
            <div className="sum-row total"><span>Còn lại</span><b className="gold">{formatTien(tc.conLai)}</b></div>
          </div>
          {staff && !['DaHuy', 'HoanThanh'].includes(don.TrangThai) && tc.conLai > 0 && (don.TrangThai !== 'ChoCoc' || conHan) && (
            <form className="card form" onSubmit={thuTaiQuay}>
              <h3>Thu tiền tại quầy</h3>
              <label>Số tiền (₫)
                <input type="number" min="1" max={tc.conLai} required value={thu.soTien} onChange={(e) => setThu({ ...thu, soTien: e.target.value })} />
              </label>
              <div className="quick-amounts">
                {canCoc > 0 && <button type="button" className="btn-ghost small" onClick={() => setThu({ ...thu, soTien: canCoc })}>Đủ cọc</button>}
                <button type="button" className="btn-ghost small" onClick={() => setThu({ ...thu, soTien: tc.conLai })}>Toàn bộ còn lại</button>
              </div>
              <label>Phương thức
                <select value={thu.phuongThuc} onChange={(e) => setThu({ ...thu, phuongThuc: e.target.value })}>
                  <option value="TienMat">Tiền mặt</option><option value="ChuyenKhoan">Chuyển khoản</option>
                </select>
              </label>
              <button className="btn" disabled={busy}>Ghi nhận và in phiếu thu</button>
              <p className="hint">Phiếu thu là biên nhận, không phải hóa đơn điện tử.</p>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Cổng thanh toán giả lập
export function GatewayPage() {
  const ma = new URLSearchParams(window.location.search).get('ma');
  const navigate = useNavigate();
  const [gd, setGd] = useState(null);
  const [kq, setKq] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api(`/cong-gia-lap/${ma}`).then(setGd).catch((e) => setErr(e.message)); }, [ma]);
  const gui = async (thanhCong) => {
    try { setKq(await api(`/cong-gia-lap/${ma}/ket-qua`, { method: 'POST', body: { thanhCong } })); }
    catch (e) { setErr(e.message); }
  };
  return (
    <div className="gateway">
      <div className="gateway-card">
        <div className="gateway-brand">SandboxPay <span>Cổng thanh toán giả lập</span></div>
        {err && <div className="alert error">{err}</div>}
        {gd && !kq && (
          <>
            <p className="muted">Merchant: T-Stamp Studio</p>
            <div className="gw-row"><span>Đơn hàng</span><b>{gd.MaDonHang}</b></div>
            <div className="gw-row"><span>Nội dung</span><b>{TEN_LOAI_TT[gd.LoaiThanhToan]}</b></div>
            <div className="gw-row"><span>Mã giao dịch</span><code>{gd.MaGiaoDichCong}</code></div>
            <div className="gw-amount">{formatTien(gd.SoTien)}</div>
            {gd.TrangThai !== 'ChoXuLy' ? <div className="alert error">Giao dịch đã được xử lý.</div> : (
              <div className="gw-actions">
                <button className="btn" onClick={() => gui(true)}>Thanh toán</button>
                <button className="btn-ghost" onClick={() => gui(false)}>Hủy giao dịch</button>
              </div>
            )}
            <p className="hint">Đây là cổng giả lập thay cho VNPay/MoMo trong bản demo: không có tiền thật được chuyển. Khi bấm Thanh toán, cổng gửi kết quả có chữ ký HMAC về hệ thống (IPN).</p>
          </>
        )}
        {kq && (
          <>
            <div className={`gw-result ${kq.ketQua === '00' && kq.ipn.RspCode === '00' ? 'ok' : 'fail'}`}>
              {kq.ketQua === '00' && kq.ipn.RspCode === '00' ? '✓ Thanh toán thành công' : `✕ ${kq.ketQua === '00' ? kq.ipn.Message : 'Giao dịch đã bị hủy'}`}
            </div>
            <p className="hint">Phản hồi IPN từ hệ thống: {kq.ipn.RspCode} – {kq.ipn.Message}</p>
            <button className="btn block" onClick={() => navigate(`/don-cua-toi/${kq.idDonHang}`)}>Quay về đơn hàng</button>
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Phiếu thu (in)
export function ReceiptPage() {
  const { id } = useParams();
  const [t, setT] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api(`/thanh-toan/${id}/phieu-thu`).then(setT).catch((e) => setErr(e.message)); }, [id]);
  if (err) return <div className="receipt"><div className="alert error">{err}</div></div>;
  if (!t) return null;
  return (
    <div className="receipt">
      <div className="receipt-paper">
        <div className="receipt-head">
          <div><b>T-STAMP STUDIO</b><br /><small>Studio chụp ảnh cưới, kỷ yếu</small></div>
          <div className="right"><small>Số phiếu</small><br /><b>PT-{String(t.IDThanhToan).padStart(6, '0')}</b></div>
        </div>
        <h2>PHIẾU THU</h2>
        <p className="center muted">Ngày {fmtNgayGio(t.ThoiGian)}</p>
        <table>
          <tbody>
            <tr><td>Khách hàng</td><td><b>{t.TenKhachHang}</b> – {t.SoDienThoai}</td></tr>
            <tr><td>Đơn hàng</td><td>{t.MaDonHang} – {t.TenGoi}</td></tr>
            <tr><td>Nội dung</td><td>{TEN_LOAI_TT[t.LoaiThanhToan]}</td></tr>
            <tr><td>Phương thức</td><td>{TEN_PHUONG_THUC[t.PhuongThuc]}{t.MaGiaoDichCong && ` (mã ${t.MaGiaoDichCong})`}</td></tr>
            <tr><td>Số tiền</td><td className="receipt-amount">{formatTien(t.SoTien)}</td></tr>
            <tr><td>Tổng giá trị đơn</td><td>{formatTien(t.congNo.tongGiaTri)}</td></tr>
            <tr><td>Đã thanh toán</td><td>{formatTien(t.congNo.daThanhToan)}</td></tr>
            <tr><td>Còn lại</td><td><b>{formatTien(t.congNo.conLai)}</b></td></tr>
          </tbody>
        </table>
        <div className="receipt-sign">
          <div>Khách hàng<br /><small>(ký, ghi rõ họ tên)</small></div>
          <div>Người thu tiền<br /><small>{t.TenNguoiGhiNhan || 'Cổng thanh toán'}</small></div>
        </div>
        <p className="hint center">Phiếu thu là biên nhận của studio, không thay thế hóa đơn điện tử.</p>
      </div>
      <button className="btn no-print" onClick={() => window.print()}>In phiếu thu</button>
    </div>
  );
}
