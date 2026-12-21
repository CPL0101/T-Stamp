// Giao diện IV.3.4 – Tài khoản và phân quyền (XL23, chỉ Quản lý studio)
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { TEN_VAI_TRO, useAuth } from '../auth.jsx';

const BO_PHAN = ['QuanLy', 'Sale', 'NhiepAnh', 'HauKy'];

export default function AccountsPage() {
  const { user } = useAuth();
  const [ds, setDs] = useState([]);
  const [msg, setMsg] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ hoTen: '', email: '', soDienThoai: '', boPhan: 'Sale' });
  const [q, setQ] = useState('');

  const load = () => api('/nhan-vien').then(setDs).catch((e) => setMsg({ type: 'error', text: e.message }));
  useEffect(() => { load(); }, []);

  const run = async (fn) => {
    setMsg(null);
    try { const r = await fn(); setMsg({ type: 'success', text: r.message, link: r.linkKichHoatDemo }); load(); return true; }
    catch (e) { setMsg({ type: 'error', text: e.message }); return false; }
  };

  const tao = async (e) => {
    e.preventDefault();
    if (await run(() => api('/nhan-vien', { method: 'POST', body: form }))) {
      setForm({ hoTen: '', email: '', soDienThoai: '', boPhan: 'Sale' });
      setShowForm(false);
    }
  };

  const doiVaiTro = (nv, vaiTro) => {
    if (!window.confirm(`Đổi vai trò của ${nv.HoTen} thành ${TEN_VAI_TRO[vaiTro]}?`)) return;
    run(() => api(`/nhan-vien/${nv.IDNhanVien}/vai-tro`, { method: 'PATCH', body: { vaiTro } }));
  };
  const voHieuHoa = (nv) => {
    if (!window.confirm(`Vô hiệu hóa tài khoản ${nv.HoTen}? Dữ liệu và lịch sử công việc vẫn được giữ.`)) return;
    run(() => api(`/nhan-vien/${nv.IDNhanVien}/vo-hieu-hoa`, { method: 'PATCH' }));
  };
  const kichHoatLai = (nv) => run(() => api(`/nhan-vien/${nv.IDNhanVien}/kich-hoat-lai`, { method: 'PATCH' }));

  const loc = ds.filter((n) => `${n.HoTen} ${n.Email} ${n.SoDienThoai}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Tài khoản & phân quyền</h1>
          <p className="muted">Cấp tài khoản, đổi vai trò, vô hiệu hóa nhân viên. Không xóa tài khoản để giữ lịch sử công việc.</p>
        </div>
        <button className="btn" onClick={() => setShowForm(!showForm)}>{showForm ? 'Đóng' : '+ Cấp tài khoản'}</button>
      </div>

      {msg && (
        <div className={`alert ${msg.type}`}>
          {msg.text}
          {msg.link && <div className="hint">Chế độ demo – đường dẫn kích hoạt: <a href={msg.link} target="_blank" rel="noreferrer">mở trang kích hoạt</a> (hoặc xem email tại <a href="http://localhost:8025" target="_blank" rel="noreferrer">localhost:8025</a>)</div>}
        </div>
      )}

      {showForm && (
        <form className="card form form-inline" onSubmit={tao}>
          <h3>Cấp tài khoản nhân viên mới</h3>
          <div className="grid-4">
            <label>Họ tên<input required value={form.hoTen} onChange={(e) => setForm({ ...form, hoTen: e.target.value })} /></label>
            <label>Email<input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
            <label>Số điện thoại<input required pattern="0[0-9]{9}" value={form.soDienThoai} onChange={(e) => setForm({ ...form, soDienThoai: e.target.value })} /></label>
            <label>Bộ phận
              <select value={form.boPhan} onChange={(e) => setForm({ ...form, boPhan: e.target.value })}>
                {BO_PHAN.map((b) => <option key={b} value={b}>{TEN_VAI_TRO[b]}</option>)}
              </select>
            </label>
          </div>
          <p className="hint">Nhân viên nhận email kích hoạt (hiệu lực 24 giờ) và tự đặt mật khẩu.</p>
          <button className="btn">Cấp tài khoản và gửi email</button>
        </form>
      )}

      <div className="card">
        <div className="toolbar">
          <input className="search" placeholder="Tìm theo tên, email, số điện thoại…" value={q} onChange={(e) => setQ(e.target.value)} />
          <span className="muted">{loc.length} nhân viên</span>
        </div>
        <div className="table-wrap">
          <table className="table-nowrap">
            <thead>
              <tr><th>Nhân viên</th><th>Liên hệ</th><th>Vai trò</th><th>Đang làm</th><th>Trạng thái</th><th /></tr>
            </thead>
            <tbody>
              {loc.map((nv) => {
                const laToi = nv.IDNhanVien === user.idNhanVien;
                const hoatDong = nv.TrangThai === 'HoatDong';
                return (
                  <tr key={nv.IDNhanVien} className={hoatDong ? '' : 'row-disabled'}>
                    <td><b>{nv.HoTen}</b>{laToi && <span className="tag">Bạn</span>}</td>
                    <td>{nv.Email}<br /><span className="muted">{nv.SoDienThoai}</span></td>
                    <td>
                      <select value={nv.BoPhan} disabled={laToi || !hoatDong} onChange={(e) => doiVaiTro(nv, e.target.value)}>
                        {BO_PHAN.map((b) => <option key={b} value={b}>{TEN_VAI_TRO[b]}</option>)}
                      </select>
                    </td>
                    <td className="muted">{nv.BuoiChupDangLam} buổi chụp<br />{nv.AlbumDangLam} album</td>
                    <td><span className={`status ${hoatDong ? 'ok' : 'off'}`}>{hoatDong ? 'Hoạt động' : 'Vô hiệu hóa'}</span></td>
                    <td className="right">
                      {!laToi && (hoatDong
                        ? <button className="btn-ghost small danger" onClick={() => voHieuHoa(nv)}>Vô hiệu hóa</button>
                        : <button className="btn-ghost small" onClick={() => kichHoatLai(nv)}>Kích hoạt lại</button>)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="hint">Đổi vai trò có hiệu lực từ lần đăng nhập kế tiếp của nhân viên. Nhân viên còn buổi chụp hoặc album đang làm phải được giao lại công việc trước khi vô hiệu hóa.</p>
      </div>
    </div>
  );
}
