// Giao diện IV.1.1 Đăng nhập, IV.1.2 Đăng ký, quên / đặt mật khẩu
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Logo } from '../components/Layouts.jsx';

function AuthShell({ title, subtitle, children }) {
  return (
    <div className="auth-page">
      <div className="auth-visual">
        <Logo light />
        <div className="auth-quote">
          <h2>Lưu giữ khoảnh khắc<br />đẹp nhất của bạn</h2>
          <p>Đặt lịch, chọn ảnh, duyệt album và theo dõi tiến độ – tất cả trực tuyến.</p>
        </div>
      </div>
      <div className="auth-form-wrap">
        <div className="auth-card">
          <h1>{title}</h1>
          {subtitle && <p className="muted">{subtitle}</p>}
          {children}
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', matKhau: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const u = await login(form.email, form.matKhau);
      navigate(location.state?.from && location.state.from !== '/dang-nhap' ? location.state.from : u.trangChu, { replace: true });
    } catch (e2) { setErr(e2.message); }
    finally { setBusy(false); }
  };

  return (
    <AuthShell title="Đăng nhập" subtitle="Dành cho khách hàng và nhân viên studio">
      <form onSubmit={submit} className="form">
        <label>Email<input type="email" required autoFocus value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        <label>Mật khẩu<input type="password" required value={form.matKhau} onChange={(e) => setForm({ ...form, matKhau: e.target.value })} /></label>
        {err && <div className="alert error">{err}</div>}
        <button className="btn block" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
        <div className="form-links">
          <Link to="/quen-mat-khau">Quên mật khẩu?</Link>
          <span>Chưa có tài khoản? <Link to="/dang-ky">Đăng ký</Link></span>
        </div>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { applySession } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ hoTen: '', email: '', soDienThoai: '', matKhau: '', xacNhanMatKhau: '', dongYDieuKhoan: false, otp: '' });
  const [otpInfo, setOtpInfo] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const data = await api('/auth/dang-ky', { method: 'POST', body: { ...form, otp: otpInfo ? form.otp : undefined } });
      if (data.canOtp) { setOtpInfo(data); return; }
      const u = applySession(data);
      navigate(u.trangChu, { replace: true });
    } catch (e2) { setErr(e2.message); }
    finally { setBusy(false); }
  };

  return (
    <AuthShell title="Đăng ký tài khoản" subtitle="Tài khoản nhân viên do Quản lý studio cấp">
      <form onSubmit={submit} className="form">
        <label>Họ và tên<input required value={form.hoTen} onChange={set('hoTen')} disabled={!!otpInfo} /></label>
        <div className="grid-2">
          <label>Email<input type="email" required value={form.email} onChange={set('email')} disabled={!!otpInfo} /></label>
          <label>Số điện thoại<input required pattern="0[0-9]{9}" title="10 chữ số, bắt đầu bằng 0" value={form.soDienThoai} onChange={set('soDienThoai')} disabled={!!otpInfo} /></label>
        </div>
        <div className="grid-2">
          <label>Mật khẩu<input type="password" required minLength={8} value={form.matKhau} onChange={set('matKhau')} disabled={!!otpInfo} /></label>
          <label>Xác nhận mật khẩu<input type="password" required value={form.xacNhanMatKhau} onChange={set('xacNhanMatKhau')} disabled={!!otpInfo} /></label>
        </div>
        <p className="hint">Mật khẩu tối thiểu 8 ký tự, gồm cả chữ và số.</p>
        <label className="check">
          <input type="checkbox" checked={form.dongYDieuKhoan} onChange={set('dongYDieuKhoan')} disabled={!!otpInfo} />
          <span>Tôi đồng ý cho T-Stamp Studio lưu trữ và xử lý dữ liệu cá nhân theo Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15.</span>
        </label>
        {otpInfo && (
          <div className="otp-box">
            <p>{otpInfo.message}</p>
            {otpInfo.otpDemo && <p className="hint">Chế độ demo – mã OTP giả lập: <b>{otpInfo.otpDemo}</b></p>}
            <label>Mã OTP<input required inputMode="numeric" maxLength={6} value={form.otp} onChange={set('otp')} autoFocus /></label>
          </div>
        )}
        {err && <div className="alert error">{err}</div>}
        <button className="btn block" disabled={busy}>{busy ? 'Đang xử lý…' : otpInfo ? 'Xác thực OTP và tạo tài khoản' : 'Đăng ký'}</button>
        <div className="form-links"><span>Đã có tài khoản? <Link to="/dang-nhap">Đăng nhập</Link></span></div>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try { setMsg((await api('/auth/quen-mat-khau', { method: 'POST', body: { email } })).message); }
    catch (e2) { setErr(e2.message); }
  };
  return (
    <AuthShell title="Quên mật khẩu" subtitle="Nhận đường dẫn đặt lại mật khẩu qua email (hiệu lực 15 phút)">
      <form onSubmit={submit} className="form">
        <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        {msg && <div className="alert success">{msg}<br /><small>Bản demo: xem email tại hộp thư giả lập <a href="http://localhost:8025" target="_blank" rel="noreferrer">localhost:8025</a></small></div>}
        {err && <div className="alert error">{err}</div>}
        <button className="btn block">Gửi đường dẫn</button>
        <div className="form-links"><Link to="/dang-nhap">← Quay lại đăng nhập</Link></div>
      </form>
    </AuthShell>
  );
}

export function SetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();
  const [info, setInfo] = useState(null);
  const [form, setForm] = useState({ matKhau: '', xacNhan: '' });
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');

  useEffect(() => {
    api(`/auth/kiem-tra-token?token=${encodeURIComponent(token)}`).then(setInfo).catch((e) => setErr(e.message));
  }, [token]);

  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (form.matKhau !== form.xacNhan) return setErr('Xác nhận mật khẩu không khớp');
    try {
      setDone((await api('/auth/dat-mat-khau', { method: 'POST', body: { token, matKhau: form.matKhau } })).message);
      setTimeout(() => navigate('/dang-nhap'), 1800);
    } catch (e2) { setErr(e2.message); }
  };

  const title = info?.mucDich === 'activate' ? 'Kích hoạt tài khoản' : 'Đặt mật khẩu mới';
  return (
    <AuthShell title={title} subtitle={info ? `Tài khoản: ${info.email}` : ''}>
      {info && !done && (
        <form onSubmit={submit} className="form">
          <label>Mật khẩu mới<input type="password" required minLength={8} value={form.matKhau} onChange={(e) => setForm({ ...form, matKhau: e.target.value })} /></label>
          <label>Xác nhận mật khẩu<input type="password" required value={form.xacNhan} onChange={(e) => setForm({ ...form, xacNhan: e.target.value })} /></label>
          <p className="hint">Tối thiểu 8 ký tự, gồm cả chữ và số.</p>
          {err && <div className="alert error">{err}</div>}
          <button className="btn block">Lưu mật khẩu</button>
        </form>
      )}
      {!info && err && <div className="alert error">{err}</div>}
      {done && <div className="alert success">{done}</div>}
      <div className="form-links"><Link to="/dang-nhap">← Đăng nhập</Link></div>
    </AuthShell>
  );
}
