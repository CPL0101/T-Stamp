// Xóa toàn bộ CSDL và tạo lại kèm dữ liệu mẫu: npm run seed:reset
import fs from 'node:fs/promises';
import mysql from 'mysql2/promise';
import { config } from '../config.js';

const conn = await mysql.createConnection({ ...config.db, database: undefined });
await conn.query(`DROP DATABASE IF EXISTS \`${config.db.database}\``);
await conn.end();
await fs.rm(config.storage.dir, { recursive: true, force: true }); // xóa kèm kho ảnh của CSDL này
console.log(`[reset] Đã xóa CSDL ${config.db.database}. Đang tạo lại ...`);
const db = await import('../db.js');
const { seedIfEmpty } = await import('../seed.js');
await db.initDb();
await seedIfEmpty();
await db.pool.end();
console.log('[reset] Hoàn tất.');
