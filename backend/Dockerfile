# Build context: thư mục 02_SourceCode (để lấy được database/schema.sql)
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production TZ=Asia/Ho_Chi_Minh
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY backend/src ./src
COPY database ./database
EXPOSE 4000
CMD ["node", "src/index.js"]
