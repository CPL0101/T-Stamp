// Giao diện IV.3.1 Điều phối lịch chụp và phân công (XL12 – Quản lý studio)
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Msg, StatusBadge, fmtNgay, fmtGio } from '../components/common.jsx';

const pad = (n) => String(n).padStart(2, '0');
const ngayStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function FormPhanCong({ buoi, nhiepAnh, phong, onDone, onCancel }) {
  const thoChinh = buoi.PhanCong.find((p) => p.vaiTro === 'ThoChinh');
  const [f, setF] = useState({
    idThoChinh: thoChinh?.idNhanVien || '',
    idThoPhu: buoi.PhanCong.filter((p) => p.vaiTro !== 'ThoChinh').map((p) => p.idNhanVien),
    ngoaiCanh: !!buoi.DiaDiem,
    idPhong: buoi.IDPhong || '',
    diaDiem: buoi.DiaDiem || '',
    phutDiChuyen: buoi.PhutDiChuyen || 30,
  });
  const [msg, setMsg] = useState(null);
  const luu = async (e) => {
    e.preventDefault(); setMsg(null);
    try { const r = await api(`/dieu-phoi/buoi/${buoi.IDBuoiChup}`, { method: 'PUT', body: f }); onDone(r.message); }
    catch (e2) { setMsg({ text: e2.message }); }
  };
  return (
    <form className="assign-form form" onSubmit={luu}>
      <div className="grid-2">
        <label>Thợ chính
          <select required value={f.idThoChinh} onChange={(e) => setF({ ...f, idThoChinh: Number(e.target.value) })}>
            <option value="">— Chọn —</option>
            {nhiepAnh.map((n) => <option key={n.IDNhanVien} value={n.IDNhanVien}>{n.HoTen}</option>)}
          </select>
        </label>
        <label>Thợ phụ (không bắt buộc)
          <select value={f.idThoPhu[0] || ''} onChange={(e) => setF({ ...f, idThoPhu: e.target.value ? [Number(e.target.value)] : [] })}>
            <option value="">— Không —</option>
            {nhiepAnh.filter((n) => n.IDNhanVien !== f.idThoChinh).map((n) => <option key={n.IDNhanVien} value={n.IDNhanVien}>{n.HoTen}</option>)}
          </select>
        </label>
        <label>Hình thức
          <select value={f.ngoaiCanh ? '1' : '0'} onChange={(e) => setF({ ...f, ngoaiCanh: e.target.value === '1' })}>
            <option value="0">Trong studio</option><option value="1">Ngoại cảnh</option>
          </select>
        </label>
        {f.ngoaiCanh ? (
          <div className="grid-2">
            <label>Địa điểm<input required value={f.diaDiem} onChange={(e) => setF({ ...f, diaDiem: e.target.value })} /></label>
            <label>Phút di chuyển<input type="number" min="0" value={f.phutDiChuyen} onChange={(e) => setF({ ...f, phutDiChuyen: e.target.value })} /></label>
          </div>
        ) : (
          <label>Phòng chụp
            <select required value={f.idPhong} onChange={(e) => setF({ ...f, idPhong: Number(e.target.value) })}>
              <option value="">— Chọn phòng —</option>
              {phong.map((p) => <option key={p.IDPhong} value={p.IDPhong} disabled={p.TrangThai !== 'HoatDong'}>{p.TenPhong}{p.TrangThai !== 'HoatDong' ? ' (bảo trì)' : ''}</option>)}
            </select>
          </label>
        )}
      </div>
      {msg && <div className="alert error conflict">⚠ {msg.text}</div>}
      <div className="row-actions"><button className="btn">Lưu phân công</button><button type="button" className="btn-ghost" onClick={onCancel}>Đóng</button></div>
    </form>
  );
}

