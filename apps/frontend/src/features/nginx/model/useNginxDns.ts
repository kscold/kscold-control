import { useEffect, useRef, useState } from 'react';
import { usePollingResource } from '@/shared/model/usePollingResource';
import { nginxService } from '../api/nginx.service';
import type { DnsCheckResult } from './nginx.types';

const loadSites = (signal: AbortSignal) => nginxService.verifyAllDns(signal);
const loadAddress = (signal: AbortSignal) => nginxService.getPublicIp(signal);

type Lookup =
  | { state: 'idle' | 'loading' | 'failed' }
  | { state: 'ready'; data: DnsCheckResult };

export function useNginxDns() {
  const sites = usePollingResource(loadSites, null);
  const address = usePollingResource(loadAddress, null);
  const [lookup, setLookup] = useState<Lookup>({ state: 'idle' });
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  function resetLookup() {
    request.current?.abort();
    request.current = null;
    setLookup({ state: 'idle' });
  }

  async function verify(domain: string) {
    if (!domain.trim() || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLookup({ state: 'loading' });
    try {
      const data = await nginxService.verifyDns(
        domain.trim(),
        controller.signal,
      );
      if (!controller.signal.aborted) setLookup({ state: 'ready', data });
    } catch {
      if (!controller.signal.aborted) setLookup({ state: 'failed' });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  return { sites, address, lookup, verify, resetLookup };
}
