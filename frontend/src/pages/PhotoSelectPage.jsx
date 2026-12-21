// Giao diện IV.1.7 Chọn ảnh online (XL16) – khách hàng / thành viên kỷ yếu
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api.js';
import { BackLink, Msg } from '../components/common.jsx';

export default function PhotoSelectPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loc, setLoc] = useState('tatCa');
  const [mo, setMo] = useState(null); // chỉ số ảnh đang xem lớn
  const [ghiChu, setGhiChu] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api(`/chon-anh/don/${id}`).then(setData).catch((e) => setMsg({ text: e.message })), [id]);
  useEffect(() => { load(); }, [load]);

  const ds = !data ? [] : data.anh.filter((a) => (loc === 'daChon' ? a.DaChon : loc === 'chuaChon' ? !a.DaChon : true));
  const dangXem = mo !== null ? ds[mo] : null;
  useEffect(() => { setGhiChu(dangXem?.GhiChu || ''); }, [dangXem?.IDAnh]); // eslint-disable-line
  useEffect(() => {
    if (mo === null) return;
    const phim = (e) => {
      if (e.key === 'Escape') setMo(null);
      if (e.key === 'ArrowRight') setMo((m) => Math.min(ds.length - 1, m + 1));
      if (e.key === 'ArrowLeft') setMo((m) => Math.max(0, m - 1));
    };
    window.addEventListener('keydown', phim);
    return () => window.removeEventListener('keydown', phim);
  }, [mo, ds.length]);

  if (!data) return <div className="page"><BackLink to={`/don-cua-toi/${id}`}>Chi tiết đơn</BackLink><Msg msg={msg} />{!msg && <p className="muted">Đang tải ảnh…</p>}</div>;
  const { phien, don } = data;
  const khoa = phien.TrangThai === 'DaChot' || don.TrangThai !== 'DaChup';
  const day = data.daChon >= phien.SoAnhDuocChon;

  const capNhatAnh = (idAnh, patch, daChon) => setData((d) => ({ ...d, daChon, anh: d.anh.map((a) => (a.IDAnh === idAnh ? { ...a, ...patch } : a)) }));
  const chon = async (a, note) => {
    setMsg(null);
    try {
      if (a.DaChon && note === undefined) {
        const r = await api(`/chon-anh/phien/${phien.IDPhienChon}/chon/${a.IDAnh}`, { method: 'DELETE' });
        capNhatAnh(a.IDAnh, { DaChon: false, GhiChu: null }, r.daChon);
      } else {
        const r = await api(`/chon-anh/phien/${phien.IDPhienChon}/chon`, { method: 'POST', body: { idAnh: a.IDAnh, ghiChu: note ?? a.GhiChu } });
        capNhatAnh(a.IDAnh, { DaChon: true, GhiChu: note ?? a.GhiChu }, r.daChon);
      }
    } catch (e) { setMsg({ text: e.message }); }
  };
  const chot = async () => {
    if (!window.confirm(`Chốt danh sách ${data.daChon} ảnh? Sau khi chốt, bạn không tự sửa được nữa.`)) return;
    setBusy(true); setMsg(null);
    try { const r = await api(`/chon-anh/phien/${phien.IDPhienChon}/chot`, { method: 'POST' }); setMsg({ type: 'success', text: r.message }); await load(); }
    catch (e) { setMsg({ text: e.message }); }
    finally { setBusy(false); }
  };

  return (
    <div className="page">
      <BackLink to={`/don-cua-toi/${id}`}>Đơn {don.MaDonHang}</BackLink>
      <div className="select-head">
        <div>
          <h1>Chọn ảnh</h1>
          <p className="muted">{don.TenGoi} · Bấm ♡ để chọn ảnh muốn chỉnh sửa, bấm vào ảnh để xem lớn và ghi chú cho thợ hậu kỳ.</p>
        </div>
        <div className="quota">
          <div className="quota-num"><b className={day ? 'gold' : ''}>{data.daChon}</b> / {phien.SoAnhDuocChon}</div>
          <div className="quota-bar"><div style={{ width: `${Math.min(100, (data.daChon / phien.SoAnhDuocChon) * 100)}%` }} /></div>
          <small className="muted">ảnh đã chọn</small>
        </div>
      </div>
      {phien.TrangThai === 'MoLai' && phien.LyDoMoLai && <div className="alert">Studio đã mở lại danh sách để bạn chọn lại: {phien.LyDoMoLai}</div>}
      {phien.TrangThai === 'DaChot' && <div className="alert success">Bạn đã chốt danh sách {data.daChon} ảnh. Muốn thay đổi, vui lòng liên hệ studio để được mở lại.</div>}
      <Msg msg={msg} />
      <div className="card toolbar sticky-bar">
        <div className="seg">
          {[['tatCa', `Tất cả (${data.anh.length})`], ['daChon', `Đã chọn (${data.daChon})`], ['chuaChon', `Chưa chọn (${data.anh.length - data.daChon})`]].map(([k, v]) => (
            <button key={k} className={loc === k ? 'on' : ''} onClick={() => { setLoc(k); setMo(null); }}>{v}</button>
          ))}
        </div>
        <span className="spacer" />
        {day && !khoa && <span className="muted small-text">Đã đủ hạn mức. Muốn thêm ảnh, liên hệ studio để mua thêm.</span>}
        {!khoa && <button className="btn" disabled={busy || data.daChon === 0} onClick={chot}>Chốt danh sách ({data.daChon})</button>}
      </div>
      <div className="photo-grid select">
        {ds.map((a, i) => (
          <figure key={a.IDAnh} className={`photo ${a.DaChon ? 'chosen' : ''}`}>
            <img src={a.thumb} alt={a.TenFile} loading="lazy" onClick={() => setMo(i)} />
            {!khoa && <button className={`heart ${a.DaChon ? 'on' : ''}`} disabled={!a.DaChon && day} title={a.DaChon ? 'Bỏ chọn' : day ? 'Đã đủ hạn mức' : 'Chọn ảnh này'} onClick={() => chon(a)}>{a.DaChon ? '♥' : '♡'}</button>}
            {khoa && a.DaChon && <span className="heart on static">♥</span>}
            <figcaption><span>{a.TenFile}</span>{a.GhiChu && <span title={a.GhiChu}>✎</span>}</figcaption>
          </figure>
        ))}
      </div>
      {!ds.length && <div className="empty-state small">Không có ảnh nào.</div>}

      {dangXem && (
        <div className="lightbox" onClick={() => setMo(null)}>
          <div className="lb-inner" onClick={(e) => e.stopPropagation()}>
            <button className="lb-close" onClick={() => setMo(null)}>✕</button>
            <button className="lb-nav prev" disabled={mo === 0} onClick={() => setMo(mo - 1)}>‹</button>
            <img src={dangXem.preview} alt={dangXem.TenFile} />
            <button className="lb-nav next" disabled={mo === ds.length - 1} onClick={() => setMo(mo + 1)}>›</button>
            <div className="lb-bar">
              <span>{dangXem.TenFile} · {mo + 1}/{ds.length}</span>
              {!khoa ? (
                <>
                  <input placeholder="Ghi chú cho hậu kỳ (VD: làm sáng da, cắt bớt nền)…" value={ghiChu} maxLength={255} onChange={(e) => setGhiChu(e.target.value)} />
                  {dangXem.DaChon ? (
                    <>
                      <button className="btn small" onClick={() => chon(dangXem, ghiChu)}>Lưu ghi chú</button>
                      <button className="btn-ghost small" onClick={() => chon(dangXem)}>Bỏ chọn</button>
                    </>
                  ) : <button className="btn small" disabled={day} onClick={() => chon(dangXem, ghiChu)}>♥ Chọn ảnh này</button>}
                </>
              ) : dangXem.GhiChu && <span className="muted">Ghi chú: {dangXem.GhiChu}</span>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
