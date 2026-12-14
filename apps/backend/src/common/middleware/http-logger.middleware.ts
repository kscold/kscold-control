import { randomUUID } from 'crypto';
import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { httpRequestLogger, winstonLogger } from '../logger/winston.config';
import { clientAddress, normalizeIp } from '../utils/client-ip.util';
import {
  sanitizeHttpRequestBody,
  sanitizeHttpRequestUrl,
} from '../utils/http-log-sanitizer.util';
import {
  authKind,
  buildHttpRequestLog,
  hasLoggableBody,
  requestIdFrom,
} from '../utils/http-request-log.util';

type LoggedRequest = Request & { user?: { id?: unknown } };

function userIdOf(req: LoggedRequest): string | null {
  const id = req.user?.id;
  if (typeof id === 'string') return id;
  return typeof id === 'number' ? String(id) : null;
}

function routeOf(req: Request): string | null {
  const route = (req.route as { path?: unknown } | undefined)?.path;
  return typeof route === 'string' ? route : null;
}

/**
 * 요청마다 공통 요청 기록 한 줄을 남긴다.
 * IP 는 프록시 비밀값까지 확인한 실제 접속 주소를 쓰고, 요청 ID 는 nginx 의 값을 이어 쓴다.
 */
@Injectable()
export class HttpLoggerMiddleware implements NestMiddleware {
  use(req: LoggedRequest, res: Response, next: NextFunction) {
    const requestId = requestIdFrom(req.headers['x-request-id'], randomUUID);
    res.setHeader('X-Request-Id', requestId);
    const startedAt = Date.now();
    const url = sanitizeHttpRequestUrl(req.originalUrl);
    // 핸들러가 본문을 바꾸기 전에 가려 둔다
    const body = hasLoggableBody(req.method)
      ? sanitizeHttpRequestBody(req.body, req.method, req.originalUrl)
      : undefined;

    let written = false;
    const write = (aborted: boolean) => {
      if (written) return;
      written = true;
      const address = clientAddress(req);
      const peer = normalizeIp(req.socket?.remoteAddress);
      const entry = buildHttpRequestLog({
        at: new Date(),
        requestId,
        method: req.method,
        url,
        route: routeOf(req),
        status: res.statusCode,
        durationMs: Date.now() - startedAt,
        aborted,
        ip: address.ip,
        ipSource:
          address.ip !== null && address.ip !== peer ? 'x-real-ip' : 'socket',
        userAgent: req.headers['user-agent'],
        userId: userIdOf(req),
        auth: authKind(req.headers),
        body,
      });
      if (!entry) return;
      httpRequestLogger.http(JSON.stringify(entry));
      // 서버 오류는 앱 오류 기록에서도 요청 ID 로 이어 볼 수 있게 한 줄 남긴다
      if (entry.status >= 500) {
        winstonLogger.error(`${entry.method} ${entry.path} → ${entry.status}`, {
          requestId,
        });
      }
    };
    res.once('finish', () => write(false));
    res.once('close', () => write(!res.writableFinished));
    next();
  }
}
