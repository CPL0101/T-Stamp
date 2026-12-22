// Phục vụ file qua đường dẫn có chữ ký (GET xem/tải, PUT tải lên) – thay cho pre-signed URL của S3
import express from 'express';
import { config } from '../config.js';
import { asyncHandler, HttpError } from '../utils.js';
import { kiemTraChuKy, ghi, tonTai, duongDanFile } from '../services/storage.js';
import { thuNho } from '../services/khoAnh.js';

const router = express.Router();

router.get('/', asyncHandler(async (req, res) => {
  const loi = kiemTraChuKy('GET', req.query);
  if (loi) throw new HttpError(403, loi);
  if (!(await tonTai(req.query.key))) throw new HttpError(404, 'Không tìm thấy file');
  res.set('Cache-Control', 'private, max-age=3600');
  if (req.query.ten) res.attachment(String(req.query.ten));
  res.sendFile(duongDanFile(req.query.key));
}));

router.put('/upload',
  express.raw({ type: () => true, limit: `${config.storage.dungLuongToiDaMB}mb` }),
  asyncHandler(async (req, res) => {
    const loi = kiemTraChuKy('PUT', req.query);
    if (loi) throw new HttpError(403, loi);
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(400, 'File rỗng');
    await ghi(req.query.key, await thuNho(req.body));
    res.json({ ok: true, kichThuoc: req.body.length });
  }));

export default router;
