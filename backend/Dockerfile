# Build context: thư mục 02_SourceCode (để lấy được database/schema.sql)
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production TZ=Asia/Ho_Chi_Minh
# Font cho sharp vẽ chữ watermark và trang album (Alpine không có sẵn font)
RUN apk add --no-cache fontconfig ttf-dejavu font-noto && rm -f /etc/fonts/conf.d/*.conf /usr/share/fontconfig/conf.avail/4[89]-*.conf
COPY backend/fonts.conf /etc/fonts/fonts.conf
COPY backend/package.json backend/package-lock.json ./
# npm đôi khi bỏ sót gói native của sharp trên Alpine: kiểm tra, thiếu thì cài bù
RUN npm ci --omit=dev --no-audit --no-fund \
 && (node -e "require('sharp')" 2>/dev/null || npm install --no-save --no-audit --no-fund --os=linux --libc=musl --include=optional sharp) \
 && node -e "require('sharp'); console.log('sharp OK')"
COPY backend/src ./src
COPY database ./database
EXPOSE 4000
CMD ["node", "src/index.js"]
