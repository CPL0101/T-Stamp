// Giao diện IV.3.2 Phê duyệt (Quản lý studio): duyệt phụ phí phát sinh (XL25), mở lại phiên chọn ảnh (XL16).
// Hủy đơn, hoàn tiền, đóng đơn bỏ ngang (XL10): tab dùng CancelTab trong FinishPages.jsx.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatTien } from '../api.js';
import { CancelTab } from './FinishPages.jsx';
import { Msg, StatusBadge, fmtNgayGio } from '../components/common.jsx';

const TEN_PP = { ChoDuyet: 'Chờ duyệt', DaDuyet: 'Đã duyệt', TuChoi: 'Từ chối' };
const TEN_PHIEN = { DangChon: 'Đang chọn', DaChot: 'Đã chốt', MoLai: 'Đã mở lại' };

function NutLyDo({ nhan, goiY, onGui, danger }) {
  const [mo, setMo] = useState(false);
  const [lyDo, setLyDo] = useState('');
  if (!mo) return <button className={`btn-ghost small ${danger ? 'danger' : ''}`} onClick={() => setMo(true)}>{nhan}</button>;
  return (
    <form className="inline-form" onSubmit={async (e) => { e.preventDefault(); if (await onGui(lyDo)) setMo(false); }}>
      <input autoFocus required placeholder={goiY} value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
      <button className="btn small">Xác nhận</button>
      <button type="button" className="btn-ghost small" onClick={() => setMo(false)}>Hủy</button>
    </form>
  );
}

export default function ApprovalPage() {
  const [tab, setTab] = useState('phuPhi');
  const [soHuy, setSoHuy] = useState(0);
  useEffect(() => { api('/hoan-tat/huy').then((d) => setSoHuy(d.yeuCau.length)).catch(() => {}); }, []);
  const [phuPhi, setPhuPhi] = useState([]);
  const [phien, setPhien] = useState([]);
  const [msg, setMsg] = useState(null);
  const load = () => {
    api('/phu-phi').then(setPhuPhi).catch((e) => setMsg({ text: e.message }));
    api('/chon-anh/phien').then(setPhien).catch((e) => setMsg({ text: e.message }));
  };
  useEffect(load, []);
  const run = async (fn) => {
    setMsg(null);
    try { setMsg({ type: 'success', text: (await fn()).message }); load(); return true; } catch (e) { setMsg({ text: e.message }); return false; }
  };
  const choDuyet = phuPhi.filter((p) => p.TrangThai === 'ChoDuyet').length;
  const daChot = phien.filter((p) => p.TrangThai === 'DaChot').length;

  return (
    <div className="page">
      <div className="page-head"><div><h1>Phê duyệt</h1><p className="muted">Các yêu cầu cần Quản lý studio quyết định.</p></div></div>
      <div className="tabs">
        <button className={tab === 'phuPhi' ? 'on' : ''} onClick={() => setTab('phuPhi')}>Phụ phí phát sinh {choDuyet > 0 && <span className="count">{choDuyet}</span>}</button>
        <button className={tab === 'chonAnh' ? 'on' : ''} onClick={() => setTab('chonAnh')}>Mở lại phiên chọn ảnh {daChot > 0 && <span className="count muted-count">{daChot}</span>}</button>
        <button className={tab === 'huy' ? 'on' : ''} onClick={() => setTab('huy')}>Hủy đơn & hoàn tiền {soHuy > 0 && <span className="count">{soHuy}</span>}</button>
      </div>
      <Msg msg={msg} />

      {tab === 'phuPhi' && (
        <div className="card">
          <p className="hint">Chỉ phụ phí đã duyệt mới được tính vào tổng giá trị đơn. Không duyệt khi đơn đã ở Đang in, Hoàn thành hoặc Đã hủy.</p>
          {!phuPhi.length ? <p className="muted">Chưa có đề xuất phụ phí.</p> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Đơn</th><th>Buổi chụp / ekip</th><th>Lý do & ghi chú phát sinh</th><th className="right">Số tiền</th><th>Trạng thái</th><th /></tr></thead>
                <tbody>
                  {phuPhi.map((p) => (
                    <tr key={p.IDPhuPhi}>
                      <td className="nowrap"><Link to={`/quan-tri/don-hang/${p.IDDonHang}`}><b>{p.MaDonHang}</b></Link><br /><small className="muted">{p.TenKhachHang}</small><br /><StatusBadge trangThai={p.TrangThaiDon} /></td>
                      <td className="nowrap">{fmtNgayGio(p.BatDau)}<br /><small className="muted">{p.EkipChup}</small></td>
                      <td><b>{p.LyDo}</b>{p.GhiChuPhatSinh && <><br /><small className="muted">Ghi chú: {p.GhiChuPhatSinh}</small></>}
                        {p.LyDoTuChoi && <><br /><small className="warn-text">Từ chối: {p.LyDoTuChoi}</small></>}</td>
                      <td className="right nowrap">{formatTien(p.SoTien)}</td>
                      <td><span className={`pp-st pp-${p.TrangThai}`}>{TEN_PP[p.TrangThai]}</span></td>
                      <td className="right">
                        {p.TrangThai === 'ChoDuyet' && (
                          <div className="row-actions end">
                            <button className="btn small" onClick={() => run(() => api(`/phu-phi/${p.IDPhuPhi}/duyet`, { method: 'POST' }))}>Duyệt</button>
                            <NutLyDo nhan="Từ chối" goiY="Lý do từ chối" danger onGui={(lyDo) => run(() => api(`/phu-phi/${p.IDPhuPhi}/tu-choi`, { method: 'POST', body: { lyDo } }))} />
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'huy' && <CancelTab onDem={setSoHuy} />}
      {tab === 'chonAnh' && (
        <div className="card">
          <p className="hint">Chỉ mở lại được phiên đã chốt khi chưa album nào của đơn có bản nháp. Đơn đang hậu kỳ sẽ quay về "Đã chụp"; khi khách chốt lại, Deadline album được tính lại.</p>
          {!phien.length ? <p className="muted">Không có phiên chọn ảnh nào đang hoạt động.</p> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Đơn</th><th>Khách hàng</th><th>Đã chọn</th><th>Trạng thái phiên</th><th>Thời điểm chốt</th><th /></tr></thead>
                <tbody>
                  {phien.map((p) => (
                    <tr key={p.IDPhienChon}>
                      <td className="nowrap"><Link to={`/quan-tri/don-hang/${p.IDDonHang}`}><b>{p.MaDonHang}</b></Link><br /><StatusBadge trangThai={p.TrangThaiDon} /></td>
                      <td>{p.HoTen}<br /><small className="muted">{p.SoDienThoai}</small></td>
                      <td>{p.SoDaChon} / {p.SoAnhDuocChon}</td>
                      <td>{TEN_PHIEN[p.TrangThai]}{p.LyDoMoLai && <><br /><small className="muted">Lý do mở lại: {p.LyDoMoLai}</small></>}</td>
                      <td>{p.ThoiGianChot ? fmtNgayGio(p.ThoiGianChot) : '—'}</td>
                      <td className="right">
                        {p.coTheMoLai && <NutLyDo nhan="Mở lại" goiY="Lý do mở lại (bắt buộc)" onGui={(lyDo) => run(() => api(`/chon-anh/phien/${p.IDPhienChon}/mo-lai`, { method: 'POST', body: { lyDo } }))} />}
                        {p.TrangThai === 'DaChot' && !p.coTheMoLai && <small className="muted">Đã có bản nháp album</small>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
