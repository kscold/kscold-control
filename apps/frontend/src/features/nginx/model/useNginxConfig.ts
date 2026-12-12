import { useState } from 'react';
import { useModalStore } from '@/shared/model';
import { nginxService } from '../api/nginx.service';
import type { NginxCommandResult } from './nginx.types';

type TestState =
  | { status: 'idle' | 'testing' | 'unavailable' }
  | { status: 'complete'; result: NginxCommandResult };

export function useNginxConfig() {
  const [test, setTest] = useState<TestState>({ status: 'idle' });
  const [reloading, setReloading] = useState(false);
  const { showAlert } = useModalStore();

  const handleTest = async () => {
    setTest({ status: 'testing' });
    try {
      const result = await nginxService.testConfig();
      setTest({ status: 'complete', result });
    } catch {
      setTest({ status: 'unavailable' });
    }
  };

  const handleReload = async () => {
    setReloading(true);
    try {
      const data = await nginxService.reloadNginx();
      showAlert(
        data.success ? '리로드 요청 성공' : `리로드 실패: ${data.output}`,
      );
    } catch {
      showAlert('리로드 요청 결과를 확인하지 못했습니다.');
    } finally {
      setReloading(false);
    }
  };

  return {
    test,
    clearTest: () => setTest({ status: 'idle' }),
    reloading,
    handleTest,
    handleReload,
  };
}
