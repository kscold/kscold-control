import * as winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import {
  CONTROL_LOG_DIR,
  HTTP_REQUEST_LOG_DIR,
  HTTP_REQUEST_LOG_LINK,
} from './log-paths';

const logDir = CONTROL_LOG_DIR;

// 로그 포맷 정의
const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    const metaStr = Object.keys(meta).length
      ? JSON.stringify(meta, null, 2)
      : '';
    return `[${timestamp}] ${level.toUpperCase()}: ${message} ${metaStr}`;
  }),
);

// 일반 로그 (info, warn 등)
const dailyRotateTransport = new DailyRotateFile({
  level: 'info',
  dirname: logDir,
  filename: '%DATE%-app.log',
  datePattern: 'YYYY-MM-DD',
  zippedArchive: true,
  maxSize: '20m',
  maxFiles: '30d',
  format: logFormat,
});

// 에러 로그
const errorRotateTransport = new DailyRotateFile({
  level: 'error',
  dirname: logDir,
  filename: '%DATE%-error.log',
  datePattern: 'YYYY-MM-DD',
  zippedArchive: true,
  maxSize: '20m',
  maxFiles: '30d',
  format: logFormat,
});

// HTTP 요청 기록: 요청마다 JSON 한 줄. 앱 로그와 섞이지 않게 로거를 따로 둔다.
const httpRequestTransport = new DailyRotateFile({
  level: 'http',
  dirname: HTTP_REQUEST_LOG_DIR,
  filename: '%DATE%-http.log',
  datePattern: 'YYYY-MM-DD',
  zippedArchive: true,
  maxSize: '20m',
  maxFiles: '30d',
  // 시스템 로그 화면이 날짜가 바뀌어도 같은 경로로 지금 파일을 읽게 한다
  createSymlink: true,
  symlinkName: HTTP_REQUEST_LOG_LINK,
  format: winston.format.printf(({ message }) => String(message)),
});

export const httpRequestLogger = winston.createLogger({
  level: 'http',
  levels: winston.config.npm.levels,
  transports: [httpRequestTransport],
});

export const winstonLogger = winston.createLogger({
  levels: winston.config.npm.levels,
  transports: [
    dailyRotateTransport,
    errorRotateTransport,
    // 개발 환경에서 콘솔 출력
    ...(process.env.NODE_ENV !== 'production'
      ? [
          new winston.transports.Console({
            format: winston.format.combine(
              winston.format.colorize(),
              winston.format.simple(),
            ),
          }),
        ]
      : []),
  ],
});
