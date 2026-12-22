import mysql from 'mysql2/promise';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export let pool;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Chờ MySQL sẵn sàng (container MySQL khởi động chậm hơn backend)
async function waitForServer() {
  for (let i = 1; i <= 60; i++) {
    try {
      const conn = await mysql.createConnection({ ...config.db, database: undefined });
      return conn;
    } catch (e) {
      console.log(`[db] Chờ MySQL (${i}/60): ${e.code || e.message}`);
      await sleep(2000);
    }
  }
  throw new Error('Không kết nối được MySQL');
}

// Tạo CSDL từ database/schema.sql nếu chưa có bảng
async function ensureSchema(conn) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = ? AND table_name = 'NguoiDung'`,
    [config.db.database]
  );
  if (rows[0].n > 0) return false;
  const candidates = [
    path.resolve(__dirname, '../database/schema.sql'), // trong Docker image
    path.resolve(__dirname, '../../database/schema.sql'), // chạy trực tiếp từ source
  ];
  let sql;
  for (const p of candidates) {
    try { sql = await fs.readFile(p, 'utf8'); break; } catch { /* thử đường dẫn khác */ }
  }
  if (!sql) throw new Error('Không tìm thấy database/schema.sql');
  sql = sql.replaceAll('tstamp', config.db.database);
  console.log('[db] Chưa có CSDL – đang tạo 23 bảng từ schema.sql ...');
  const multi = await mysql.createConnection({ ...config.db, database: undefined, multipleStatements: true });
  await multi.query(sql);
  await multi.end();
  return true;
}

// CSDL đã tạo từ phiên bản trước: bổ sung cột mới (không mất dữ liệu)
async function nangCapSchema(conn) {
  const db = `\`${config.db.database}\``;
  const coCot = async (bang, cot) => Number((await conn.query(
    `SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = ? AND table_name = ? AND column_name = ?`,
    [config.db.database, bang, cot]))[0][0].n) > 0;
  if (!(await coCot('DonHang', 'HinhThucNhan'))) {
    await conn.query(`ALTER TABLE ${db}.DonHang ADD COLUMN HinhThucNhan ENUM('InAlbum','FileSo') NOT NULL DEFAULT 'InAlbum'`);
    console.log('[db] Đã bổ sung cột DonHang.HinhThucNhan');
  }
  if (!(await coCot('BuoiChup', 'NgayGuiAnh'))) {
    await conn.query(`ALTER TABLE ${db}.BuoiChup ADD COLUMN NgayGuiAnh DATETIME NULL`);
    // Đơn đã qua bước chụp từ trước: coi như ảnh đã được gửi cho khách
    await conn.query(`UPDATE ${db}.BuoiChup b JOIN ${db}.DonHang d ON d.IDDonHang = b.IDDonHang SET b.NgayGuiAnh = b.KetThuc
                       WHERE b.TrangThai = 'HoanThanh' AND d.TrangThai NOT IN ('ChoCoc', 'DaCoc', 'DaXepLich')`);
    console.log('[db] Đã bổ sung cột BuoiChup.NgayGuiAnh');
  }
}

export async function initDb() {
  const conn = await waitForServer();
  const created = await ensureSchema(conn);
  await nangCapSchema(conn);
  await conn.end();
  pool = mysql.createPool({
    ...config.db,
    waitForConnections: true,
    connectionLimit: 10,
    timezone: '+07:00',
    dateStrings: false,
    decimalNumbers: true,
  });
  // Đặt múi giờ Việt Nam cho MỌI kết nối trong pool (NOW(), CURRENT_TIMESTAMP…).
  // MySQL trên cloud (Railway…) thường chạy giờ UTC; nếu chỉ đặt cho một kết nối,
  // các kết nối khác sẽ ghi giờ lệch 7 tiếng (đơn vừa tạo đã bị coi là quá hạn giữ chỗ).
  pool.pool.on('connection', (conn) => conn.query(`SET time_zone = '+07:00'`));
  await pool.query('SELECT 1');
  return { created };
}

// Chạy một nhóm câu lệnh trong transaction (ACID cho thanh toán, đặt lịch…)
export async function withTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}
