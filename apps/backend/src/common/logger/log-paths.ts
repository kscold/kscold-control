import { join } from 'path';
import { controlDataPath } from '../utils/control-data-dir.util';

/** Control 이 쓰는 로그 폴더. CONTROL_DATA_DIR 이 없으면 백엔드 폴더 아래 logs 를 쓴다 */
export const CONTROL_LOG_DIR =
  controlDataPath('logs') ?? join(__dirname, '../../../logs');

export const HTTP_REQUEST_LOG_DIR = join(CONTROL_LOG_DIR, 'http');

/** 날짜별로 돌아가는 요청 기록 파일 가운데 지금 쓰는 파일을 가리키는 링크 */
export const HTTP_REQUEST_LOG_LINK = 'current-http.log';

export const HTTP_REQUEST_LOG_PATH = join(
  HTTP_REQUEST_LOG_DIR,
  HTTP_REQUEST_LOG_LINK,
);
