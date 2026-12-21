// Hộp thư demo: xem email hệ thống gửi tới tài khoản demo (@tstamp.test) khi không có hộp thư thật.
// Chỉ hoạt động khi backend bật DEMO_MODE. Nội dung email hiển thị trong iframe sandbox (không chạy script).
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { fmtNgayGio } from '../components/common.jsx';

export default function DemoInboxPage() {
  const [ds, setDs] = useState(null);
  const [chon, setChon] = useState(null);
  const [loi, setLoi] = useState('');
  const load = useCallback(() => api('/demo/hop-thu').then((d) => { setDs(d); setChon((c) => c ?? d[0]?.id ?? null); }).catch((e) => setLoi(e.message)), []);
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, [load]);
  const thu = ds?.find((m) => m.id === chon);
  return (
    <div className="inbox-page">
      <div className="inbox-head">
        <div><h1>📬 Hộp thư demo</h1>
          <p className="muted">Email hệ thống gửi tới các tài khoản demo đuôi <b>@tstamp.test</b> (kích hoạt, quên mật khẩu, phiếu thu…). Tự làm mới mỗi 5 giây.</p></div>
        <Link className="btn-ghost" to="/dang-nhap">← Đăng nhập</Link>
      </div>
      {loi && <div className="alert error">{loi === 'Không tìm thấy' ? 'Hộp thư demo chỉ bật ở chế độ demo.' : loi}</div>}
      {ds && !ds.length && <div className="card"><p className="muted">Chưa có email nào. Thử bấm “Quên mật khẩu” với <b>khach@tstamp.test</b>, email sẽ hiện ở đây.</p></div>}
      {ds?.length > 0 && (
        <div className="inbox">
          <div className="inbox-list">
            {ds.map((m) => (
              <button key={m.id} className={m.id === chon ? 'on' : ''} onClick={() => setChon(m.id)}>
                <b>{m.subject}</b><small>Tới {m.to} · {fmtNgayGio(m.thoiGian)}</small>
              </button>
            ))}
          </div>
          {thu && (
            <iframe title={thu.subject} className="inbox-view" sandbox="allow-popups allow-popups-to-escape-sandbox"
              srcDoc={`<base target="_blank">${thu.html}`} />
          )}
        </div>
      )}
    </div>
  );
}
