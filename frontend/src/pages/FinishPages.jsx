// Giao diện đợt 5:
// IV.1.9 Tải ảnh thành phẩm & đánh giá (Khách, XL26/XL20) · IV.1.6 Hủy đơn (Khách, XL10)
// IV.5.3 Xuất file in (Hậu kỳ, XL19) · Chăm sóc khách hàng, hoàn tiền (Sale, XL21/XL10)
// IV.3 Phê duyệt hủy đơn, Báo cáo (XL22), Bảng điều khiển (Quản lý)
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, formatTien, tokenStore } from '../api.js';
import { BackLink, Msg, StatusBadge, TEN_TRANG_THAI, fmtGio, fmtNgay, fmtNgayGio } from '../components/common.jsx';
import { AlbumBadge } from './AlbumPages.jsx';

const useRun = (setMsg, load) => async (fn) => {
  setMsg(null);
  try { const r = await fn(); if (r?.message) setMsg({ type: 'success', text: r.message }); await load?.(); return true; } catch (e) { setMsg({ text: e.message }); return false; }
};

function Sao({ value, onChange }) {
  return (
    <span className="stars">
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" className={i <= value ? 'on' : ''} disabled={!onChange} onClick={() => onChange?.(i)} aria-label={`${i} sao`}>★</button>
      ))}
    </span>
  );
}

function HopHuy({ don, laQuanLy, onXong }) {
  const [mo, setMo] = useState(false);
  const [muc, setMuc] = useState(null);
  const [lyDo, setLyDo] = useState('');
  const [msg, setMsg] = useState(null);
  useEffect(() => { if (mo) api(`/hoan-tat/don/${don.IDDonHang}/muc-hoan`).then(setMuc).catch((e) => setMsg({ text: e.message })); }, [mo, don.IDDonHang]);
  if (!mo) return <button className="btn-ghost small danger" onClick={() => setMo(true)}>{laQuanLy ? 'Hủy đơn…' : 'Yêu cầu hủy đơn…'}</button>;
  const gui = async (e) => {
    e.preventDefault(); setMsg(null);
    try {
      const r = await api(`/hoan-tat/don/${don.IDDonHang}/${laQuanLy ? 'huy' : 'yeu-cau-huy'}`, { method: 'POST', body: { lyDo } });
      setMo(false); onXong(r.message);
    } catch (e2) { setMsg({ text: e2.message }); }
  };
  return (
    <form className="card huy-box form-stack" onSubmit={gui}>
      <h3>{laQuanLy ? 'Hủy đơn' : 'Yêu cầu hủy đơn'}</h3>
      {muc && (muc.truocChup ? (
        <p>Chính sách: hủy trước ngày chụp ≥ 7 ngày hoàn 100%, 3–6 ngày hoàn 50%, dưới 3 ngày không hoàn.<br />
          Còn <b>{muc.soNgay} ngày</b> đến buổi chụp đầu → mức hoàn <b>{muc.phanTram}%</b> của {formatTien(muc.daThu)} đã thu = <b className="gold">{formatTien(muc.soTien)}</b>.
          {!laQuanLy && muc.daThu > 0 && ' Yêu cầu sẽ được Quản lý studio xác nhận.'}</p>
      ) : <p className="han-tre">Đơn đã qua ngày chụp. {laQuanLy ? 'Chỉ đóng bỏ ngang được khi khách không phản hồi quá 30 ngày sau lần nhắc cuối; không hoàn tiền.' : 'Vui lòng liên hệ studio.'}</p>)}
      <label>Lý do<input required value={lyDo} onChange={(e) => setLyDo(e.target.value)} placeholder="VD: đổi kế hoạch cưới…" /></label>
      <Msg msg={msg} />
      <div className="row-actions">
        <button className="btn small danger-bg" disabled={!muc || (!laQuanLy && !muc.truocChup)}>{laQuanLy ? 'Xác nhận hủy' : 'Gửi yêu cầu'}</button>
        <button type="button" className="btn-ghost small" onClick={() => setMo(false)}>Đóng</button>
      </div>
    </form>
  );
}

function HopDanhGia({ don, onXong }) {
  const [soSao, setSoSao] = useState(5);
  const [noiDung, setNoiDung] = useState('');
  const [msg, setMsg] = useState(null);
  const gui = async (e) => {
    e.preventDefault(); setMsg(null);
    try { onXong((await api(`/hoan-tat/don/${don.IDDonHang}/danh-gia`, { method: 'POST', body: { soSao, noiDung } })).message); } catch (e2) { setMsg({ text: e2.message }); }
  };
  return (
    <form className="card form-stack" onSubmit={gui}>
      <h3>Đánh giá dịch vụ</h3>
      <Sao value={soSao} onChange={setSoSao} />
      <label>Góp ý (không bắt buộc)<textarea rows={3} value={noiDung} onChange={(e) => setNoiDung(e.target.value)} /></label>
      <Msg msg={msg} />
      <button className="btn small">Gửi đánh giá</button>
    </form>
  );
}

