// Lỗi nghiệp vụ trả về cho client với mã HTTP và thông báo tiếng Việt
export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const SDT_RE = /^0\d{9}$/;
// Mật khẩu tối thiểu 8 ký tự, có cả chữ và số (Bảng 2.15)
export const MATKHAU_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

export function required(body, fields) {
  const thieu = fields.filter((f) => body[f] === undefined || body[f] === null || String(body[f]).trim() === '');
  if (thieu.length) throw new HttpError(400, `Vui lòng nhập đầy đủ: ${thieu.join(', ')}`);
}

export const VAI_TRO = ['KhachHang', 'QuanLy', 'Sale', 'NhiepAnh', 'HauKy'];
export const VAI_TRO_NHAN_VIEN = ['QuanLy', 'Sale', 'NhiepAnh', 'HauKy'];
