import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { config } from '../config.js';

// Đường dẫn dùng một lần cho kích hoạt tài khoản (24 giờ) và đặt lại mật khẩu (15 phút).
// Token chứa "dấu vân tay" của mật khẩu hiện tại: sau khi đặt mật khẩu mới, token cũ tự mất hiệu lực.
const fingerprint = (hash) => crypto.createHash('sha256').update(hash).digest('hex').slice(0, 16);

export function createActionToken(user, purpose) {
  const expiresIn = purpose === 'activate' ? '24h' : '15m';
  return jwt.sign({ id: user.IDNguoiDung, purpose, fp: fingerprint(user.MatKhauHash) }, config.jwtSecret, { expiresIn });
}

export function verifyActionToken(token) {
  try {
    const p = jwt.verify(token, config.jwtSecret);
    if (p.purpose !== 'activate' && p.purpose !== 'reset') return null;
    return p;
  } catch {
    return null;
  }
}

export function matchesFingerprint(payload, currentHash) {
  return payload.fp === fingerprint(currentHash);
}
