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

COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci --omit=dev
RUN npx prisma generate

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-seed ./dist-seed

EXPOSE 4000

CMD ["sh", "-c", "npx prisma migrate deploy && node dist-seed/seed.js && node dist/main"]
