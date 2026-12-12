import { useState } from 'react';
import { Download } from 'lucide-react';
import { Dialog, dialogButtonClass } from '@/shared/ui';
import { auditService } from '../api/audit.service';
import { downloadAuditExport } from '../lib/audit-export';
import {
  AUDIT_DOMAIN_LABEL,
  AUDIT_PERIOD_LABEL,
} from '../lib/audit-feed-format';
import type { useAuditFeed } from '../model/useAuditFeed';

interface Props {
  state: ReturnType<typeof useAuditFeed>;
  onClose: () => void;
}

export function AuditExportDialog({ state, onClose }: Props) {
  const [exporting, setExporting] = useState<'json' | 'csv' | null>(null);
  const [failed, setFailed] = useState(false);
  const period =
    state.period === 'date' ? state.day : AUDIT_PERIOD_LABEL[state.period];
  const domain =
    state.domain === 'all' ? '모든 분류' : AUDIT_DOMAIN_LABEL[state.domain];
  const handleExport = async (format: 'json' | 'csv') => {
    if (!state.exportFilters || !state.canExport || exporting) return;
    setExporting(format);
    setFailed(false);
    try {
      const payload = await auditService.exportEvents(state.exportFilters);
      downloadAuditExport(payload, format);
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setExporting(null);
    }
  };
  return (
    <Dialog
      open
      title="기록 내보내기"
      icon={<Download size={18} />}
      busy={exporting !== null}
      onClose={onClose}
      footer={
        <>
          {(['json', 'csv'] as const).map((format) => (
            <button
              type="button"
              key={format}
              onClick={() => void handleExport(format)}
              disabled={exporting !== null}
              className={dialogButtonClass(
                format === 'csv' ? 'emerald' : 'neutral',
              )}
            >
              {exporting === format
                ? '만드는 중…'
                : format === 'json'
                  ? 'JSON'
                  : 'CSV (엑셀)'}
            </button>
          ))}
        </>
      }
    >
      <p className="text-sm font-medium text-white">
        전체 유형 · {state.feed?.counts.all.toLocaleString()}건
      </p>
      <p className="mt-1 text-sm text-gray-300 [overflow-wrap:anywhere]">
        {period} · {domain}
        {state.search && ` · “${state.search}”`}
      </p>
      <p className="mt-3 text-sm text-gray-400">
        선택한 탭과 관계없이 사람과 자동 기록을 모두 포함합니다. 반복 기록은 한
        건씩 저장됩니다.
      </p>
      {failed && (
        <p role="alert" className="mt-3 text-sm text-rose-300">
          기록을 내보내지 못했습니다. 다시 시도해 주세요.
        </p>
      )}
    </Dialog>
  );
}
