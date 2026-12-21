// Gọi API backend. Token đăng nhập lưu ở sessionStorage: mỗi tab trình duyệt
// có thể đăng nhập một vai trò khác nhau, tiện demo nhiều vai trò cùng lúc.
const TOKEN_KEY = 'tstamp_token';

export const tokenStore = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (t) => sessionStorage.setItem(TOKEN_KEY, t),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

export async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const token = tokenStore.get();
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* phản hồi rỗng */ }
  if (!res.ok) {
    const err = new Error(data?.message || `Lỗi ${res.status}`);
    err.status = res.status;
    err.data = data;
    if (res.status === 401 && token) window.dispatchEvent(new Event('tstamp:logout'));
    throw err;
  }
  return data;
}

export const formatTien = (n) => (n ?? 0).toLocaleString('vi-VN') + ' ₫';
