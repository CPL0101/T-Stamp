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
  await fs.writeFile(p, buffer);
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