// In album hay chỉ nhận file: đổi được đến khi có album xuất file
function HinhThucNhan({ don, duocDoi, onXong, setMsg }) {
  const doi = async (hinhThuc) => {
    if (hinhThuc === don.HinhThucNhan) return;
    try { onXong((await api(`/hoan-tat/don/${don.IDDonHang}/hinh-thuc-nhan`, { method: 'PUT', body: { hinhThuc } })).message); } catch (e) { setMsg({ text: e.message }); }
  };
  const chon = [['InAlbum', 'In album', 'Studio in album, bàn giao album và file ảnh.'], ['FileSo', 'Chỉ nhận file, không in', 'Tải ảnh và trang album dạng file; đơn hoàn thành ngay khi hậu kỳ xuất file.']];
  if (!duocDoi) return <div className="card"><h3>Hình thức nhận</h3><p>{chon.find(([k]) => k === don.HinhThucNhan)?.[1]}</p></div>;
  return (
    <div className="card">
      <h3>Hình thức nhận</h3>
      <div className="nhan-row">
        {chon.map(([k, ten, moTa]) => (
          <label key={k} className={`nhan-opt ${don.HinhThucNhan === k ? 'on' : ''}`}>
            <input type="radio" name="hinhThucNhan" checked={don.HinhThucNhan === k} onChange={() => doi(k)} />
            <span><b>{ten}</b><small className="muted">{moTa}</small></span>
          </label>
        ))}
      </div>
      <p className="hint">Đổi được đến khi hậu kỳ xuất file. Giá gói không thay đổi theo hình thức nhận.</p>
    </div>
  );
}

