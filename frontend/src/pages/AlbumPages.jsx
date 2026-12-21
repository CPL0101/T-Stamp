// Giao diện album (đợt 4):
// IV.3 Phân công hậu kỳ (Quản lý, XL12) · IV.5.1 Album được giao · IV.5.2 Xử lý phản hồi & tải bản nháp (Hậu kỳ, XL17)
// IV.1.8 Duyệt album và phản hồi (Khách hàng, XL18): album lật trang 2D, ghim nhận xét theo tọa độ 0–1
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { BackLink, Msg, StatusBadge, fmtNgay, fmtNgayGio } from '../components/common.jsx';

export const TEN_TT_ALBUM = {
  ChoPhanCong: 'Chờ phân công', DangThietKe: 'Đang thiết kế', ChoDuyet: 'Chờ khách duyệt',
  YeuCauSua: 'Khách yêu cầu sửa', DaDuyet: 'Đã duyệt', DaXuatFile: 'Đã xuất file',
};
const TEN_TT_GHIM = { Mo: 'Chưa xử lý', DaXuLy: 'Đã xử lý', KhongTheXuLy: 'Không thể xử lý' };
export const AlbumBadge = ({ tt }) => <span className={`al-st al-${tt}`}>{TEN_TT_ALBUM[tt]}</span>;

function HanNop({ album }) {
  if (!album.Deadline) return <span className="muted">—</span>;
  const con = Math.ceil((new Date(album.Deadline).setHours(23, 59) - Date.now()) / 86400000);
  const chuaNop = !album.PhienBanMoiNhat;
  return (
    <span className={chuaNop && con < 0 ? 'han-tre' : chuaNop && con <= 2 ? 'han-gan' : ''}>
      {fmtNgay(album.Deadline)}{chuaNop && (con < 0 ? ` · trễ ${-con} ngày` : ` · còn ${con} ngày`)}
    </span>
  );
}

// ---------------------------------------------------------------- Album lật trang 2D
// Trang 1 là bìa (một trang), sau đó mỗi lần lật hiện 2 trang đối nhau.
function chiaTrai(trang) {
  const ds = [[trang[0]]];
  for (let i = 1; i < trang.length; i += 2) ds.push(trang.slice(i, i + 2));
  return ds;
}

