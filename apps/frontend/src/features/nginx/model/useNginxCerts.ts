import { useCallback, useState } from 'react';
import { useModalStore } from '@/shared/model';
import { nginxService } from '../api/nginx.service';
import { usePollingResource } from '@/shared/model/usePollingResource';

const loadCertificates = (signal: AbortSignal) =>
  nginxService.listCerts(signal);
const loadRenewal = (signal: AbortSignal) =>
  nginxService.getRenewalStatus(signal);

export function useNginxCerts() {
  const certificates = usePollingResource(loadCertificates, null);
  const renewal = usePollingResource(loadRenewal, null);
  const { reload: reloadList } = certificates;
  const { reload: reloadStatus } = renewal;
  const loadCerts = useCallback(() => {
    void reloadList();
    void reloadStatus();
  }, [reloadList, reloadStatus]);
  const [showCertModal, setShowCertModal] = useState(false);
  const [certForm, setCertForm] = useState({
    domain: '',
    email: 'admin@example.com',
    mode: 'webroot',
  });
  const [issuing, setIssuing] = useState(false);

  const { showAlert } = useModalStore();

  const handleIssueCert = async () => {
    if (!certForm.domain || !certForm.email) {
      showAlert('도메인과 이메일을 입력하세요.');
      return;
    }
    setIssuing(true);
    try {
      const data = await nginxService.issueCert(certForm);
      if (data.success) {
        showAlert(`SSL 인증서 발급 성공!\n${data.output}`);
        setShowCertModal(false);
        loadCerts();
      } else {
        showAlert(`인증서 발급 실패:\n${data.output}`);
      }
    } catch (e) {
      showAlert(
        e instanceof Error ? e.message : '인증서 발급 중 오류가 발생했습니다.',
      );
    } finally {
      setIssuing(false);
    }
  };

  const handleRenewAll = async () => {
    setIssuing(true);
    try {
      const data = await nginxService.renewAll();
      if (data.success) {
        showAlert('인증서 갱신 완료');
        loadCerts();
      } else {
        showAlert(`갱신 실패: ${data.output}`);
      }
    } catch {
      showAlert('갱신 중 오류가 발생했습니다.');
    } finally {
      setIssuing(false);
    }
  };

  const openCertModal = (domain = '') => {
    setCertForm({
      domain,
      email: 'admin@example.com',
      mode: 'webroot',
    });
    setShowCertModal(true);
  };

  return {
    certificates,
    renewal,
    showCertModal,
    setShowCertModal,
    certForm,
    setCertForm,
    issuing,
    loadCerts,
    handleIssueCert,
    handleRenewAll,
    openCertModal,
  };
}
