// Giao diện IV.4.1 Lịch chụp và cập nhật buổi chụp (XL14) · IV.4.2 Tải ảnh gốc lên (XL15) – Nhiếp ảnh viên
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, formatTien } from '../api.js';
import { Msg, StatusBadge, fmtNgay, fmtGio, fmtNgayGio } from '../components/common.jsx';

const TEN_BUOI = { ChoXepLich: 'Chờ xếp lịch', DaXepLich: 'Đã xếp lịch', DangChup: 'Đang chụp', HoanThanh: 'Hoàn thành', Huy: 'Đã hủy' };
const TEN_PP = { ChoDuyet: 'Chờ duyệt', DaDuyet: 'Đã duyệt', TuChoi: 'Từ chối' };
const pad = (n) => String(n).padStart(2, '0');
const ngayStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const BuoiBadge = ({ tt }) => <span className={`badge buoi-${tt}`}>{TEN_BUOI[tt]}</span>;

function TheBuoiChup({ b, onDone, vuaTua, onTua }) {
  const theRef = useRef();
  const [ghiChu, setGhiChu] = useState(b.GhiChuPhatSinh || '');
  const [pp, setPp] = useState(null);
  const [msg, setMsg] = useState(vuaTua ? { type: 'success', text: vuaTua } : null);
  useEffect(() => { if (vuaTua) theRef.current?.scrollIntoView({ block: 'center' }); }, [vuaTua]);
  const tua = async () => {
    setMsg(null);
    try { onTua(b.IDBuoiChup, (await api(`/demo/buoi/${b.IDBuoiChup}/den-gio`, { method: 'POST' })).message); }
    catch (e) { setMsg({ text: e.message }); }
  };
  const run = async (fn) => {
    setMsg(null);
    try { const r = await fn(); setMsg({ type: 'success', text: r.message }); onDone(); return true; }
    catch (e) { setMsg({ text: e.message }); return false; }
  };
  const doiTrangThai = (trangThai) => run(() => api(`/lich-chup/${b.IDBuoiChup}/trang-thai`, { method: 'PATCH', body: { trangThai, ghiChuPhatSinh: ghiChu } }));
  const deXuat = async (e) => {
    e.preventDefault();
    if (await run(() => api(`/lich-chup/${b.IDBuoiChup}/phu-phi`, { method: 'POST', body: { lyDo: pp.lyDo, soTien: Number(pp.soTien), ghiChuPhatSinh: ghiChu } }))) setPp(null);
  };
  const qua = new Date(b.KetThuc) < new Date() && b.TrangThai === 'DaXepLich';
  return (
    <div ref={theRef} className={`card shoot st-buoi-${b.TrangThai}`}>
      <div className="shoot-main">
        <div className="shoot-time"><b>{fmtGio(b.BatDau)}</b><span>{fmtGio(b.KetThuc)}</span></div>
        <div className="shoot-info">
          <div><b>{b.MaDonHang}</b> · {b.TenGoi} <BuoiBadge tt={b.TrangThai} /> {b.VaiTroTrongCa === 'ThoChinh' && <span className="tag">Thợ chính</span>}</div>
          <div>👤 {b.TenKhachHang} · <a href={`tel:${b.SoDienThoai}`}>{b.SoDienThoai}</a></div>
          <div>📍 {b.DiaDiem ? `${b.DiaDiem} (đi trước ${b.PhutDiChuyen}′)` : b.TenPhong || '—'} · 📷 {b.Ekip}</div>
          {b.GhiChuDon && <div className="muted">Ghi chú của khách: {b.GhiChuDon}</div>}
          <div className="muted">Ảnh đã tải: <b>{b.SoAnh}</b>{b.TrangThai === 'HoanThanh' && b.TrangThaiDon === 'DaXepLich' && !b.NgayGuiAnh && <span className="warn-text"> · chưa gửi cho khách</span>}</div>
        </div>
        <div className="shoot-actions">
          {b.TrangThai === 'DaXepLich' && (
            <>
              <button className="btn" disabled={!b.coTheBatDau} onClick={() => doiTrangThai('DangChup')}>▶ Bắt đầu chụp</button>
              {b.TrangThaiDon === 'DaCoc' && <small className="warn-text center">Đơn còn {b.SoBuoiChoXep} buổi chưa xếp lịch. Chờ Quản lý xếp đủ lịch mới bắt đầu được.</small>}
              {b.TrangThaiDon === 'DaXepLich' && !b.coTheBatDau && <small className="muted center">Mở lúc {fmtNgayGio(new Date(new Date(b.BatDau).getTime() - 30 * 60000))}</small>}
              {b.coTheTua && <button className="btn-ghost small" onClick={tua} title="Chỉ có ở chế độ demo: dời buổi chụp về thời điểm hiện tại">⏩ Tua đến giờ chụp (demo)</button>}
            </>
          )}
          {b.TrangThai === 'DangChup' && <button className="btn" onClick={() => doiTrangThai('HoanThanh')}>✓ Hoàn thành</button>}
          {['DangChup', 'HoanThanh'].includes(b.TrangThai) && ['DaXepLich', 'DaChup'].includes(b.TrangThaiDon) && (
            <Link className="btn-ghost" to={`/quan-tri/tai-anh?buoi=${b.IDBuoiChup}`}>{b.NgayGuiAnh ? '✎ Sửa bộ ảnh' : '⇪ Tải ảnh lên'}</Link>
          )}
        </div>
      </div>
      {qua && <p className="hint warn-text">Buổi chụp đã qua giờ nhưng chưa được cập nhật trạng thái.</p>}
      <div className="shoot-extra">
        <label className="stack">Ghi chú phát sinh (thời tiết, bù giờ, thay đổi địa điểm…)
          <textarea rows={2} value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} />
        </label>
        <div className="row-actions">
          <button className="btn-ghost small" onClick={() => run(() => api(`/lich-chup/${b.IDBuoiChup}/ghi-chu`, { method: 'PATCH', body: { ghiChuPhatSinh: ghiChu } }))}>Lưu ghi chú</button>
          {!pp && b.TrangThai !== 'Huy' && <button className="btn-ghost small" onClick={() => setPp({ lyDo: '', soTien: '' })}>+ Đề xuất phụ phí</button>}
        </div>
        {pp && (
          <form className="pp-form" onSubmit={deXuat}>
            <input required placeholder="Lý do (VD: bù giờ 30 phút)" value={pp.lyDo} onChange={(e) => setPp({ ...pp, lyDo: e.target.value })} />
            <input required type="number" min="1000" step="1000" placeholder="Số tiền (₫)" value={pp.soTien} onChange={(e) => setPp({ ...pp, soTien: e.target.value })} />
            <button className="btn small">Gửi Quản lý duyệt</button>
            <button type="button" className="btn-ghost small" onClick={() => setPp(null)}>Hủy</button>
          </form>
        )}
        {b.phuPhi.length > 0 && (
          <ul className="pp-list">
            {b.phuPhi.map((p) => (
              <li key={p.IDPhuPhi}><span className={`pp-st pp-${p.TrangThai}`}>{TEN_PP[p.TrangThai]}</span> {p.LyDo} · <b>{formatTien(p.SoTien)}</b>
                {p.LyDoTuChoi && <span className="muted"> – {p.LyDoTuChoi}</span>}</li>
            ))}
          </ul>
        )}
        <Msg msg={msg} />
      </div>
    </div>
  );
}

