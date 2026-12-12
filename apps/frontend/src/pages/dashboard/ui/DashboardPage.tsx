import { DashboardOverview } from '@/features/dashboard';
import { UptimeSummaryCard } from '@/features/uptime';
import { PERMISSIONS } from '@/shared/config/permissions';
import { usePermissions } from '@/shared/model';

export function DashboardPage() {
  const { hasPermission } = usePermissions();
  return (
    <DashboardOverview
      summary={hasPermission(PERMISSIONS.SYSTEM_READ) && <UptimeSummaryCard />}
    />
  );
}
