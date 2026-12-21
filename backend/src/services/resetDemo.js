// Đặt lại dữ liệu demo khi hệ thống đang chạy: xóa toàn bộ bảng, xóa kho ảnh, nạp lại dữ liệu mẫu.
// Dùng TRUNCATE (giữ nguyên bảng) để các kết nối đang mở trong pool vẫn dùng được.
import fs from 'node:fs/promises';
import { pool } from '../db.js';
import { config } from '../config.js';
import { seedIfEmpty } from '../seed.js';

let dangChay = false;
export async function datLaiDuLieuDemo() {
  if (dangChay) return;
  dangChay = true;
  try {
    const conn = await pool.getConnection();
    try {
      const [bang] = await conn.query(
        `SELECT table_name AS t FROM information_schema.tables WHERE table_schema = ? AND table_type = 'BASE TABLE'`, [config.db.database]);
      await conn.query('SET FOREIGN_KEY_CHECKS = 0');
      for (const { t } of bang) await conn.query(`TRUNCATE TABLE \`${t}\``);
      await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    } finally { conn.release(); }
    await fs.rm(config.storage.dir, { recursive: true, force: true });
    await seedIfEmpty();
    console.log('[reset] Đã nạp lại dữ liệu demo');
  } finally { dangChay = false; }
}