export function ShootSchedulePage() {
  const [tu, setTu] = useState(ngayStr(new Date(Date.now() - 7 * 86400000)));
  const [den, setDen] = useState(ngayStr(new Date(Date.now() + 30 * 86400000)));
  const [ds, setDs] = useState(null);
  const [err, setErr] = useState('');
  const [vuaTua, setVuaTua] = useState(null); // buổi vừa tua sẽ chuyển lên nhóm "Hôm nay"
  const load = useCallback(() => api(`/lich-chup?tu=${tu}&den=${den}`).then(setDs).catch((e) => setErr(e.message)), [tu, den]);
  useEffect(() => { load(); }, [load]);
  const nhom = [];
  for (const b of ds || []) {
    const k = ngayStr(new Date(b.BatDau));
    if (!nhom.length || nhom.at(-1)[0] !== k) nhom.push([k, []]);
    nhom.at(-1)[1].push(b);
  }
  const homNay = ngayStr(new Date());
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Lịch chụp của tôi</h1><p className="muted">Chỉ hiện các buổi bạn được phân công. Trạng thái: Đã xếp lịch → Đang chụp (mở từ 30 phút trước giờ chụp) → Hoàn thành.</p></div>
      </div>
      {err && <div className="alert error">{err}</div>}
      <div className="card toolbar">
        <label className="inline">Từ <input type="date" value={tu} onChange={(e) => setTu(e.target.value)} /></label>
        <label className="inline">Đến <input type="date" value={den} onChange={(e) => setDen(e.target.value)} /></label>
        <span className="tag">{ds?.length || 0} buổi</span>
      </div>
      {ds && !ds.length && <div className="empty-state small">Không có buổi chụp nào trong khoảng thời gian này.</div>}
      {nhom.map(([ngay, list]) => (
        <div key={ngay} className="day-group">
          <h3 className="day-title">{fmtNgay(ngay + 'T00:00')} {ngay === homNay && <span className="tag warn">Hôm nay</span>}</h3>
          {list.map((b) => <TheBuoiChup key={b.IDBuoiChup} b={b} onDone={load} vuaTua={vuaTua?.id === b.IDBuoiChup ? vuaTua.text : null}
            onTua={async (id, text) => { await load(); setVuaTua({ id, text }); }} />)}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Tải ảnh lên
// Tải thẳng file lên đường dẫn có chữ ký (giống pre-signed URL), có thanh tiến độ cho từng file
function taiLenFile(url, file, onTienDo) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', 'image/jpeg');
    xhr.upload.onprogress = (e) => e.lengthComputable && onTienDo(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(JSON.parse(xhr.responseText || '{}').message || `Lỗi ${xhr.status}`)));
    xhr.onerror = () => reject(new Error('Mất kết nối'));
    xhr.send(file);
  });
}

