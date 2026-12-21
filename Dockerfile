# Image MỘT dịch vụ cho cloud (Railway): build giao diện React rồi để backend Node phục vụ luôn.
# Chạy trên máy bằng docker compose vẫn dùng backend/Dockerfile và frontend/Dockerfile như cũ.

# Bước 1: build giao diện
FROM node:22-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# Bước 2: backend + giao diện đã build
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production TZ=Asia/Ho_Chi_Minh PUBLIC_DIR=/app/public
# Font cho sharp vẽ chữ watermark và trang album
RUN apk add --no-cache fontconfig ttf-dejavu font-noto && rm -f /etc/fonts/conf.d/*.conf /usr/share/fontconfig/conf.avail/4[89]-*.conf
COPY backend/fonts.conf /etc/fonts/fonts.conf
COPY backend/package.json backend/package-lock.json ./
# npm đôi khi bỏ sót gói native của sharp trên Alpine: kiểm tra, thiếu thì cài bù
RUN npm ci --omit=dev --no-audit --no-fund \
 && (node -e "require('sharp')" 2>/dev/null || npm install --no-save --no-audit --no-fund --os=linux --libc=musl --include=optional sharp) \
 && node -e "require('sharp'); console.log('sharp OK')"
COPY backend/src ./src
COPY database ./database
COPY --from=web /web/dist ./public
EXPOSE 4000
CMD ["node", "src/index.js"]
