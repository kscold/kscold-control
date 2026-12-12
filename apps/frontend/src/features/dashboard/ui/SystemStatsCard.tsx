import { Container, Cpu, Activity } from 'lucide-react';
import {
  getCpuProgressTone,
  getMemoryProgressTone,
} from '../lib/dashboard.colors';
import type { LiveStats } from '../model/dashboard.types';
import { formatBytes } from '@/shared/lib';
import { usePermissions } from '@/shared/model';
import { PERMISSIONS } from '@/shared/config/permissions';
import { MetricCard } from './MetricCard';

interface SystemStatsCardProps {
  containerCount: number | null;
  runningCount: number | null;
  liveStats: LiveStats | null;
  liveFailed: boolean;
  containersFailed: boolean;
}

export function SystemStatsCard({
  containerCount,
  runningCount,
  liveStats,
  liveFailed,
  containersFailed,
}: SystemStatsCardProps) {
  const cpu = liveStats?.cpu;
  const memory = liveStats?.memory;
  const cpuTone = cpu && getCpuProgressTone(cpu.usage);
  const memoryTone = memory && getMemoryProgressTone(memory.usedPercent);
  const placeholder = liveFailed ? '조회 실패' : '확인 중';
  const { hasPermission } = usePermissions();
  const notRunning =
    containerCount !== null && runningCount !== null
      ? containerCount - runningCount
      : 0;
  const inspectOthers = !containersFailed && notRunning > 0;
  const summary =
    containerCount !== null && runningCount !== null
      ? `전체 컨테이너 ${containerCount}개, 실행 ${runningCount}개. `
      : '';

  return (
    <div className="mb-4 grid grid-cols-3 gap-2 sm:mb-5 sm:gap-4">
      <MetricCard
        icon={<Container size={17} className="text-blue-400" />}
        label="컨테이너"
        link={
          hasPermission(PERMISSIONS.DOCKER_READ)
            ? inspectOthers
              ? {
                  to: '/docker?status=not-running',
                  label: summary + '실행 중이 아닌 컨테이너 보기',
                }
              : { to: '/docker', label: summary + '컨테이너 목록 보기' }
            : undefined
        }
        value={containerCount ?? '-'}
        footer={
          runningCount !== null ? (
            <>
              <span>실행 {runningCount}개</span>
              {notRunning > 0 && (
                <span className="text-amber-300">그 외 {notRunning}개</span>
              )}
            </>
          ) : containersFailed ? (
            '조회 실패'
          ) : (
            '확인 중'
          )
        }
        progress={
          containerCount && runningCount !== null
            ? {
                value: (runningCount / containerCount) * 100,
                colorClassName: 'bg-blue-400',
              }
            : undefined
        }
      />
      <MetricCard
        icon={<Cpu size={17} className={cpuTone?.iconClassName} />}
        label="CPU"
        value={cpu ? `${cpu.usage.toFixed(1)}%` : '-'}
        footer={cpu ? `${cpu.count}코어` : placeholder}
        progress={
          cpu &&
          cpuTone && { value: cpu.usage, colorClassName: cpuTone.barClassName }
        }
      />
      <MetricCard
        icon={<Activity size={17} className={memoryTone?.iconClassName} />}
        label="메모리"
        value={memory ? `${memory.usedPercent.toFixed(1)}%` : '-'}
        footer={
          memory ? (
            <>
              <span>{formatBytes(memory.used)}</span>
              <span>/ {formatBytes(memory.total)}</span>
            </>
          ) : (
            placeholder
          )
        }
        progress={
          memory &&
          memoryTone && {
            value: memory.usedPercent,
            colorClassName: memoryTone.barClassName,
          }
        }
      />
    </div>
  );
}
