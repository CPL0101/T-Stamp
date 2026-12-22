// Giữ kho ảnh gọn: thu nhỏ ảnh tải lên khi kho có dung lượng hạn chế (bản cloud) và dọn file rác.
// File rác = file đã tải lên nhưng không được ghi vào CSDL (lượt tải bị lỗi hoặc bị bỏ giữa chừng).
import sharp from 'sharp';
import { config } from '../config.js';
import { pool } from '../db.js';
import { lietKe, xoa } from './storage.js';

/** Thu nhỏ ảnh JPEG có cạnh ngắn vượt giới hạn; file khác (hoặc không đọc được) giữ nguyên để bước sau kiểm tra. */
export async function thuNho(buf) {
  const max = config.storage.canhNganToiDaPx;
  if (!max || !(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) return buf;
  try {
    const { width, height } = await sharp(buf).metadata();
    if (Math.min(width, height) <= max) return buf;
    return await sharp(buf).rotate().resize(max, max, { fit: 'outside', withoutEnlargement: true })
      .withMetadata().jpeg({ quality: 85, mozjpeg: true }).toBuffer();
  } catch { return buf; }
}

const banXem = (k) => k.replace('/nhap/', '/nhap-xem/');

/** Xóa trang của các lượt tải bản nháp dở dang trong một album (gọi khi đang khóa dòng Album). */
export async function donTrangDoDang(conn, a) {
  const [t] = await conn.query(
    `SELECT t.FileKey FROM TrangAlbum t JOIN PhienBanNhap p ON p.IDPhienBan = t.IDPhienBan WHERE p.IDAlbum = ?`, [a.IDAlbum]);
  const dung = new Set(t.flatMap((x) => [x.FileKey, banXem(x.FileKey)]));
  const goc = `don/${a.IDDonHang}/album/${a.IDAlbum}`;
  const rac = [...await lietKe(`${goc}/nhap`), ...await lietKe(`${goc}/nhap-xem`)].filter((f) => !dung.has(f.key));
  for (const f of rac) await xoa(f.key);
  return rac.length;
}

/** Dọn định kỳ toàn kho: ảnh gốc và trang bản nháp không có trong CSDL, đã quá 2 giờ (không đụng lượt đang tải). */
export async function donFileRac() {
  const cu = Date.now() - 2 * 3600000;
  const files = (await lietKe('don')).filter((f) => f.mtime < cu && /\/(goc|nhap|nhap-xem)\//.test(f.key));
  if (!files.length) return 0;
  const [anh] = await pool.query(`SELECT FileGocKey AS k FROM Anh`);
  const [trang] = await pool.query(`SELECT FileKey AS k FROM TrangAlbum`);
  const dung = new Set([...anh.map((x) => x.k), ...trang.flatMap((x) => [x.k, banXem(x.k)])]);
  const rac = files.filter((f) => !dung.has(f.key));
  for (const f of rac) await xoa(f.key);
  if (rac.length) console.log(`[cron] Đã dọn ${rac.length} file tải lên dở dang`);
  return rac.length;
}