export function UploadPage() {
  const [params, setParams] = useSearchParams();
  const idBuoi = params.get('buoi');
  const [dsBuoi, setDsBuoi] = useState([]);
  const [data, setData] = useState(null);
  const [hang, setHang] = useState([]);
  const [msg, setMsg] = useState(null);
  const [keo, setKeo] = useState(false);
  const [chon, setChon] = useState(() => new Set()); // ảnh đang đánh dấu để xóa
  const [busy, setBusy] = useState(false);
  const inputRef = useRef();

  useEffect(() => {
    api(`/lich-chup?tu=${ngayStr(new Date(Date.now() - 60 * 86400000))}`).then((ds) => {
      const coTheTai = ds.filter((b) => ['DangChup', 'HoanThanh'].includes(b.TrangThai));
      setDsBuoi(coTheTai);
      if (!idBuoi && coTheTai.length) setParams({ buoi: coTheTai.find((b) => b.TrangThaiDon === 'DaXepLich')?.IDBuoiChup || coTheTai[0].IDBuoiChup });
    });
  }, []); // eslint-disable-line
  const load = useCallback(() => idBuoi && api(`/lich-chup/${idBuoi}/anh`).then(setData).catch((e) => setMsg({ text: e.message })), [idBuoi]);
  useEffect(() => { setData(null); setChon(new Set()); setHang([]); load(); }, [load]);
  // Còn ảnh đang tạo preview thì tự làm mới
  useEffect(() => {
    if (!data?.anh.some((a) => a.dangXuLy)) return;
    const t = setTimeout(load, 1500);
    return () => clearTimeout(t);
  }, [data, load]);

  const capNhat = (ten, patch) => setHang((h) => h.map((x) => (x.ten === ten ? { ...x, ...patch } : x)));
  const taiLen = async (files) => {
    files = [...files];
    if (!files.length) return;
    setMsg(null);
    try {
      const { ketQua } = await api(`/lich-chup/${idBuoi}/anh/xin-url`, { method: 'POST', body: { files: files.map((f) => ({ ten: f.name, kichThuoc: f.size, loai: f.type })) } });
      setHang(ketQua.map((k) => ({ ten: k.ten, trangThai: k.trangThai === 'ok' ? 'cho' : k.trangThai, lyDo: k.lyDo, tienDo: 0 })));
      for (const k of ketQua.filter((x) => x.trangThai === 'ok')) {
        const file = files.find((f) => f.name === k.ten);
        try {
          capNhat(k.ten, { trangThai: 'dangTai' });
          await taiLenFile(k.uploadUrl, file, (p) => capNhat(k.ten, { tienDo: p }));
          await api(`/lich-chup/${idBuoi}/anh/xac-nhan`, { method: 'POST', body: { ten: k.ten, key: k.key } });
          capNhat(k.ten, { trangThai: 'xong', tienDo: 100 });
        } catch (e) { capNhat(k.ten, { trangThai: 'loi', lyDo: e.message }); }
      }
      load();
    } catch (e) { setMsg({ text: e.message }); }
  };
  const xoaAnh = async (ds) => {
    const khachChon = ds.filter((a) => a.khachDaChon).length;
    if (!window.confirm(`Xóa ${ds.length === 1 ? `ảnh ${ds[0].TenFile}` : `${ds.length} ảnh đã đánh dấu`}? Ảnh bị xóa không khôi phục được.${khachChon ? `\n\nKhách đã chọn ${khachChon} ảnh trong số này. Hệ thống sẽ báo để khách chọn ảnh khác.` : ''}`)) return;
    setBusy(true); setMsg(null);
    const gui = (xacNhan) => api(`/lich-chup/${idBuoi}/anh/xoa`, { method: 'POST', body: { ids: ds.map((a) => a.IDAnh), xacNhan } });
    try {
      let r;
      try { r = await gui(khachChon > 0); }
      catch (e) { // khách vừa chọn thêm ảnh sau khi trang được tải
        if (!e.data?.canXacNhan) throw e;
        if (!window.confirm(`${e.message}. Vẫn xóa và báo khách chọn ảnh khác?`)) return;
        r = await gui(true);
      }
      setMsg({ type: 'success', text: r.message }); setChon(new Set());
    } catch (e) { setMsg({ text: e.message }); }
    finally { setBusy(false); load(); }
  };
  const guiAnh = async () => {
    if (!window.confirm(`Gửi ${data.anh.length} ảnh cho khách chọn? Bạn vẫn thêm hoặc xóa ảnh được cho đến khi khách chốt danh sách.`)) return;
    setBusy(true); setMsg(null);
    try { const r = await api(`/lich-chup/${idBuoi}/gui-anh`, { method: 'POST' }); setMsg({ type: 'success', text: r.message }); }
    catch (e) { setMsg({ text: e.message }); }
    finally { setBusy(false); load(); }
  };
  const danhDau = (id) => setChon((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const dangTai = hang.some((h) => ['cho', 'dangTai'].includes(h.trangThai));
  const anhDaDau = data ? data.anh.filter((a) => chon.has(a.IDAnh)) : [];
  const nhan = { cho: 'Chờ tải', dangTai: 'Đang tải', xong: '✓ Xong', trung: 'Trùng tên – bỏ qua', loi: 'Lỗi' };

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Tải ảnh lên</h1><p className="muted">Chỉ tải ảnh JPEG đã lọc (ảnh RAW lưu trên ổ cứng studio). Tệp trùng tên bị bỏ qua; hệ thống tự tạo bản preview có watermark. Khách chỉ thấy ảnh sau khi bạn bấm "Gửi ảnh cho khách".</p></div>
      </div>
      <Msg msg={msg} />
      <div className="card toolbar">
        <label className="inline">Buổi chụp
          <select value={idBuoi || ''} onChange={(e) => setParams({ buoi: e.target.value })}>
            {!dsBuoi.length && <option value="">Chưa có buổi đang chụp / đã hoàn thành</option>}
            {dsBuoi.map((b) => <option key={b.IDBuoiChup} value={b.IDBuoiChup}>{b.MaDonHang} · {b.TenKhachHang} · {fmtNgayGio(b.BatDau)} ({TEN_BUOI[b.TrangThai]})</option>)}
          </select>
        </label>
        {data && <StatusBadge trangThai={data.buoi.TrangThaiDon} />}
      </div>
      {!dsBuoi.length && <div className="empty-state small">Bấm "Bắt đầu chụp" ở trang <Link to="/quan-tri/lich-chup">Lịch chụp của tôi</Link> trước khi tải ảnh.</div>}
      {data && (
        <>
          {data.coTheTaiLen ? (
            <div className={`dropzone ${keo ? 'over' : ''}`} onClick={() => inputRef.current.click()}
              onDragOver={(e) => { e.preventDefault(); setKeo(true); }} onDragLeave={() => setKeo(false)}
              onDrop={(e) => { e.preventDefault(); setKeo(false); taiLen(e.dataTransfer.files); }}>
              <div className="dz-icon">⇪</div>
              <b>Kéo thả ảnh JPEG vào đây</b> hoặc bấm để chọn file
              <small className="muted">Tối đa 30 MB/ảnh</small>
              <input ref={inputRef} type="file" accept=".jpg,.jpeg,image/jpeg" multiple hidden onChange={(e) => { taiLen(e.target.files); e.target.value = ''; }} />
            </div>
          ) : <div className="alert">{data.buoi.TrangThaiDon === 'DangHauKy'
            ? 'Khách đã chốt danh sách ảnh. Cần sửa bộ ảnh thì nhờ Quản lý mở lại phiên chọn ảnh ở trang Phê duyệt.'
            : 'Đơn đã qua bước chọn ảnh, bộ ảnh chỉ còn để xem.'}</div>}
          {data.coTheTaiLen && (
            <div className="card toolbar send-bar">
              {data.buoi.NgayGuiAnh ? (
                <span>{data.buoi.TrangThaiDon === 'DaChup'
                  ? <><b>✓ Đã gửi cho khách.</b> Bạn vẫn thêm hoặc xóa ảnh được cho đến khi khách chốt danh sách.</>
                  : <><b>✓ Đã xác nhận bộ ảnh.</b> Khách được mời chọn khi ảnh xử lý xong và mọi buổi chụp của đơn đã gửi ảnh.</>}</span>
              ) : (
                <>
                  <span><b>Khách chưa thấy các ảnh này.</b> {data.buoi.TrangThai === 'HoanThanh'
                    ? 'Kiểm tra, xóa ảnh lỗi rồi bấm gửi.'
                    : <>Chụp xong, bấm "Hoàn thành" ở <Link to="/quan-tri/lich-chup">Lịch chụp của tôi</Link> rồi quay lại đây để gửi.</>}</span>
                  <span className="spacer" />
                  <button className="btn" disabled={busy || dangTai || !data.anh.length || data.buoi.TrangThai !== 'HoanThanh'} onClick={guiAnh}>Gửi ảnh cho khách ({data.anh.length})</button>
                </>
              )}
            </div>
          )}
          {hang.length > 0 && (
            <div className="card upload-queue">
              {hang.map((h) => (
                <div key={h.ten} className={`uq-row uq-${h.trangThai}`}>
                  <span className="uq-name">{h.ten}</span>
                  <div className="uq-bar"><div style={{ width: `${h.tienDo}%` }} /></div>
                  <span className="uq-st">{nhan[h.trangThai]}{h.lyDo && h.trangThai !== 'trung' ? `: ${h.lyDo}` : ''}</span>
                </div>
              ))}
            </div>
          )}
          <div className="card">
            <h3>{data.anh.length} ảnh của buổi chụp {data.anh.some((a) => a.dangXuLy) && <span className="muted small-text">· đang tạo preview…</span>}</h3>
            {data.coTheTaiLen && data.anh.length > 0 && (
              <div className="row-actions pick-bar">
                <button className="btn-ghost small" onClick={() => setChon(anhDaDau.length === data.anh.length ? new Set() : new Set(data.anh.map((a) => a.IDAnh)))}>{anhDaDau.length === data.anh.length ? 'Bỏ đánh dấu' : 'Đánh dấu tất cả'}</button>
                <button className="btn-ghost small danger" disabled={busy || !anhDaDau.length} onClick={() => xoaAnh(anhDaDau)}>Xóa ảnh đã đánh dấu ({anhDaDau.length})</button>
              </div>
            )}
            <div className="photo-grid">
              {data.anh.map((a) => (
                <figure key={a.IDAnh} className={`photo ${chon.has(a.IDAnh) ? 'marked' : ''}`}>
                  {data.coTheTaiLen && <input type="checkbox" className="pick" aria-label={`Đánh dấu ${a.TenFile}`} checked={chon.has(a.IDAnh)} onChange={() => danhDau(a.IDAnh)} />}
                  {a.khachDaChon && <span className="tag picked" title="Khách đã chọn ảnh này">♥ Khách chọn</span>}
                  {a.dangXuLy ? <div className="photo-wait">Đang tạo preview…</div> : <a href={a.preview} target="_blank" rel="noreferrer"><img src={a.thumb} alt={a.TenFile} loading="lazy" /></a>}
                  <figcaption>
                    <span title={`${a.NguoiTai} · ${fmtNgayGio(a.NgayUpload)}`}>{a.TenFile}</span>
                    <span className="photo-tools">
                      <a href={a.goc} title="Tải ảnh gốc">⬇</a>
                      {data.coTheTaiLen && <button title="Xóa" disabled={busy} onClick={() => xoaAnh([a])}>✕</button>}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
