import { ChoiceInput, TextInput } from '@/shared/ui/FormControls';
import { DIALOG_LABEL_CLASS, Dialog, dialogButtonClass } from '@/shared/ui';
import type { CreateNginxSiteDto } from '../model/nginx.types';
import { UpstreamField } from './UpstreamField';

interface SiteFormModalProps {
  editingName: string | null;
  form: CreateNginxSiteDto;
  setForm: (form: CreateNginxSiteDto) => void;
  onSubmit: () => void;
  onClose: () => void;
}

export function SiteFormModal({
  editingName,
  form,
  setForm,
  onSubmit,
  onClose,
}: SiteFormModalProps) {
  return (
    <Dialog
      open
      size="lg"
      title={editingName ? '사이트 수정' : '새 사이트 추가'}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className={dialogButtonClass()}
          >
            취소
          </button>
          <button
            type="button"
            onClick={onSubmit}
            className={dialogButtonClass('primary')}
          >
            {editingName ? '저장' : '추가'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="site-form-name" className={DIALOG_LABEL_CLASS}>
            설정 파일 이름
          </label>
          <TextInput
            id="site-form-name"

            placeholder="예: my-app"
            value={form.name}
            disabled={!!editingName}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="site-form-domain" className={DIALOG_LABEL_CLASS}>
            도메인
          </label>
          <TextInput
            id="site-form-domain"

            placeholder="예: app.example.com"
            value={form.domain}
            onChange={(e) => setForm({ ...form, domain: e.target.value })}
          />
        </div>
        <UpstreamField
          value={form.upstream}
          onChange={(upstream) => setForm({ ...form, upstream })}
        />
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-300">
            <ChoiceInput
              type="checkbox"
              checked={form.ssl}
              onChange={(e) => setForm({ ...form, ssl: e.target.checked })}
            />
            SSL (HTTPS)
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-300">
            <ChoiceInput
              type="checkbox"
              checked={form.websocket}
              onChange={(e) =>
                setForm({ ...form, websocket: e.target.checked })
              }
            />
            WebSocket
          </label>
        </div>
        {form.ssl && (
          <div className="space-y-3 rounded-lg border border-gray-800 p-3">
            <p className="text-xs text-gray-500">
              SSL 인증서 경로 (비워두면 기본 경로 사용)
            </p>
            <TextInput
              aria-label="SSL 인증서 경로"

              placeholder={`/etc/nginx/ssl/${form.domain || 'domain'}/fullchain.pem`}
              value={form.sslCert}
              onChange={(e) => setForm({ ...form, sslCert: e.target.value })}
            />
            <TextInput
              aria-label="SSL 개인 키 경로"

              placeholder={`/etc/nginx/ssl/${form.domain || 'domain'}/privkey.pem`}
              value={form.sslKey}
              onChange={(e) => setForm({ ...form, sslKey: e.target.value })}
            />
          </div>
        )}
      </div>
    </Dialog>
  );
}
