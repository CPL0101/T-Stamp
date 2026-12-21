// Giao diện IV.1.3 Đặt lịch chụp (XL06) – dùng cho khách tự đặt và Sale tạo đơn hộ khách
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, formatTien } from '../api.js';
import { TEN_LOAI_GOI, Msg } from '../components/common.jsx';

const pad = (n) => String(n).padStart(2, '0');
const ngayStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const NGAY_SOM_NHAT = ngayStr(new Date(Date.now() + 86400000));

function ChonBuoi({ i, goi, value, onChange }) {
  const [slots, setSlots] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!value.ngay || !goi) return;
    setSlots(null); setErr('');
    api(`/don-hang/lich-trong?ngay=${value.ngay}&idGoi=${goi.IDGoi}&ngoaiCanh=${value.ngoaiCanh ? 1 : 0}`)
      .then((d) => setSlots(d.slots)).catch((e) => setErr(e.message));
  }, [value.ngay, value.ngoaiCanh, goi]);
  return (
    <div className="card buoi-card">
      <h3>Buổi {i + 1}</h3>
      <div className="grid-2">
        <label>Ngày chụp<input type="date" min={NGAY_SOM_NHAT} value={value.ngay} onChange={(e) => onChange({ ...value, ngay: e.target.value, gio: '' })} /></label>
        <label>Hình thức
          <select value={value.ngoaiCanh ? '1' : '0'} onChange={(e) => onChange({ ...value, ngoaiCanh: e.target.value === '1', gio: '' })}>
            <option value="0">Chụp trong studio</option>
            <option value="1">Chụp ngoại cảnh</option>
          </select>
        </label>
      </div>
      {value.ngoaiCanh && (
        <label>Địa điểm ngoại cảnh<input placeholder="VD: Nhà thờ Đức Bà, Quận 1" value={value.diaDiem} onChange={(e) => onChange({ ...value, diaDiem: e.target.value })} /></label>
      )}
      {err && <div className="alert error">{err}</div>}
      {value.ngay && (
        <>
          <div className="label-row">Giờ bắt đầu <span className="muted">(mỗi buổi {goi.ThoiLuongPhut / 60} giờ · {value.ngoaiCanh ? 'ngoại cảnh 08:00–23:00, có khung buổi tối' : 'studio 08:00–21:00 · muốn chụp tối hãy chọn ngoại cảnh'})</span></div>
          {!slots ? <p className="muted">Đang kiểm tra lịch trống…</p> : (
            <div className="slots">
              {slots.map((s) => (
                <button type="button" key={s.gio} disabled={!s.trong} title={s.lyDo || 'Còn trống'}
                  className={`slot ${value.gio === s.gio ? 'chosen' : ''}`} onClick={() => onChange({ ...value, gio: s.gio })}>
                  {s.gio}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function BookingPage({ staff = false }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [dsGoi, setDsGoi] = useState([]);
  const [dsPhuTro, setDsPhuTro] = useState([]);
  const [idGoi, setIdGoi] = useState(params.get('goi') || '');
  const [buoi, setBuoi] = useState([]);
  const [soLuong, setSoLuong] = useState({});
  const [portfolio, setPortfolio] = useState(false);
  const [ghiChu, setGhiChu] = useState('');
  const [khach, setKhach] = useState(null);
  const [tuKhoa, setTuKhoa] = useState('');
  const [dsKhach, setDsKhach] = useState([]);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/goi').then(setDsGoi);
    api('/goi/phu-tro').then(setDsPhuTro);
  }, []);
  useEffect(() => {
    if (params.get('khach')) api(`/khach-hang/${params.get('khach')}`).then(setKhach).catch(() => {});
  }, [params]);
  useEffect(() => {
    if (!staff || !tuKhoa.trim()) { setDsKhach([]); return; }
    const t = setTimeout(() => api(`/khach-hang?q=${encodeURIComponent(tuKhoa)}`).then(setDsKhach), 300);
    return () => clearTimeout(t);
  }, [tuKhoa, staff]);

  const goi = dsGoi.find((g) => String(g.IDGoi) === String(idGoi));
  useEffect(() => {
    if (goi) setBuoi(Array.from({ length: goi.SoBuoiChup }, () => ({ ngay: '', gio: '', ngoaiCanh: false, diaDiem: '' })));
  }, [goi?.IDGoi]); // eslint-disable-line

  const tongPhuTro = useMemo(() => dsPhuTro.reduce((s, d) => s + (Number(soLuong[d.IDDichVuPT]) || 0) * d.DonGia, 0), [dsPhuTro, soLuong]);
  const tong = (goi?.GiaTien || 0) + tongPhuTro;
  const coc = goi ? Math.round((tong * goi.PhanTramCoc) / 100 / 1000) * 1000 : 0;
  const duLich = buoi.length > 0 && buoi.every((b) => b.ngay && b.gio && (!b.ngoaiCanh || b.diaDiem.trim()));

  const submit = async () => {
    setMsg(null); setBusy(true);
    try {
      const body = {
        idGoi: goi.IDGoi,
        idKhachHang: staff ? khach?.IDKhachHang : undefined,
        buoi: buoi.map((b) => ({ batDau: `${b.ngay}T${b.gio}`, ngoaiCanh: b.ngoaiCanh, diaDiem: b.diaDiem })),
        phuTro: Object.entries(soLuong).map(([id, sl]) => ({ id: Number(id), soLuong: Number(sl) })).filter((p) => p.soLuong > 0),
        choPhepPortfolio: portfolio,
        ghiChu,
      };
      const r = await api('/don-hang', { method: 'POST', body });
      navigate(staff ? `/quan-tri/don-hang/${r.idDonHang}` : `/don-cua-toi/${r.idDonHang}`);
    } catch (e) { setMsg({ text: e.message }); }
    finally { setBusy(false); }
  };

  return (
    <div className="page booking">
      <div className="page-head">
        <div>
          <h1>{staff ? 'Tạo đơn hộ khách' : 'Đặt lịch chụp'}</h1>
          <p className="muted">Sau khi xác nhận, khung giờ được giữ chỗ 30 phút để đặt cọc.</p>
        </div>
      </div>
      <div className="booking-grid">
        <div>
          {staff && (
            <div className="card">
              <h3>1. Khách hàng</h3>
              {khach ? (
                <div className="chosen-row">
                  <div><b>{khach.HoTen}</b> · {khach.SoDienThoai} {!khach.CoTaiKhoan && <span className="tag">Chưa có tài khoản</span>}</div>
                  <button className="btn-ghost small" onClick={() => setKhach(null)}>Đổi khách</button>
                </div>
              ) : (
                <>
                  <input placeholder="Tìm theo tên hoặc số điện thoại…" value={tuKhoa} onChange={(e) => setTuKhoa(e.target.value)} />
                  <div className="pick-list">
                    {dsKhach.map((k) => (
                      <button key={k.IDKhachHang} onClick={() => { setKhach(k); setTuKhoa(''); }}>{k.HoTen} · {k.SoDienThoai}</button>
                    ))}
                  </div>
                  <p className="hint">Khách mới? Tạo hồ sơ ở trang Khách hàng trước.</p>
                </>
              )}
            </div>
          )}
          <div className="card">
            <h3>{staff ? '2.' : '1.'} Gói chụp</h3>
            <div className="goi-pick">
              {dsGoi.map((g) => (
                <button key={g.IDGoi} className={`goi-option ${String(idGoi) === String(g.IDGoi) ? 'chosen' : ''}`} onClick={() => setIdGoi(g.IDGoi)}>
                  <small>{TEN_LOAI_GOI[g.LoaiGoi]}</small>
                  <b>{g.TenGoi}</b>
                  <span>{formatTien(g.GiaTien)} · {g.SoBuoiChup} buổi</span>
                </button>
              ))}
            </div>
          </div>
          {goi && buoi.map((b, i) => (
            <ChonBuoi key={i} i={i} goi={goi} value={b} onChange={(v) => setBuoi(buoi.map((x, j) => (j === i ? v : x)))} />
          ))}
          {goi && (
            <div className="card">
              <h3>Dịch vụ phụ trợ <span className="muted">(không bắt buộc)</span></h3>
              <table>
                <tbody>
                  {dsPhuTro.map((d) => (
                    <tr key={d.IDDichVuPT}>
                      <td>{d.TenDichVu}</td>
                      <td className="muted">{formatTien(d.DonGia)}/{d.DonViTinh}</td>
                      <td className="right"><input className="qty" type="number" min="0" value={soLuong[d.IDDichVuPT] || ''} placeholder="0"
                        onChange={(e) => setSoLuong({ ...soLuong, [d.IDDichVuPT]: Math.max(0, parseInt(e.target.value, 10) || 0) })} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <label className="check"><input type="checkbox" checked={portfolio} onChange={(e) => setPortfolio(e.target.checked)} />
                <span>Đồng ý cho studio dùng ảnh làm portfolio (mặc định: không)</span></label>
              <label className="stack">Ghi chú cho studio<textarea rows={2} value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} /></label>
            </div>
          )}
        </div>
        <aside className="card summary">
          <h3>Tóm tắt</h3>
          {!goi ? <p className="muted">Chọn gói chụp để bắt đầu.</p> : (
            <>
              <div className="sum-row"><span>{goi.TenGoi}</span><b>{formatTien(goi.GiaTien)}</b></div>
              {dsPhuTro.filter((d) => soLuong[d.IDDichVuPT] > 0).map((d) => (
                <div key={d.IDDichVuPT} className="sum-row"><span>{d.TenDichVu} × {soLuong[d.IDDichVuPT]}</span><span>{formatTien(d.DonGia * soLuong[d.IDDichVuPT])}</span></div>
              ))}
              {buoi.map((b, i) => (
                <div key={i} className="sum-row muted"><span>Buổi {i + 1}</span><span>{b.ngay && b.gio ? `${b.gio} · ${b.ngay.split('-').reverse().join('/')}` : 'chưa chọn'}</span></div>
              ))}
              <hr />
              <div className="sum-row total"><span>Tổng giá trị</span><b>{formatTien(tong)}</b></div>
              <div className="sum-row"><span>Tiền cọc ({goi.PhanTramCoc}%)</span><b className="gold">{formatTien(coc)}</b></div>
              <Msg msg={msg} />
              <button className="btn block" disabled={!duLich || busy || (staff && !khach)} onClick={submit}>
                {busy ? 'Đang giữ chỗ…' : 'Xác nhận và giữ chỗ 30 phút'}
              </button>
              {!duLich && <p className="hint">Chọn ngày và giờ cho {buoi.length > 1 ? `đủ ${buoi.length} buổi` : 'buổi chụp'}.</p>}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