// Khối "Hoàn tất" gắn vào trang chi tiết đơn (khách và nhân viên)
export function HoanTatPanel({ don, staff, user, load, setMsg, thanhToanOnline, busy }) {
  const laChuDon = user.vaiTro === 'KhachHang' && user.idKhachHang === don.IDKhachHang;
  const laQuanLy = user.vaiTro === 'QuanLy';
  const xong = (m) => { setMsg({ type: 'success', text: m }); load(); };
  const tc = don.taiChinh;
  const coAlbumXuat = don.album.some((a) => a.ThoiGianXuatFile);
  const [fileIn, setFileIn] = useState(null);
  const fileSo = don.HinhThucNhan === 'FileSo';
  const daTra = don.TrangThai === 'ChoTatToan' && tc.conLai <= 0;
  const hauKy = [...new Set(don.album.filter((a) => a.TrangThai === 'DaDuyet').map((a) => a.TenHauKy).filter(Boolean))].join(', ');
  const moNhan = !['DangIn', 'HoanThanh', 'DaHuy'].includes(don.TrangThai) && !coAlbumXuat;
  return (
    <>
      {don.YeuCauHuy && <div className="alert">Khách đã gửi yêu cầu hủy lúc {fmtNgayGio(don.NgayYeuCauHuy)}: “{don.YeuCauHuy}”. {staff ? 'Quản lý xác nhận ở trang Phê duyệt.' : 'Studio đang xem xét.'}</div>}
      {!staff && don.TrangThai === 'ChoTatToan' && tc.conLai > 0 && (
        <div className="hold-banner">Album đã được duyệt. Vui lòng tất toán <b>{formatTien(tc.conLai)}</b> để studio {fileSo ? 'xuất ảnh và album file số' : 'xuất file in và bàn giao ảnh'}.
          {laChuDon && <button className="btn" disabled={busy} onClick={thanhToanOnline}>Thanh toán trực tuyến</button>}</div>
      )}
      {!staff && daTra && <div className="hold-banner ok">Bạn đã thanh toán đủ. Studio đang {fileSo ? 'xuất ảnh và album file số' : 'xuất file in'}; ảnh thành phẩm sẽ mở để tải ngay sau bước này.</div>}
      {staff && daTra && (
        <div className="hold-banner">Khách đã tất toán. Bước tiếp theo: hậu kỳ <b>{hauKy || 'của album'}</b> {fileSo ? 'xuất ảnh và album file số (khách không in)' : 'xuất file in và ảnh trả khách'}.
          <button className="btn" onClick={async () => { try { xong((await api(`/hoan-tat/don/${don.IDDonHang}/nhac-xuat-file`, { method: 'POST' })).message); } catch (e) { setMsg({ text: e.message }); } }}>Nhắc hậu kỳ xuất file</button>
        </div>
      )}
      {!staff && ['DangIn', 'HoanThanh'].includes(don.TrangThai) && tc.conLai <= 0 && (
        <div className="hold-banner ok">
          {don.TrangThai === 'DangIn' ? 'Album đang được in. ' : `Đơn đã hoàn thành. Ảnh được lưu đến ${fmtNgay(don.HanLuuTru)}. `}
          Ảnh thành phẩm (không watermark) đã sẵn sàng để tải.
          <Link className="btn" to={`/don-cua-toi/${don.IDDonHang}/thanh-pham`}>Tải ảnh thành phẩm</Link>
        </div>
      )}
      {staff && don.TrangThai === 'DangIn' && (
        <div className="hold-banner">Album đang in. Khi khách nhận album và ảnh, xác nhận bàn giao để hoàn thành đơn.
          <button className="btn" onClick={async () => { try { xong((await api(`/hoan-tat/don/${don.IDDonHang}/ban-giao`, { method: 'POST' })).message); } catch (e) { setMsg({ text: e.message }); } }}>Xác nhận bàn giao</button>
        </div>
      )}
      {staff && coAlbumXuat && (
        <div className="card">
          <h3>{fileSo ? 'File album' : 'File in'}</h3>
          {don.album.filter((a) => a.ThoiGianXuatFile).map((a) => (
            <div key={a.IDAlbum} className="phien-row">
              <div><b>{a.TenAlbum}</b> · xuất lúc {fmtNgayGio(a.ThoiGianXuatFile)}</div>
              <button className="btn-ghost small" onClick={() => api(`/hoan-tat/album/${a.IDAlbum}/file-in`).then((r) => setFileIn(r.ds)).catch((e) => setMsg({ text: e.message }))}>{fileSo ? 'Link tải trang album' : 'Link tải cho xưởng in'}</button>
            </div>
          ))}
          {fileIn && <div className="file-chips">{fileIn.map((f) => <a key={f.ten} href={f.url}>{f.ten}</a>)}</div>}
        </div>
      )}
      {don.album.length > 0 && don.TrangThai !== 'DaHuy' && (laChuDon || staff) && <HinhThucNhan don={don} duocDoi={moNhan} onXong={xong} setMsg={setMsg} />}
      {don.danhGia && (
        <div className="card"><h3>Đánh giá của khách</h3><Sao value={don.danhGia.SoSao} />{don.danhGia.NoiDung && <p>“{don.danhGia.NoiDung}”</p>}<small className="muted">{fmtNgayGio(don.danhGia.NgayTao)}</small></div>
      )}
      {laChuDon && don.TrangThai === 'HoanThanh' && !don.danhGia && <HopDanhGia don={don} onXong={xong} />}
      {((laChuDon && ['ChoCoc', 'DaCoc', 'DaXepLich'].includes(don.TrangThai) && !don.YeuCauHuy) || (laQuanLy && staff && !daTra && !['DangIn', 'HoanThanh', 'DaHuy'].includes(don.TrangThai))) && (
        <div className="huy-row"><HopHuy don={don} laQuanLy={laQuanLy && staff} onXong={xong} /></div>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Khách: tải ảnh thành phẩm (XL26)
export function FinishedPhotosPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState(null);
  useEffect(() => { api(`/hoan-tat/don/${id}/anh-thanh-pham`).then(setData).catch((e) => setMsg({ text: e.message })); }, [id]);
  const taiTatCa = async () => {
    for (const a of [...data.anh, ...(data.trangAlbum || []).map((t) => ({ url: t.url, TenFile: t.tenFile }))]) {
      const l = document.createElement('a'); l.href = a.url; l.download = a.TenFile; document.body.appendChild(l); l.click(); l.remove();
      await new Promise((r) => setTimeout(r, 350));
    }
  };
  return (
    <div className="container">
      <BackLink to={`/don-cua-toi/${id}`}>Chi tiết đơn</BackLink>
      <div className="page-head"><div><h1>Ảnh thành phẩm</h1>
        {data && <p className="muted">{data.anh.length} ảnh đã chỉnh sửa · hình thu nhỏ có watermark, file tải về không có watermark · đường dẫn tải có hiệu lực {data.hanLinkGio} giờ{data.hanLuuTru && ` · lưu trữ đến ${fmtNgay(data.hanLuuTru)}`}</p>}</div>
        {data?.anh.length > 0 && <button className="btn" onClick={taiTatCa}>⇩ Tải tất cả</button>}
      </div>
      <Msg msg={msg} />
      {data && (
        <div className="chosen-grid big">
          {data.anh.map((a) => (
            <figure key={a.IDAnh}><img src={a.thumb} alt={a.TenFile} loading="lazy" />
              <figcaption><b>{a.TenFile}</b><a href={a.url} download={a.TenFile}>Tải ảnh gốc chất lượng cao</a></figcaption></figure>
          ))}
        </div>
      )}
      {data?.trangAlbum?.length > 0 && (
        <div className="card"><h3>Trang album (file số)</h3>
          <div className="file-chips">{data.trangAlbum.map((t) => <a key={t.tenFile} href={t.url} download={t.tenFile}>{t.ten}</a>)}</div></div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Hậu kỳ: xuất file in (XL19)
export function ExportPage() {
  const [ds, setDs] = useState(null);
  const [msg, setMsg] = useState(null);
  const [dang, setDang] = useState(null);
  const [links, setLinks] = useState({});
  const load = useCallback(() => api('/hoan-tat/xuat-file').then(setDs).catch((e) => setMsg({ text: e.message })), []);
  useEffect(() => { load(); }, [load]);
  const xuat = async (a) => {
    setMsg(null); setDang(a.IDAlbum);
    try { setMsg({ type: 'success', text: (await api(`/hoan-tat/album/${a.IDAlbum}/xuat-file`, { method: 'POST' })).message }); await load(); } catch (e) { setMsg({ text: e.message }); } finally { setDang(null); }
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1>Xuất file</h1><p className="muted">Nút xuất chỉ mở khi album đã được duyệt và khách đã tất toán. File in 300 dpi, hệ màu CMYK, lề xén 3 mm; đồng thời tạo ảnh thành phẩm để khách tải. Đơn “Không in” chỉ xuất file số và hoàn thành ngay.</p></div></div>
      <Msg msg={msg} />
      <div className="card">
        {!ds ? <p className="muted">Đang tải…</p> : !ds.length ? <p className="muted">Chưa có album nào đã duyệt.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Đơn / album</th><th>Khách</th><th>Bản duyệt</th><th>Tiền còn lại</th><th>Trạng thái</th><th /></tr></thead>
            <tbody>
              {ds.map((a) => (
                <tr key={a.IDAlbum}>
                  <td><Link to={`/quan-tri/album/${a.IDAlbum}`}><b>{a.MaDonHang}</b></Link><br /><small>{a.TenAlbum} · {a.SoTrangCamKet} trang{a.HinhThucNhan === 'FileSo' && <b> · Không in</b>}</small></td>
                  <td>{a.TenKhach}</td>
                  <td>v{a.BanDuyet}<br /><small className="muted">{fmtNgay(a.NgayHoanThanh)}</small></td>
                  <td className={a.TienConLai > 0 ? 'han-tre' : ''}>{a.TienConLai > 0 ? formatTien(a.TienConLai) : 'Đã tất toán'}</td>
                  <td><AlbumBadge tt={a.TrangThai} /><br /><StatusBadge trangThai={a.TrangThaiDon} conLai={a.TienConLai} /></td>
                  <td>
                    {a.TrangThai === 'DaDuyet' ? (
                      <button className="btn small" disabled={!a.coTheXuat || dang} title={a.coTheXuat ? '' : 'Khách chưa tất toán'} onClick={() => xuat(a)}>{dang === a.IDAlbum ? 'Đang dựng file…' : a.HinhThucNhan === 'FileSo' ? '⇩ Xuất file số' : '⎙ Xuất file in'}</button>
                    ) : (
                      <button className="btn-ghost small" onClick={() => api(`/hoan-tat/album/${a.IDAlbum}/file-in`).then((r) => setLinks({ ...links, [a.IDAlbum]: r.ds }))}>{a.HinhThucNhan === 'FileSo' ? 'Link file album' : 'Link file in'}</button>
                    )}
                    {links[a.IDAlbum] && <div className="file-chips">{links[a.IDAlbum].map((f) => <a key={f.ten} href={f.url}>{f.ten}</a>)}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Sale: chăm sóc khách hàng (XL21) + hoàn tiền (XL10 bước 5)
export function CarePage() {
  const [data, setData] = useState(null);
  const [hoan, setHoan] = useState([]);
  const [tab, setTab] = useState('viec');
  const [msg, setMsg] = useState(null);
  const load = useCallback(async () => {
    api('/hoan-tat/cham-soc').then(setData).catch((e) => setMsg({ text: e.message }));
    api('/hoan-tat/hoan-tien').then(setHoan).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);
  const run = useRun(setMsg, load);
  const choHoan = hoan.filter((h) => h.TrangThai === 'ChoXuLy').length;
  return (
    <div className="page">
      <div className="page-head"><div><h1>Chăm sóc khách hàng</h1><p className="muted">Hệ thống tự nhắc 3 lần (ngày 3, 6, 9). Sau đó Sale gọi điện hoặc gửi nhắc thủ công tại đây.</p></div></div>
      <div className="tabs">
        <button className={tab === 'viec' ? 'on' : ''} onClick={() => setTab('viec')}>Cần nhắc {data?.viec.length > 0 && <span className="count muted-count">{data.viec.length}</span>}</button>
        <button className={tab === 'dg' ? 'on' : ''} onClick={() => setTab('dg')}>Đánh giá thấp {data?.danhGiaThap.length > 0 && <span className="count">{data.danhGiaThap.length}</span>}</button>
        <button className={tab === 'hoan' ? 'on' : ''} onClick={() => setTab('hoan')}>Hoàn tiền {choHoan > 0 && <span className="count">{choHoan}</span>}</button>
      </div>
      <Msg msg={msg} />
      {data && tab === 'viec' && (
        <div className="card"><div className="table-wrap"><table>
          <thead><tr><th>Đơn</th><th>Khách</th><th>Việc</th><th>Từ lúc</th><th>Đã nhắc</th><th /></tr></thead>
          <tbody>
            {data.viec.map((v) => (
              <tr key={`${v.IDDonHang}${v.loai}`}>
                <td><Link to={`/quan-tri/don-hang/${v.IDDonHang}`}><b>{v.MaDonHang}</b></Link><br /><StatusBadge trangThai={v.TrangThai} /></td>
                <td>{v.HoTen}<br /><a href={`tel:${v.SoDienThoai}`}>{v.SoDienThoai}</a></td>
                <td>{v.viec}</td>
                <td>{fmtNgayGio(v.TuLuc)}</td>
                <td>{v.soLanNhac} lần{v.lanNhacCuoi && <><br /><small className="muted">gần nhất {fmtNgayGio(v.lanNhacCuoi)}</small></>}</td>
                <td><button className="btn-ghost small" onClick={() => run(() => api(`/hoan-tat/don/${v.IDDonHang}/nhac`, { method: 'POST', body: { loai: v.loai } }))}>Gửi nhắc</button></td>
              </tr>
            ))}
            {!data.viec.length && <tr><td colSpan={6} className="muted">Không có việc cần nhắc.</td></tr>}
          </tbody>
        </table></div></div>
      )}
      {data && tab === 'dg' && (
        <div className="card">
          {!data.danhGiaThap.length ? <p className="muted">Không có đánh giá thấp.</p> : data.danhGiaThap.map((g) => (
            <div key={g.IDDanhGia} className="phien-row">
              <div><Sao value={g.SoSao} /> <b>{g.HoTen}</b> · <Link to={`/quan-tri/don-hang/${g.IDDonHang}`}>{g.MaDonHang}</Link> · {fmtNgayGio(g.NgayTao)}
                {g.NoiDung && <p>“{g.NoiDung}”</p>}</div>
              <a className="btn-ghost small" href={`tel:${g.SoDienThoai}`}>Gọi {g.SoDienThoai}</a>
            </div>
          ))}
        </div>
      )}
      {tab === 'hoan' && (
        <div className="card"><div className="table-wrap"><table>
          <thead><tr><th>Đơn</th><th>Khách</th><th className="right">Số tiền</th><th>Lý do hủy</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>
            {hoan.map((h) => (
              <tr key={h.IDThanhToan}>
                <td><Link to={`/quan-tri/don-hang/${h.IDDonHang}`}><b>{h.MaDonHang}</b></Link></td>
                <td>{h.TenKhach}<br /><small>{h.SoDienThoai}</small></td>
                <td className="right"><b>{formatTien(Number(h.SoTien))}</b></td>
                <td><small>{h.LyDoHuy}</small></td>
                <td>{h.TrangThai === 'ChoXuLy' ? <span className="pp-st pp-ChoDuyet">Chờ chuyển</span> : <span className="pp-st pp-DaDuyet">Đã hoàn {fmtNgay(h.ThoiGian)}</span>}</td>
                <td>{h.TrangThai === 'ChoXuLy' && <button className="btn small" onClick={() => window.confirm(`Xác nhận đã chuyển khoản ${formatTien(Number(h.SoTien))} cho ${h.TenKhach}?`) && run(() => api(`/hoan-tat/hoan-tien/${h.IDThanhToan}/xac-nhan`, { method: 'POST' }))}>Đã chuyển khoản</button>}</td>
              </tr>
            ))}
            {!hoan.length && <tr><td colSpan={6} className="muted">Chưa có lệnh hoàn tiền.</td></tr>}
          </tbody>
        </table></div></div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Quản lý: tab hủy đơn trong trang Phê duyệt (XL10)
export function CancelTab({ onDem }) {
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState(null);
  const [lyDo, setLyDo] = useState({});
  const load = useCallback(() => api('/hoan-tat/huy').then((d) => { setData(d); onDem?.(d.yeuCau.length); }).catch((e) => setMsg({ text: e.message })), [onDem]);
  useEffect(() => { load(); }, [load]);
  const run = useRun(setMsg, load);
  if (!data) return <Msg msg={msg} />;
  return (
    <>
      <Msg msg={msg} />
      <div className="card">
        <h3>Yêu cầu hủy của khách</h3>
        <p className="hint">Mức hoàn theo chính sách: ≥ 7 ngày trước buổi chụp đầu 100%, 3–6 ngày 50%, dưới 3 ngày 0%. Xác nhận hủy sẽ tạo lệnh hoàn tiền để Sale chuyển khoản.</p>
        {!data.yeuCau.length ? <p className="muted">Không có yêu cầu hủy.</p> : data.yeuCau.map((y) => (
          <div key={y.IDDonHang} className="phien-row">
            <div><Link to={`/quan-tri/don-hang/${y.IDDonHang}`}><b>{y.MaDonHang}</b></Link> · {y.TenKhach} · <StatusBadge trangThai={y.TrangThai} /><br />
              “{y.YeuCauHuy}” <small className="muted">({fmtNgayGio(y.NgayYeuCauHuy)})</small><br />
              Còn {y.muc.soNgay} ngày đến buổi chụp · hoàn <b>{y.muc.phanTram}%</b> = <b className="gold">{formatTien(y.muc.soTien)}</b> / {formatTien(y.muc.daThu)} đã thu</div>
            <div className="inline-form">
              <input placeholder="Lý do từ chối" value={lyDo[y.IDDonHang] || ''} onChange={(e) => setLyDo({ ...lyDo, [y.IDDonHang]: e.target.value })} />
              <button className="btn-ghost small" disabled={!lyDo[y.IDDonHang]} onClick={() => run(() => api(`/hoan-tat/don/${y.IDDonHang}/tu-choi-huy`, { method: 'POST', body: { lyDo: lyDo[y.IDDonHang] } }))}>Từ chối</button>
              <button className="btn small danger-bg" onClick={() => window.confirm(`Hủy đơn ${y.MaDonHang} và hoàn ${formatTien(y.muc.soTien)}?`) && run(() => api(`/hoan-tat/don/${y.IDDonHang}/huy`, { method: 'POST', body: { lyDo: `Khách yêu cầu: ${y.YeuCauHuy}` } }))}>Xác nhận hủy</button>
            </div>
          </div>
        ))}
      </div>
      <div className="card">
        <h3>Đơn có thể đóng bỏ ngang</h3>
        <p className="hint">Đơn đã chụp nhưng khách không phản hồi quá 30 ngày sau lần nhắc cuối. Studio giữ khoản đã thu, không hoàn tiền.</p>
        {!data.boNgang.length ? <p className="muted">Không có đơn nào.</p> : data.boNgang.map((b) => (
          <div key={b.IDDonHang} className="phien-row">
            <div><Link to={`/quan-tri/don-hang/${b.IDDonHang}`}><b>{b.MaDonHang}</b></Link> · {b.TenKhach} · <StatusBadge trangThai={b.TrangThai} /> · nhắc lần cuối {fmtNgayGio(b.NhacCuoi)}</div>
            <button className="btn-ghost small danger" onClick={() => window.confirm(`Đóng bỏ ngang đơn ${b.MaDonHang}? Không hoàn tiền.`) && run(() => api(`/hoan-tat/don/${b.IDDonHang}/huy`, { method: 'POST', body: { lyDo: 'Khách không phản hồi quá 30 ngày' } }))}>Đóng bỏ ngang</button>
          </div>
        ))}
      </div>
      <div className="card">
        <h3>Lệnh hoàn tiền gần đây</h3>
        {!data.hoanTien.length ? <p className="muted">Chưa có.</p> : data.hoanTien.map((h) => (
          <div key={h.IDThanhToan} className="phien-row"><div><b>{h.MaDonHang}</b> · {h.TenKhach} · {formatTien(Number(h.SoTien))}</div>
            <span className={`pp-st ${h.TrangThai === 'ChoXuLy' ? 'pp-ChoDuyet' : 'pp-DaDuyet'}`}>{h.TrangThai === 'ChoXuLy' ? 'Chờ Sale chuyển khoản' : 'Đã hoàn'}</span></div>
        ))}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- Quản lý: báo cáo (XL22)
const homNay = () => new Date().toLocaleDateString('sv-SE');
const dauThang = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toLocaleDateString('sv-SE'); };
const TEN_NGUON = { Website: 'Website', Facebook: 'Facebook', Zalo: 'Zalo', DienThoai: 'Điện thoại', TrucTiep: 'Trực tiếp', KhongRo: 'Không rõ' };

function Cot({ ds, nhan, giaTri, dinhDang = (x) => x }) {
  const max = Math.max(1, ...ds.map(giaTri));
  return (
    <div className="bar-chart">
      {ds.map((x, i) => (
        <div key={i} className="bar-col" title={`${nhan(x)}: ${dinhDang(giaTri(x))}`}>
          <div className={`bar ${giaTri(x) < 0 ? 'neg' : ''}`} style={{ height: `${(Math.abs(giaTri(x)) / max) * 100}%` }} />
          <small>{nhan(x)}</small>
        </div>
      ))}
    </div>
  );
}

export function ReportsPage() {
  const [ky, setKy] = useState({ tu: dauThang(), den: homNay() });
  const [r, setR] = useState(null);
  const [msg, setMsg] = useState(null);
  const load = useCallback(() => { setMsg(null); api(`/bao-cao?tu=${ky.tu}&den=${ky.den}`).then(setR).catch((e) => setMsg({ text: e.message })); }, [ky]);
  useEffect(() => { load(); }, [load]);
  const xuat = async () => {
    const res = await fetch(`/api/bao-cao/xuat?tu=${ky.tu}&den=${ky.den}`, { headers: { Authorization: `Bearer ${tokenStore.get()}` } });
    if (!res.ok) { setMsg({ text: 'Không xuất được báo cáo' }); return; }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a'); a.href = url; a.download = `bao-cao_${ky.tu}_${ky.den}.csv`; a.click(); URL.revokeObjectURL(url);
  };
  const nhanh = (tu, den) => setKy({ tu, den });
  const d = new Date();
  return (
    <div className="page">
      <div className="page-head"><div><h1>Báo cáo kinh doanh</h1><p className="muted">Dòng tiền, doanh thu ghi nhận, tỷ lệ chốt đơn, hiệu suất nhân viên và khách hàng (XL22).</p></div>
        <button className="btn" onClick={xuat} disabled={!r}>⇩ Xuất Excel</button></div>
      <div className="card filter-row">
        <label>Từ ngày<input type="date" value={ky.tu} onChange={(e) => setKy({ ...ky, tu: e.target.value })} /></label>
        <label>Đến ngày<input type="date" value={ky.den} onChange={(e) => setKy({ ...ky, den: e.target.value })} /></label>
        <div className="row-actions">
          <button className="btn-ghost small" onClick={() => nhanh(dauThang(), homNay())}>Tháng này</button>
          <button className="btn-ghost small" onClick={() => nhanh(new Date(d.getFullYear(), d.getMonth() - 2, 1).toLocaleDateString('sv-SE'), homNay())}>3 tháng</button>
          <button className="btn-ghost small" onClick={() => nhanh(`${d.getFullYear()}-01-01`, homNay())}>Năm nay</button>
        </div>
      </div>
      <Msg msg={msg} />
      {r && (
        <>
          <div className="stat-row">
            <div className="card stat"><b>{formatTien(r.dongTien.rong)}</b><span>Dòng tiền ròng (thu {formatTien(r.dongTien.thu)} − hoàn {formatTien(r.dongTien.hoan)})</span></div>
            <div className="card stat"><b>{formatTien(r.doanhThu.tong)}</b><span>Doanh thu ghi nhận ({r.doanhThu.donHoanThanh} đơn hoàn thành, {r.doanhThu.donHuy} đơn hủy)</span></div>
            <div className="card stat"><b>{r.chotDon.tyLe}%</b><span>Tỷ lệ chốt đơn ({r.chotDon.daCoc}/{r.chotDon.tao} đơn đã cọc)</span></div>
            <div className="card stat"><b>{r.khachHang.diemTB ?? '—'} ★</b><span>Điểm đánh giá TB ({r.khachHang.soDanhGia} đánh giá)</span></div>
          </div>
          <div className="card"><h3>Dòng tiền theo ngày</h3>
            {r.dongTien.theoNgay.length ? <Cot ds={r.dongTien.theoNgay} nhan={(x) => x.ngay.slice(5).split('-').reverse().join('/')} giaTri={(x) => x.soTien} dinhDang={formatTien} /> : <p className="muted">Không có giao dịch trong kỳ.</p>}
          </div>
          <div className="report-grid">
            <div className="card"><h3>Đơn theo gói (tạo trong kỳ)</h3>
              <table><thead><tr><th>Gói</th><th className="right">Đơn</th><th className="right">Giá trị</th></tr></thead>
                <tbody>{r.theoGoi.map((g) => <tr key={g.TenGoi}><td>{g.TenGoi}</td><td className="right">{g.ConHieuLuc}/{g.SoDon}</td><td className="right">{formatTien(g.GiaTri)}</td></tr>)}</tbody></table></div>
            <div className="card"><h3>Khách hàng</h3>
              <p>{r.khachHang.soKhach} khách có đơn · <b>{r.khachHang.khachMoi}</b> mới · <b>{r.khachHang.quayLai}</b> quay lại</p>
              {r.khachHang.nguon.map((n) => <div key={n.Nguon} className="sum-row"><span>{TEN_NGUON[n.Nguon] || n.Nguon}</span><span>{n.SoKhach}</span></div>)}</div>
            <div className="card"><h3>Hiệu suất hậu kỳ</h3><p className="hint">Bản nháp đầu nộp đúng hạn / album có hạn trong kỳ (không tính thời gian chờ khách duyệt).</p>
              <table><thead><tr><th>Nhân viên</th><th className="right">Đúng hạn</th><th className="right">Đã duyệt</th></tr></thead>
                <tbody>{r.hauKy.map((h) => <tr key={h.HoTen}><td>{h.HoTen}</td><td className="right">{h.DungHan}/{h.SoAlbum}{h.tyLe !== null && ` (${h.tyLe}%)`}</td><td className="right">{h.DaDuyet}</td></tr>)}</tbody></table></div>
            <div className="card"><h3>Hiệu suất nhiếp ảnh</h3>
              <table><thead><tr><th>Nhân viên</th><th className="right">Buổi hoàn thành</th><th className="right">Thợ chính</th></tr></thead>
                <tbody>{r.nhiepAnh.map((n) => <tr key={n.HoTen}><td>{n.HoTen}</td><td className="right">{n.SoBuoi}</td><td className="right">{n.ThoChinh}</td></tr>)}</tbody></table></div>
          </div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Quản lý: bảng điều khiển
export function DashboardPage() {
  const [d, setD] = useState(null);
  const [msg, setMsg] = useState(null);
  useEffect(() => { api('/bao-cao/tong-quan').then(setD).catch((e) => setMsg({ text: e.message })); }, []);
  if (!d) return <div className="page"><Msg msg={msg} /></div>;
  const viec = [
    ['Phụ phí chờ duyệt', d.cho.PhuPhi, '/quan-tri/phe-duyet'], ['Yêu cầu hủy đơn', d.cho.YeuCauHuy, '/quan-tri/phe-duyet'],
    ['Buổi chụp chờ xếp lịch', d.cho.BuoiChoXep, '/quan-tri/dieu-phoi'], ['Album chờ phân công', d.cho.AlbumChoGiao, '/quan-tri/phan-cong-hau-ky'],
    ['Đã tất toán, chờ xuất file', d.cho.ChoXuatFile, '/quan-tri/don-hang?trangThai=DaTatToan'], ['Đang in, chờ bàn giao', d.cho.ChoBanGiao, '/quan-tri/don-hang?trangThai=DangIn'],
    ['Hoàn tiền chờ chuyển', d.cho.HoanTien, '/quan-tri/cham-soc'], ['Đánh giá ≤ 2 sao', d.cho.DanhGiaThap, '/quan-tri/cham-soc'],
  ];
  const dangXuLy = ['DaCoc', 'DaXepLich', 'DaChup', 'DangHauKy', 'ChoDuyetLayout', 'ChoTatToan', 'DangIn'];
  return (
    <div className="page">
      <div className="page-head"><div><h1>Bảng điều khiển</h1><p className="muted">{new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}</p></div>
        <Link className="btn-ghost" to="/quan-tri/bao-cao">Xem báo cáo →</Link></div>
      <div className="stat-row">
        <div className="card stat"><b>{formatTien(d.dongTienThang)}</b><span>Dòng tiền tháng này</span></div>
        <div className="card stat"><b>{dangXuLy.reduce((n, t) => n + (d.theoTrangThai[t] || 0), 0)}</b><span>Đơn đang thực hiện</span></div>
        <div className="card stat"><b>{d.theoTrangThai.HoanThanh || 0}</b><span>Đơn hoàn thành</span></div>
        <div className="card stat"><b>{d.danhGia.tb ?? '—'} ★</b><span>{d.danhGia.n} đánh giá</span></div>
      </div>
      <div className="report-grid">
        <div className="card"><h3>Việc chờ xử lý</h3>
          {viec.map(([ten, n, to]) => <Link key={ten} to={to} className={`todo-row ${n ? 'co' : ''}`}><span>{ten}</span><b>{n}</b></Link>)}</div>
        <div className="card"><h3>Lịch chụp hôm nay ({d.homNay.length})</h3>
          {!d.homNay.length ? <p className="muted">Không có buổi chụp.</p> : d.homNay.map((b) => (
            <div key={b.IDBuoiChup} className="phien-row"><div><b>{fmtGio(b.BatDau)}–{fmtGio(b.KetThuc)}</b> · <Link to={`/quan-tri/don-hang/${b.IDDonHang}`}>{b.MaDonHang}</Link> · {b.HoTen}<br />
              <small className="muted">{b.DiaDiem || b.TenPhong || 'Chưa xếp phòng'} · {b.Ekip || 'chưa phân công'}</small></div></div>
          ))}</div>
        <div className="card"><h3>Đơn theo trạng thái</h3>
          {Object.keys(TEN_TRANG_THAI).map((t) => <div key={t} className="sum-row"><span><StatusBadge trangThai={t} /></span><b>{d.theoTrangThai[t] || 0}</b></div>)}</div>
      </div>
    </div>
  );
}
