import { useState } from 'react';
import { usePollingResource } from '@/shared/model/usePollingResource';
import { nginxService } from '../api/nginx.service';

async function loadTargets(signal: AbortSignal) {
  const groups = await nginxService.getUpstreams(signal);
  return groups.flatMap((group) => group.upstreams);
}

export function useNginxUpstreams() {
  const { data, loading, failed, reload } = usePollingResource(
    loadTargets,
    null,
  );
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const matches = (data ?? []).filter(
    ({ label, value }) =>
      label.toLowerCase().includes(query) ||
      value.toLowerCase().includes(query),
  );
  return {
    loading,
    failed,
    reload,
    total: data?.length,
    search,
    setSearch,
    matches,
  };
}
