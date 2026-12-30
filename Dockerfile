# Stage 1: Build
FROM node:22-alpine AS builder
WORKDIR /app

RUN apk add --no-cache openssl ffmpeg

COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci
RUN npx prisma generate

COPY tsconfig*.json nest-cli.json ./
COPY src ./src/
RUN npm run build
RUN npx tsc prisma/seed.ts --module commonjs --target ES2022 --esModuleInterop --skipLibCheck --outDir dist-seed

# Stage 2: Production runtime
FROM node:22-alpine AS runner
WORKDIR /app

# Cài đặt openssl cho Prisma và ffmpeg chuẩn musl cho bước chuẩn hóa audio 16 kHz Mono
RUN apk add --no-cache openssl ffmpeg

ENV NODE_ENV=production
ENV FFMPEG_PATH=/usr/bin/ffmpeg

# Dùng lại node_modules đã cài + Prisma Client đã generate ở stage build.
# Lý do: Prisma CLI (cần cho `prisma migrate deploy` lúc khởi động) nằm trong devDependencies;
# nếu chạy `npm ci --omit=dev` thì `npx prisma` sẽ tự tải bản Prisma mới nhất từ Internet
# (có thể lệch phiên bản v6 đã khóa trong package-lock.json) hoặc lỗi khi không có mạng.
COPY --chown=node:node package*.json ./
COPY --chown=node:node prisma ./prisma/
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --from=builder --chown=node:node /app/dist-seed ./dist-seed

# Không chạy tiến trình ứng dụng bằng quyền root
USER node

EXPOSE 4000

CMD ["sh", "-c", "npx --no-install prisma migrate deploy && node dist-seed/seed.js && node dist/main"]
