// Trang chủ website: giới thiệu và bảng giá gói chụp (tra cứu công khai – Bảng 2.15 mục 3)
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatTien } from '../api.js';

const LOAI = { '': 'Tất cả', Cuoi: 'Ảnh cưới', KyYeuCaNhan: 'Kỷ yếu cá nhân', KyYeuTapThe: 'Kỷ yếu tập thể', Khac: 'Khác' };

export default function HomePage() {
  const [goi, setGoi] = useState([]);
  const [phuTro, setPhuTro] = useState([]);
  const [loai, setLoai] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    api(`/goi${loai ? `?loai=${loai}` : ''}`).then(setGoi).catch((e) => setErr(e.message));
  }, [loai]);
  useEffect(() => { api('/goi/phu-tro').then(setPhuTro).catch(() => {}); }, []);

  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <span className="eyebrow">Wedding · Yearbook · Family</span>
          <h1>Mỗi khung hình là<br /><em>một câu chuyện</em></h1>
          <p>Chọn gói chụp, đặt lịch trực tuyến, xem ảnh preview, ghim góp ý trực tiếp lên từng trang album và theo dõi tiến độ đến ngày nhận album.</p>
          <div className="hero-actions">
            <a href="#bang-gia" className="btn">Xem bảng giá</a>
            <Link to="/dat-lich" className="btn-ghost">Đặt lịch ngay</Link>
          </div>
        </div>
        <div className="hero-art" aria-hidden>
          <div className="frame f1" /><div className="frame f2" /><div className="frame f3" />
        </div>
      </section>

      <section className="steps">
        {['Chọn gói & đặt lịch', 'Đặt cọc giữ chỗ', 'Chụp ảnh', 'Chọn ảnh online', 'Duyệt album lật trang', 'Nhận album'].map((s, i) => (
          <div key={s} className="step"><span>{i + 1}</span>{s}</div>
        ))}
      </section>

      <section id="bang-gia" className="section">
        <div className="section-head">
          <h2>Bảng giá gói chụp</h2>
          <div className="tabs">
            {Object.entries(LOAI).map(([k, v]) => (
              <button key={k} className={loai === k ? 'active' : ''} onClick={() => setLoai(k)}>{v}</button>
            ))}
          </div>
        </div>
        {err && <div className="alert error">{err}</div>}
        <div className="cards">
          {goi.map((g) => (
            <article key={g.IDGoi} className="price-card">
              <div className="price-type">{LOAI[g.LoaiGoi]}</div>
              <h3>{g.TenGoi}</h3>
              <div className="price">{formatTien(g.GiaTien)}</div>
              <p className="muted">{g.MoTa}</p>
              <ul>
                <li>{g.SoBuoiChup} buổi chụp · {g.ThoiLuongPhut / 60} giờ/buổi</li>
                <li>{g.SoAnhChinhSua} ảnh chỉnh sửa</li>
                <li>Album {g.SoTrangAlbum} trang · {g.SoLanSuaToiDa} lần sửa miễn phí</li>
                <li>Hậu kỳ {g.SoNgayHauKy} ngày · cọc {g.PhanTramCoc}%</li>
              </ul>
              <Link className="btn block" to={`/dat-lich?goi=${g.IDGoi}`}>Chọn gói này</Link>
            </article>
          ))}
          {!goi.length && !err && <p className="muted">Chưa có gói chụp.</p>}
        </div>
      </section>

      {!!phuTro.length && (
        <section className="section">
          <h2>Dịch vụ phụ trợ</h2>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Dịch vụ</th><th>Đơn giá</th><th>Đơn vị</th></tr></thead>
              <tbody>
                {phuTro.map((d) => (
                  <tr key={d.IDDichVuPT}><td>{d.TenDichVu}</td><td>{formatTien(d.DonGia)}</td><td>{d.DonViTinh}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
