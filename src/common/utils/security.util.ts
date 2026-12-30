import type { NextFunction, Request, Response } from 'express';

const SAFE_HTTP_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '').toLowerCase();
}

/**
 * Kiểm tra chống tấn công CSRF trên các request thay đổi dữ liệu dùng Cookie (POST/PUT/PATCH/DELETE).
 * - Các phương thức chỉ đọc (GET, HEAD, OPTIONS) luôn được phép đi tiếp.
 * - Với request thay đổi trạng thái:
 *   1. Nếu trình duyệt đính kèm header `Origin` (bao gồm cả `Origin: null` từ sandboxed iframe),
 *      `Origin` bắt buộc phải nằm trong danh sách `allowedOrigins`.
 *   2. Nếu thiếu `Origin` nhưng trình duyệt báo `Sec-Fetch-Site: cross-site`, từ chối ngay (403).
 *   3. Các lời gọi server-to-server / CLI smoke test / Supertest không có `Origin` và không phải
 *      `cross-site` vẫn hoạt động bình thường.
 */
export function isOriginAllowedForRequest(params: {
  method: string;
  originHeader?: string | string[];
  secFetchSiteHeader?: string | string[];
  allowedOrigins: Iterable<string>;
}): boolean {
  const method = params.method.toUpperCase();
  if (SAFE_HTTP_METHODS.has(method)) {
    return true;
  }

  const normalizedAllowed = new Set<string>();
  for (const item of params.allowedOrigins) {
    const clean = normalizeOrigin(item);
    if (clean) {
      normalizedAllowed.add(clean);
    }
  }

  const rawOrigin = Array.isArray(params.originHeader)
    ? params.originHeader[0]
    : params.originHeader;

  if (typeof rawOrigin === 'string' && rawOrigin.trim().length > 0) {
    const candidate = normalizeOrigin(rawOrigin);
    if (candidate === 'null') {
      return false;
    }
    return normalizedAllowed.has(candidate);
  }

  const rawSecFetchSite = Array.isArray(params.secFetchSiteHeader)
    ? params.secFetchSiteHeader[0]
    : params.secFetchSiteHeader;

  if (
    typeof rawSecFetchSite === 'string' &&
    rawSecFetchSite.trim().toLowerCase() === 'cross-site'
  ) {
    return false;
  }

  return true;
}

export function createOriginCsrfGuardMiddleware(allowedOrigins: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const allowed = isOriginAllowedForRequest({
      method: req.method,
      originHeader: req.headers.origin,
      secFetchSiteHeader: req.headers['sec-fetch-site'],
      allowedOrigins,
    });

    if (!allowed) {
      res.status(403).json({
        statusCode: 403,
        error: 'Forbidden',
        message:
          'Nguồn gửi yêu cầu (Origin) không được phép thực hiện thao tác thay đổi dữ liệu.',
        timestamp: new Date().toISOString(),
        path: redactSensitiveText(req.originalUrl || req.url),
      });
      return;
    }

    next();
  };
}

/**
 * Che thông tin nhạy cảm (chuỗi kết nối PostgreSQL, khóa API trên query string, Bearer token)
 * trước khi ghi log lỗi 500 hoặc phản hồi đường dẫn lỗi.
 */
export function redactSensitiveText(input: string): string {
  if (!input) return input;
  return input
    .replace(
      /(postgres(?:ql)?:\/\/)([^\s/@]+(?::[^\s/@]*)?@)/gi,
      '$1[REDACTED]@',
    )
    .replace(
      /([?&](?:key|api_key|apikey|token|access_token|refresh_token|secret|password)=)([^&\s]+)/gi,
      '$1[REDACTED]',
    )
    .replace(/\b(Bearer\s+)[A-Za-z0-9._~+/-]+=*/gi, '$1[REDACTED]')
    .replace(
      /\b(Ocp-Apim-Subscription-Key\s*[:=]\s*)([^\s,;]+)/gi,
      '$1[REDACTED]',
    );
}
