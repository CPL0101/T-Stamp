// Kho lưu trữ ảnh (mô phỏng dịch vụ lưu trữ đám mây kiểu S3).
// - File nằm trong thư mục config.storage.dir, mỗi file có một "key" (VD: don/12/buoi/30/goc/abc.jpg).
// - Trình duyệt không truy cập trực tiếp thư mục: hệ thống cấp đường dẫn có chữ ký HMAC và thời hạn
//   (giống pre-signed URL). Hết hạn hoặc sai chữ ký thì bị từ chối.
// - Ảnh gốc không bao giờ được cấp đường dẫn cho khách hàng trước khi tất toán (kiểm tra ở tầng route).
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';

const goc = path.resolve(config.storage.dir);

function duongDan(key) {
  const p = path.resolve(goc, key);
  if (!p.startsWith(goc + path.sep)) throw new Error('Key không hợp lệ');
  return p;
}

const ky = (hanhDong, key, exp) =>
  crypto.createHmac('sha256', config.storage.secret).update(`${hanhDong}|${key}|${exp}`).digest('base64url');

/** Đường dẫn xem/tải file có thời hạn (mặc định 60 phút). */
export function urlXem(key, phut = config.storage.hanXemPhut, tenTai = null) {
  if (!key) return null;
  const exp = Math.floor(Date.now() / 1000) + phut * 60;
  const q = new URLSearchParams({ key, exp, sig: ky('GET', key, exp) });
  if (tenTai) q.set('ten', tenTai);
  return `/api/file?${q}`;
}

/** Đường dẫn tải lên (PUT) có thời hạn cho đúng một key. */
export function urlTaiLen(key, phut = config.storage.hanTaiLenPhut) {
  const exp = Math.floor(Date.now() / 1000) + phut * 60;
  return `/api/file/upload?${new URLSearchParams({ key, exp, sig: ky('PUT', key, exp) })}`;
}

/** Kiểm tra chữ ký và thời hạn; trả về null nếu hợp lệ, ngược lại là thông báo lỗi. */
export function kiemTraChuKy(hanhDong, { key, exp, sig }) {
  if (!key || !exp || !sig) return 'Thiếu tham số';
  if (Number(exp) < Date.now() / 1000) return 'Đường dẫn đã hết hạn';
  const dung = ky(hanhDong, key, exp);
  if (dung.length !== String(sig).length || !crypto.timingSafeEqual(Buffer.from(dung), Buffer.from(String(sig)))) return 'Chữ ký không hợp lệ';
  return null;
}

export async function ghi(key, buffer) {
  const p = duongDan(key);
  await fs.mkdir(path.dirname(p), { recursive: true });
  // Ghi ra file tạm rồi đổi tên: ghi hỏng (VD ổ đầy) không để lại file dở
  const tam = `${p}.${crypto.randomUUID()}.tmp`;
  try { await fs.writeFile(tam, buffer); await fs.rename(tam, p); }
  catch (e) { await fs.rm(tam, { force: true }); throw e; }
}

/** Nhân bản file bằng liên kết cứng (không tốn thêm dung lượng); hệ thống file không hỗ trợ thì chép thường. */
export async function nhanBan(tu, den) {
  const p = duongDan(den);
  await fs.mkdir(path.dirname(p), { recursive: true });
  try { await fs.link(duongDan(tu), p); }
  catch (e) { if (e.code !== 'EEXIST') await ghi(den, await doc(tu)); }
}

/** Mọi file trong một thư mục của kho: [{ key, mtime }]. */
export async function lietKe(thuMuc) {
  const ds = await fs.readdir(duongDan(thuMuc), { recursive: true, withFileTypes: true }).catch((e) => { if (e.code === 'ENOENT') return []; throw e; });
  const kq = [];
  for (const f of ds) {
    if (!f.isFile()) continue;
    const p = path.join(f.parentPath, f.name);
    const st = await fs.stat(p).catch(() => null); // file có thể vừa bị xóa
    if (st) kq.push({ key: path.relative(goc, p).split(path.sep).join('/'), mtime: st.mtimeMs });
  }
  return kq;
}

/** Dung lượng ổ chứa kho ảnh (MB). */
export async function dungLuongO() {
  try {
    await fs.mkdir(goc, { recursive: true });
    const s = await fs.statfs(goc);
    const mb = (n) => Math.round((n * s.bsize) / 1048576);
    return { tongMB: mb(s.blocks), conMB: mb(s.bavail) };
  } catch { return null; }
}

export async function doc(key) {
  return fs.readFile(duongDan(key));
}

export async function tonTai(key) {
  try { await fs.access(duongDan(key)); return true; } catch { return false; }
}

export async function xoa(key) {
  if (!key) return;
  await fs.rm(duongDan(key), { force: true });
}

export function duongDanFile(key) {
  return duongDan(key);
}