export default function DispatchPage() {
  const [tu, setTu] = useState(ngayStr(new Date()));
  const [den, setDen] = useState(ngayStr(new Date(Date.now() + 30 * 86400000)));
  const [chiChoXep, setChiChoXep] = useState(false);
  const [data, setData] = useState(null);
  const [mo, setMo] = useState(null);
  const [msg, setMsg] = useState(null);
  const load = () => api(`/dieu-phoi?tu=${tu}&den=${den}`).then(setData).catch((e) => setMsg({ text: e.message }));
  useEffect(() => { load(); }, [tu, den]); // eslint-disable-line

  const nhom = useMemo(() => {
    if (!data) return [];
    const m = new Map();
    for (const b of data.buoi) {
      if (chiChoXep && b.PhanCong.some((p) => p.vaiTro === 'ThoChinh')) continue;
      const k = ngayStr(new Date(b.BatDau));
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(b);
    }
    return [...m.entries()];
  }, [data, chiChoXep]);
  const soChoXep = data ? data.buoi.filter((b) => !b.PhanCong.some((p) => p.vaiTro === 'ThoChinh')).length : 0;

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Điều phối lịch chụp</h1><p className="muted">Chọn thợ chính, phòng hoặc địa điểm cho các đơn đã đặt cọc. Hệ thống chặn trùng thợ và trùng phòng (tính cả thời gian di chuyển).</p></div>
      </div>
      <Msg msg={msg} />
      <div className="card toolbar">
        <label className="inline">Từ <input type="date" value={tu} onChange={(e) => setTu(e.target.value)} /></label>
        <label className="inline">Đến <input type="date" value={den} onChange={(e) => setDen(e.target.value)} /></label>
        <label className="check inline"><input type="checkbox" checked={chiChoXep} onChange={(e) => setChiChoXep(e.target.checked)} /> Chỉ buổi chưa có thợ chính</label>
        <span className={`tag ${soChoXep ? 'warn' : ''}`}>{soChoXep} buổi chờ xếp</span>
      </div>
      {!data ? <p className="muted">Đang tải…</p> : !nhom.length ? <div className="empty-state small">Không có buổi chụp nào trong khoảng thời gian này.</div> : nhom.map(([ngay, ds]) => (
        <div key={ngay} className="day-group">
          <h3 className="day-title">{fmtNgay(ngay + 'T00:00')}</h3>
          {ds.map((b) => {
            const chinh = b.PhanCong.find((p) => p.vaiTro === 'ThoChinh');
            return (
              <div key={b.IDBuoiChup} className={`card shoot ${chinh ? '' : 'pending'}`}>
                <div className="shoot-main">
                  <div className="shoot-time"><b>{fmtGio(b.BatDau)}</b><span>{fmtGio(b.KetThuc)}</span></div>
                  <div className="shoot-info">
                    <div><Link to={`/quan-tri/don-hang/${b.IDDonHang}`}><b>{b.MaDonHang}</b></Link> · {b.TenGoi} <StatusBadge trangThai={b.TrangThaiDon} /></div>
                    <div className="muted">{b.TenKhachHang} · {b.SoDienThoai}</div>
                    <div>
                      📍 {b.DiaDiem ? `${b.DiaDiem} (di chuyển ${b.PhutDiChuyen}′)` : b.TenPhong || <span className="warn-text">Chưa chọn phòng</span>}
                      {' · '}📷 {b.PhanCong.length ? b.PhanCong.map((p) => `${p.hoTen}${p.vaiTro === 'ThoChinh' ? ' (chính)' : ''}`).join(', ') : <span className="warn-text">Chưa có thợ</span>}
                    </div>
                  </div>
                  {['ChoXepLich', 'DaXepLich'].includes(b.TrangThai) && (
                    <button className={mo === b.IDBuoiChup ? 'btn-ghost' : 'btn'} onClick={() => setMo(mo === b.IDBuoiChup ? null : b.IDBuoiChup)}>
                      {chinh ? 'Đổi phân công' : 'Xếp lịch'}
                    </button>
                  )}
                </div>
                {mo === b.IDBuoiChup && (
                  <FormPhanCong buoi={b} nhiepAnh={data.nhiepAnh} phong={data.phong}
                    onCancel={() => setMo(null)} onDone={(m) => { setMo(null); setMsg({ type: 'success', text: m }); load(); }} />
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
