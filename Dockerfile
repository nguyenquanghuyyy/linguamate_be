# Stage 1: Build
FROM node:22-alpine AS builder
WORKDIR /app

# Cài đặt công cụ cần thiết cho Prisma/argon2 và chuẩn bị sẵn nền tảng Docker sạch
RUN apk add --no-cache openssl

COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci
RUN npx prisma generate

COPY tsconfig*.json nest-cli.json ./
COPY src ./src/
RUN npm run build

# Stage 2: Production runtime
FROM node:22-alpine AS runner
WORKDIR /app

RUN apk add --no-cache openssl

ENV NODE_ENV=production

COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci --omit=dev
RUN npx prisma generate

COPY --from=builder /app/dist ./dist

EXPOSE 4000

# Tự động chạy Prisma migration trước khi khởi động API server
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main"]
