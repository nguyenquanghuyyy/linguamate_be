import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { redactSensitiveText } from '../utils/security.util';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const safeUrl = redactSensitiveText(request.url);

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.';
    let error = 'Internal Server Error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();
      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
        error = exception.name;
      } else if (
        typeof exceptionResponse === 'object' &&
        exceptionResponse !== null
      ) {
        const resObj = exceptionResponse as Record<string, unknown>;
        message =
          (resObj.message as string | string[] | undefined) ?? exception.message;
        error = (resObj.error as string | undefined) ?? exception.name;
      }
    } else {
      // Log lỗi kỹ thuật an toàn, che chuỗi kết nối DB / API key / token nếu xuất hiện trong message
      const errName =
        exception instanceof Error ? exception.name : 'UnknownError';
      const rawErrMsg =
        exception instanceof Error ? exception.message : 'Unexpected failure';
      const safeErrMsg = redactSensitiveText(rawErrMsg);
      this.logger.error(
        `Unhandled exception on ${request.method} ${safeUrl}: ${errName} - ${safeErrMsg}`,
      );
    }

    response.status(status).json({
      statusCode: status,
      error,
      message,
      timestamp: new Date().toISOString(),
      path: safeUrl,
    });
  }
}
