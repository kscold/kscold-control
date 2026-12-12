import type { CertInfo } from '../model/nginx.types';

export const CERTIFICATE_STATES = {
  expired: '만료됨',
  expiring: '만료 임박',
  missing: '인증서 없음',
  unknown: '만료일 미확인',
  valid: '유효',
};

export function certificateStatus({
  exists,
  daysLeft,
}: CertInfo): keyof typeof CERTIFICATE_STATES {
  if (!exists) return 'missing';
  if (typeof daysLeft !== 'number' || !Number.isFinite(daysLeft))
    return 'unknown';
  if (daysLeft < 0) return 'expired';
  if (daysLeft <= 30) return 'expiring';
  return 'valid';
}