export function Flipbook({ trang, choGhim = false, onThemGhim, ghimChon, onChonGhim, trangMo, setTrangMo }) {
  const trai = useMemo(() => chiaTrai(trang), [trang]);
  const [nhap, setNhap] = useState(null); // { idTrang, x, y }
  const [noiDung, setNoiDung] = useState('');
  const [huong, setHuong] = useState('next');
  const idx = Math.max(0, trai.findIndex((s) => s.some((t) => t.SoTrang === trangMo)));
  const di = (d) => {
    const moi = Math.min(trai.length - 1, Math.max(0, idx + d));
    setHuong(d > 0 ? 'next' : 'prev'); setNhap(null); setTrangMo(trai[moi][0].SoTrang);
  };
  useEffect(() => {
    const k = (e) => { if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return; if (e.key === 'ArrowRight') di(1); if (e.key === 'ArrowLeft') di(-1); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  const bamTrang = (e, t) => {
    if (!choGhim) return;
    const r = e.currentTarget.getBoundingClientRect();
    setNhap({ idTrang: t.IDTrang, x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
    setNoiDung('');
  };
  const gui = async (e) => {
    e.preventDefault();
    if (await onThemGhim(nhap, noiDung)) setNhap(null);
  };
  if (!trang.length) return null;
  const spread = trai[idx];
  let stt = 0;
  const soThuTu = {};
  trang.forEach((t) => t.ghim.forEach((g) => { soThuTu[g.IDGhim] = ++stt; }));

  return (
    <div className="flipbook">
      <div className="fb-stage">
        <button className="fb-nav" disabled={idx === 0} onClick={() => di(-1)} aria-label="Trang trước">‹</button>
        <div key={`${idx}-${huong}`} className={`fb-spread fb-${huong} ${spread.length === 1 ? 'single' : ''}`}>
          {spread.map((t) => (
            <div key={t.IDTrang} className={`fb-page ${choGhim ? 'can-pin' : ''}`} onClick={(e) => bamTrang(e, t)}>
              <img src={t.url} alt={`Trang ${t.SoTrang}`} draggable={false} />
              {t.ghim.map((g) => (
                <button key={g.IDGhim} type="button" title={g.NoiDung}
                  className={`pin pin-${g.TrangThai} ${ghimChon === g.IDGhim ? 'on' : ''}`}
                  style={{ left: `${g.x * 100}%`, top: `${g.y * 100}%` }}
                  onClick={(e) => { e.stopPropagation(); onChonGhim?.(g.IDGhim); }}>{soThuTu[g.IDGhim]}</button>
              ))}
              {nhap?.idTrang === t.IDTrang && (
                <>
                  <span className="pin pin-new" style={{ left: `${nhap.x * 100}%`, top: `${nhap.y * 100}%` }}>+</span>
                  <form className="pin-form" style={{ left: `${Math.min(nhap.x, 0.55) * 100}%`, top: `${Math.min(nhap.y, 0.7) * 100}%` }}
                    onClick={(e) => e.stopPropagation()} onSubmit={gui}>
                    <textarea autoFocus required rows={3} placeholder="Nhận xét cho vị trí này…" value={noiDung} onChange={(e) => setNoiDung(e.target.value)} />
                    <div className="row-actions"><button className="btn small">Ghim</button><button type="button" className="btn-ghost small" onClick={() => setNhap(null)}>Hủy</button></div>
                  </form>
                </>
              )}
              <span className="fb-no">{t.SoTrang}</span>
            </div>
          ))}
        </div>
        <button className="fb-nav" disabled={idx === trai.length - 1} onClick={() => di(1)} aria-label="Trang sau">›</button>
      </div>
      <div className="fb-strip">
        {trai.map((s, i) => (
          <button key={i} className={i === idx ? 'on' : ''} onClick={() => { setHuong(i > idx ? 'next' : 'prev'); setNhap(null); setTrangMo(s[0].SoTrang); }}>
            {s.map((t) => <img key={t.IDTrang} src={t.url} alt="" />)}
            <small>{s.map((t) => t.SoTrang).join('–')}{s.some((t) => t.ghim.length) && ' •'}</small>
          </button>
        ))}
      </div>
      {choGhim && <p className="hint center">Bấm vào vị trí bất kỳ trên trang để ghim nhận xét. Dùng phím ← → để lật trang.</p>}
    </div>
  );
}

function DanhSachGhim({ trang, ghimChon, onChon, renderThem }) {
  let stt = 0;
  const ds = trang.flatMap((t) => t.ghim.map((g) => ({ ...g, SoTrang: t.SoTrang, stt: ++stt })));
  if (!ds.length) return <p className="muted">Chưa có ghim nhận xét.</p>;
  return (
    <ol className="ghim-list">
      {ds.map((g) => (
        <li key={g.IDGhim} className={ghimChon === g.IDGhim ? 'on' : ''} onClick={() => onChon(g)}>
          <span className={`pin pin-${g.TrangThai} static`}>{g.stt}</span>
          <div>
            <div className="ghim-head"><b>Trang {g.SoTrang}</b> <span className={`gh-st gh-${g.TrangThai}`}>{TEN_TT_GHIM[g.TrangThai]}</span></div>
            <p>{g.NoiDung}</p>
            {g.LyDoKhongXuLy && <p className="ly-do">Lý do không xử lý: {g.LyDoKhongXuLy}</p>}
            <small className="muted">{g.NguoiTao} · {fmtNgayGio(g.NgayTao)}{g.NguoiXuLy && ` · xử lý: ${g.NguoiXuLy}`}</small>
            {renderThem?.(g)}
          </div>
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------- Khách hàng: duyệt album và phản hồi (XL18)
export function AlbumReviewPage() {
  const { id, idAlbum } = useParams();
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState(null);
  const [chonPB, setChonPB] = useState(null);
  const [trangMo, setTrangMo] = useState(1);
  const [ghimChon, setGhimChon] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api(`/album/${idAlbum}`).then((d) => { setData(d); setChonPB((c) => c ?? d.phienBan[0]?.IDPhienBan); }).catch((e) => setMsg({ text: e.message })), [idAlbum]);
  useEffect(() => { load(); }, [load]);
  if (!data) return <div className="container"><Msg msg={msg} /></div>;
  const { album, phienBan } = data;
  const moiNhat = phienBan[0];
  const pb = phienBan.find((p) => p.IDPhienBan === chonPB) || moiNhat;
  const truoc = pb && phienBan.find((p) => p.SoPhienBan === pb.SoPhienBan - 1);
  const dangDuyet = pb && pb === moiNhat && pb.TrangThai === 'ChoDuyet';
  const soGhim = pb ? pb.trang.reduce((n, t) => n + t.ghim.length, 0) : 0;

  const run = async (fn) => {
    setMsg(null); setBusy(true);
    try { const r = await fn(); if (r?.message) setMsg({ type: 'success', text: r.message }); await load(); return true; } catch (e) { setMsg({ text: e.message }); return false; } finally { setBusy(false); }
  };
  const themGhim = (nhap, noiDung) => run(() => api(`/album/trang/${nhap.idTrang}/ghim`, { method: 'POST', body: { x: nhap.x, y: nhap.y, noiDung } }));
  const chonGhim = (g) => { setGhimChon(g.IDGhim); setTrangMo(g.SoTrang); };

  return (
    <div className="container album-page">
      <BackLink to={`/don-cua-toi/${id}`}>Đơn {album.MaDonHang}</BackLink>
      <div className="page-head">
        <div>
          <h1>{album.TenAlbum}</h1>
          <p className="muted">{album.SoTrangCamKet} trang · <AlbumBadge tt={album.TrangThai} /> · còn {album.conLuotSua}/{album.SoLanSuaToiDa} lượt sửa</p>
        </div>
        {phienBan.length > 1 && (
          <label className="pb-select">Phiên bản
            <select value={pb?.IDPhienBan} onChange={(e) => { setChonPB(Number(e.target.value)); setGhimChon(null); setTrangMo(1); }}>
              {phienBan.map((p) => <option key={p.IDPhienBan} value={p.IDPhienBan}>v{p.SoPhienBan}{p === moiNhat ? ' (mới nhất)' : ''} – {fmtNgay(p.NgayUpload)}</option>)}
            </select>
          </label>
        )}
      </div>
      <Msg msg={msg} />

      {!pb ? (
        <div className="empty-state"><div className="empty-icon">❒</div><h3>Studio đang thiết kế album</h3>
          <p className="muted">Bạn sẽ nhận thông báo khi có bản nháp đầu tiên{album.Deadline && <> (dự kiến trước {fmtNgay(album.Deadline)})</>}.</p></div>
      ) : (
        <div className="album-layout">
          <div className="card">
            {pb !== moiNhat && <div className="alert">Bạn đang xem bản cũ v{pb.SoPhienBan}. Chỉ phiên bản mới nhất mới nhận nhận xét và duyệt.</div>}
            {pb === moiNhat && pb.TrangThai === 'YeuCauSua' && <div className="alert">Đã gửi yêu cầu sửa bản v{pb.SoPhienBan}. Studio đang chỉnh sửa, bạn sẽ được báo khi có bản mới.</div>}
            {album.TrangThai === 'DaDuyet' && <div className="alert success">Bạn đã duyệt album{album.NgayHoanThanh && ` lúc ${fmtNgayGio(album.NgayHoanThanh)}`}. Sau khi tất toán, studio sẽ xuất file in và bàn giao ảnh.</div>}
            <Flipbook trang={pb.trang} choGhim={dangDuyet} onThemGhim={themGhim} ghimChon={ghimChon}
              onChonGhim={(idG) => setGhimChon(idG)} trangMo={trangMo} setTrangMo={setTrangMo} />
          </div>
          <aside className="card album-side">
            <h3>Nhận xét bản v{pb.SoPhienBan} <span className="muted">({soGhim})</span></h3>
            <DanhSachGhim trang={pb.trang} ghimChon={ghimChon} onChon={chonGhim}
              renderThem={(g) => dangDuyet && g.cuaToi && (
                <button className="link-btn danger" onClick={(e) => { e.stopPropagation(); run(() => api(`/album/ghim/${g.IDGhim}`, { method: 'DELETE' })); }}>Xóa ghim</button>
              )} />
            {truoc && truoc.trang.some((t) => t.ghim.length) && (
              <details className="prev-pins" open={pb === moiNhat}>
                <summary>Phản hồi ở bản v{truoc.SoPhienBan} đã được xử lý thế nào</summary>
                <DanhSachGhim trang={truoc.trang} onChon={() => {}} />
              </details>
            )}
            {dangDuyet && (
              <div className="album-actions">
                <button className="btn-ghost" disabled={busy || !soGhim || album.conLuotSua <= 0}
                  onClick={() => window.confirm(`Gửi ${soGhim} nhận xét cho hậu kỳ? Thao tác dùng 1 trong ${album.conLuotSua} lượt sửa còn lại.`) && run(() => api(`/album/phien-ban/${pb.IDPhienBan}/yeu-cau-sua`, { method: 'POST' }))}>
                  Gửi yêu cầu sửa · còn {album.conLuotSua} lượt
                </button>
                {album.conLuotSua <= 0 && <p className="hint">Đã hết lượt sửa của gói. Liên hệ studio để mua thêm lượt sửa (300.000 đ/lần), hoặc duyệt album.</p>}
                {!soGhim && album.conLuotSua > 0 && <p className="hint">Muốn sửa: ghim nhận xét lên trang trước, rồi gửi yêu cầu.</p>}
                <button className="btn" disabled={busy}
                  onClick={() => window.confirm(soGhim ? `Bạn còn ${soGhim} ghim chưa gửi. Duyệt album thì các ghim này sẽ không được xử lý. Tiếp tục duyệt?` : 'Duyệt album này? Sau khi duyệt, layout được giữ nguyên để in.') && run(() => api(`/album/phien-ban/${pb.IDPhienBan}/duyet`, { method: 'POST' }))}>
                  ✓ Duyệt album
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Quản lý: phân công hậu kỳ (XL12 bước 8)
export function AssignPostPage() {
  const [data, setData] = useState(null);
  const [chon, setChon] = useState({});
  const [msg, setMsg] = useState(null);
  const load = () => api('/album/phan-cong').then(setData).catch((e) => setMsg({ text: e.message }));
  useEffect(() => { load(); }, []);
  const giao = async (a) => {
    setMsg(null);
    try { setMsg({ type: 'success', text: (await api(`/album/${a.IDAlbum}/phan-cong`, { method: 'PUT', body: { idNhanVien: chon[a.IDAlbum] } })).message }); load(); } catch (e) { setMsg({ text: e.message }); }
  };
  if (!data) return <div className="page"><Msg msg={msg} /></div>;
  const choGiao = data.albums.filter((a) => a.TrangThai === 'ChoPhanCong').length;
  return (
    <div className="page">
      <div className="page-head"><div><h1>Phân công hậu kỳ</h1>
        <p className="muted">Giao từng album cho một nhân viên hậu kỳ. Giao lại khi người cũ nghỉ việc: Deadline và các bản nháp được giữ nguyên.</p></div>
        {choGiao > 0 && <span className="badge warn">{choGiao} album chờ phân công</span>}
      </div>
      <Msg msg={msg} />
      <div className="hk-load">
        {data.hauKy.map((h) => <div key={h.IDNhanVien} className="card mini"><b>{h.HoTen}</b><span className="muted">{h.SoAlbumDangLam} album đang làm</span></div>)}
      </div>
      <div className="card">
        {!data.albums.length ? <p className="muted">Không có album nào cần xử lý.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Đơn / album</th><th>Khách · gói</th><th>Ảnh chọn</th><th>Hạn bản nháp đầu</th><th>Trạng thái</th><th>Hậu kỳ</th></tr></thead>
              <tbody>
                {data.albums.map((a) => (
                  <tr key={a.IDAlbum}>
                    <td><Link to={`/quan-tri/album/${a.IDAlbum}`}><b>{a.MaDonHang}</b></Link><br /><small>{a.TenAlbum} · {a.SoTrangCamKet} trang</small></td>
                    <td>{a.TenKhach}<br /><small className="muted">{a.TenGoi}</small></td>
                    <td>{a.SoAnhChon}</td>
                    <td><HanNop album={a} /></td>
                    <td><AlbumBadge tt={a.TrangThai} />{a.PhienBanMoiNhat && <small className="muted"> v{a.PhienBanMoiNhat}</small>}<br /><StatusBadge trangThai={a.TrangThaiDon} /></td>
                    <td>
                      <div className="inline-form">
                        <select value={chon[a.IDAlbum] ?? a.IDNhanVienHauKy ?? ''} onChange={(e) => setChon({ ...chon, [a.IDAlbum]: Number(e.target.value) })}>
                          <option value="" disabled>Chọn hậu kỳ…</option>
                          {data.hauKy.map((h) => <option key={h.IDNhanVien} value={h.IDNhanVien}>{h.HoTen} ({h.SoAlbumDangLam})</option>)}
                        </select>
                        <button className="btn small" disabled={!chon[a.IDAlbum] || chon[a.IDAlbum] === a.IDNhanVienHauKy} onClick={() => giao(a)}>
                          {a.IDNhanVienHauKy ? 'Giao lại' : 'Giao'}
                        </button>
                      </div>
                    </td>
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

// ---------------------------------------------------------------- Hậu kỳ: album được giao (IV.5.1)
export function MyAlbumsPage() {
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState(null);
  useEffect(() => { api('/album/cua-toi').then(setData).catch((e) => setMsg({ text: e.message })); }, []);
  if (!data) return <div className="page"><Msg msg={msg} /></div>;
  const canLam = data.albums.filter((a) => ['DangThietKe', 'YeuCauSua'].includes(a.TrangThai));
  return (
    <div className="page">
      <div className="page-head"><div><h1>Album được giao</h1><p className="muted">Album Quản lý đã giao cho bạn, kèm hạn nộp bản nháp đầu và phiên bản hiện tại.</p></div></div>
      <div className="stat-row">
        <div className="card stat"><b>{canLam.length}</b><span>cần làm</span></div>
        <div className="card stat"><b>{data.albums.filter((a) => a.TrangThai === 'YeuCauSua').length}</b><span>khách yêu cầu sửa</span></div>
        <div className={`card stat ${data.sapDenHan ? 'warn' : ''}`}><b>{data.sapDenHan}</b><span>sắp/quá hạn bản nháp đầu</span></div>
        <div className="card stat"><b>{data.albums.filter((a) => a.TrangThai === 'ChoDuyet').length}</b><span>chờ khách duyệt</span></div>
      </div>
      {!data.albums.length ? <div className="empty-state small">Bạn chưa được giao album nào.</div> : (
        <div className="album-grid">
          {data.albums.map((a) => (
            <Link key={a.IDAlbum} to={`/quan-tri/album/${a.IDAlbum}`} className={`card album-card al-card-${a.TrangThai}`}>
              <div className="ghim-head"><b>{a.MaDonHang}</b><AlbumBadge tt={a.TrangThai} /></div>
              <h3>{a.TenAlbum}</h3>
              <p className="muted">{a.TenKhach} · {a.TenGoi}</p>
              <p>{a.SoTrangCamKet} trang · bản hiện tại: {a.PhienBanMoiNhat ? `v${a.PhienBanMoiNhat}` : 'chưa có'} · sửa {a.SoLanSuaDaDung}/{a.SoLanSuaToiDa}</p>
              <p>Hạn bản nháp đầu: <HanNop album={a} /></p>
              {a.GhimMo > 0 && <p className="han-tre">{a.GhimMo} ghim chưa xử lý</p>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Hậu kỳ: xử lý phản hồi và tải bản nháp (IV.5.2, XL17)
function taiLenFile(url, file) {
  return fetch(url, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: file }).then(async (r) => {
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || `Lỗi ${r.status}`);
  });
}

function GhimCheck({ g, onDoi }) {
  const [lyDo, setLyDo] = useState('');
  const [moLyDo, setMoLyDo] = useState(false);
  if (g.TrangThai !== 'Mo') return <button className="link-btn" onClick={(e) => { e.stopPropagation(); onDoi(g, 'Mo'); }}>Đánh dấu lại chưa xử lý</button>;
  return (
    <div className="row-actions" onClick={(e) => e.stopPropagation()}>
      <button className="btn small" onClick={() => onDoi(g, 'DaXuLy')}>✓ Đã xử lý</button>
      {!moLyDo ? <button className="btn-ghost small" onClick={() => setMoLyDo(true)}>Không thể xử lý…</button> : (
        <form className="inline-form" onSubmit={(e) => { e.preventDefault(); onDoi(g, 'KhongTheXuLy', lyDo); }}>
          <input autoFocus required placeholder="Lý do (khách sẽ thấy)" value={lyDo} onChange={(e) => setLyDo(e.target.value)} />
          <button className="btn-ghost small">Lưu</button>
        </form>
      )}
    </div>
  );
}

export function AlbumWorkPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState(null);
  const [files, setFiles] = useState([]);
  const [tienDo, setTienDo] = useState(null);
  const [chonPB, setChonPB] = useState(null);
  const [trangMo, setTrangMo] = useState(1);
  const [ghimChon, setGhimChon] = useState(null);
  const load = useCallback(() => api(`/album/${id}`).then(setData).catch((e) => setMsg({ text: e.message })), [id]);
  useEffect(() => { load(); }, [load]);
  if (!data) return <div className="page"><Msg msg={msg} /></div>;
  const { album, phienBan, anhDaChon, laHauKyPhuTrach } = data;
  const moiNhat = phienBan[0];
  const pb = phienBan.find((p) => p.IDPhienBan === chonPB) || moiNhat;
  const canSua = moiNhat?.TrangThai === 'YeuCauSua';
  const ghimMo = canSua ? moiNhat.trang.reduce((n, t) => n + t.ghim.filter((g) => g.TrangThai === 'Mo').length, 0) : 0;
  const choTai = laHauKyPhuTrach && ['DangThietKe', 'YeuCauSua'].includes(album.TrangThai) && ['DangHauKy', 'ChoDuyetLayout'].includes(album.TrangThaiDon);
  const soMoi = (moiNhat?.SoPhienBan || 0) + 1;

  const doiGhim = async (g, trangThai, lyDo) => {
    setMsg(null);
    try { await api(`/album/ghim/${g.IDGhim}`, { method: 'PATCH', body: { trangThai, lyDo } }); load(); } catch (e) { setMsg({ text: e.message }); }
  };
  const nop = async (keys) => {
    const r = await api(`/album/${album.IDAlbum}/phien-ban`, { method: 'POST', body: { keys } });
    setMsg({ type: 'success', text: r.message }); setFiles([]); setChonPB(null); setTrangMo(1); load();
  };
  const taiLen = async () => {
    setMsg(null);
    try {
      const { ds } = await api(`/album/${album.IDAlbum}/xin-url`, { method: 'POST', body: { soTrang: files.length } });
      for (const [i, f] of files.entries()) { setTienDo(`Đang tải trang ${i + 1}/${files.length}…`); await taiLenFile(ds[i].url, f); }
      setTienDo('Đang tạo bản xem có watermark…');
      await nop(ds.map((d) => d.key));
    } catch (e) { setMsg({ text: e.message }); } finally { setTienDo(null); }
  };
  const trangMau = async () => {
    setMsg(null);
    try {
      setTienDo('Đang dàn trang mẫu từ ảnh khách đã chọn…');
      const { keys } = await api(`/album/${album.IDAlbum}/tao-trang-mau`, { method: 'POST' });
      setTienDo('Đang tải lên bản nháp…');
      await nop(keys);
    } catch (e) { setMsg({ text: e.message }); } finally { setTienDo(null); }
  };

  return (
    <div className="page">
      <BackLink to={laHauKyPhuTrach ? '/quan-tri/album' : '/quan-tri/phan-cong-hau-ky'}>{laHauKyPhuTrach ? 'Album được giao' : 'Phân công hậu kỳ'}</BackLink>
      <div className="page-head">
        <div>
          <h1>{album.TenAlbum} <AlbumBadge tt={album.TrangThai} /></h1>
          <p className="muted">
            Đơn {laHauKyPhuTrach ? album.MaDonHang : <Link to={`/quan-tri/don-hang/${album.IDDonHang}`}>{album.MaDonHang}</Link>} · {album.TenKhach} · {album.SoTrangCamKet} trang ·
            đã sửa {album.SoLanSuaDaDung}/{album.SoLanSuaToiDa} lần · hậu kỳ: {album.TenHauKy || 'chưa phân công'}
            {album.Deadline && <> · hạn bản nháp đầu {fmtNgay(album.Deadline)}</>}
          </p>
        </div>
      </div>
      <Msg msg={msg} />

      {canSua && (
        <div className="card">
          <h3>Check-list phản hồi bản v{moiNhat.SoPhienBan} {ghimMo > 0 ? <span className="badge warn">{ghimMo} chưa xử lý</span> : <span className="badge ok">Đã xử lý hết</span>}</h3>
          <p className="hint">Mỗi ghim phải được đánh dấu "Đã xử lý" hoặc "Không thể xử lý" kèm lý do thì mới tải được bản nháp mới. Lý do không xử lý được sẽ hiện cho khách.</p>
          <DanhSachGhim trang={moiNhat.trang} ghimChon={ghimChon}
            onChon={(g) => { setChonPB(moiNhat.IDPhienBan); setGhimChon(g.IDGhim); setTrangMo(g.SoTrang); }}
            renderThem={(g) => laHauKyPhuTrach && <GhimCheck g={g} onDoi={doiGhim} />} />
        </div>
      )}

      {laHauKyPhuTrach && (
        <div className="card">
          <h3>Tải lên bản nháp v{soMoi}</h3>
          {!choTai ? (
            <p className="muted">{album.TrangThai === 'ChoDuyet' ? `Bản v${moiNhat.SoPhienBan} đang chờ khách duyệt.` : album.TrangThai === 'DaDuyet' || album.TrangThai === 'DaXuatFile' ? 'Album đã được khách duyệt.' : 'Đơn chưa ở bước hậu kỳ.'}</p>
          ) : (
            <>
              <p className="hint">Mỗi trang là một file JPEG, sắp theo tên file (VD: trang-01.jpg, trang-02.jpg…). Cần đúng {album.SoTrangCamKet} trang. Khách chỉ xem bản có watermark.</p>
              <div className="row-actions">
                <label className="btn-ghost">Chọn file trang…
                  <input hidden type="file" multiple accept="image/jpeg" onChange={(e) => setFiles([...e.target.files].sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true })))} />
                </label>
                <span className={files.length && files.length !== album.SoTrangCamKet ? 'han-tre' : 'muted'}>{files.length ? `${files.length}/${album.SoTrangCamKet} trang` : 'Chưa chọn file'}</span>
                <button className="btn" disabled={!files.length || !!tienDo || ghimMo > 0} onClick={taiLen}>Tải lên và gửi khách duyệt</button>
                {data.demo && <button className="btn-ghost" disabled={!!tienDo || ghimMo > 0} onClick={trangMau} title="Chỉ có ở chế độ demo">✨ Dàn trang mẫu tự động (demo)</button>}
              </div>
              {ghimMo > 0 && <p className="han-tre">Còn {ghimMo} ghim chưa xử lý ở check-list phía trên.</p>}
              {tienDo && <p className="muted">{tienDo}</p>}
              {files.length > 0 && <div className="file-chips">{files.map((f, i) => <span key={f.name}>{i + 1}. {f.name}</span>)}</div>}
            </>
          )}
        </div>
      )}

      {pb && (
        <div className="card">
          <div className="ghim-head">
            <h3>Bản nháp v{pb.SoPhienBan} <small className="muted">· {pb.NguoiUpload} · {fmtNgayGio(pb.NgayUpload)}</small></h3>
            {phienBan.length > 1 && (
              <select value={pb.IDPhienBan} onChange={(e) => { setChonPB(Number(e.target.value)); setTrangMo(1); setGhimChon(null); }}>
                {phienBan.map((p) => <option key={p.IDPhienBan} value={p.IDPhienBan}>v{p.SoPhienBan} – {TEN_TT_ALBUM[p.TrangThai] || p.TrangThai}</option>)}
              </select>
            )}
          </div>
          <Flipbook trang={pb.trang} ghimChon={ghimChon} onChonGhim={setGhimChon} trangMo={trangMo} setTrangMo={setTrangMo} />
        </div>
      )}

      <div className="card">
        <h3>Ảnh khách đã chọn ({anhDaChon.length})</h3>
        {laHauKyPhuTrach && <p className="hint">Tải ảnh gốc về để chỉnh sửa. Đường dẫn có hiệu lực 60 phút.</p>}
        <div className="chosen-grid">
          {anhDaChon.map((a) => (
            <figure key={a.IDAnh}>
              <img src={a.thumb} alt={a.TenFile} loading="lazy" />
              <figcaption><b>{a.TenFile}</b>{a.GhiChu && <span className="ghi-chu">“{a.GhiChu}”</span>}
                {a.goc && <a href={a.goc} download={a.TenFile}>Tải ảnh gốc</a>}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </div>
  );
}
