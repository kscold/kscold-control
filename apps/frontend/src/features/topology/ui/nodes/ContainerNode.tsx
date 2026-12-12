import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import { Cpu, Database } from 'lucide-react';
import {
  containerState,
  containerStateLabel,
  type ContainerNodeData,
  type Pm2Process,
  type SystemService,
} from '@/entities/container';
import { processDot } from '../../lib/topology.utils';
import { formatBytes, formatUptime } from '@/shared/lib';

export const ContainerNode = memo(function ContainerNode({
  data: d,
}: {
  data: ContainerNodeData;
}) {
  const state = d.isLocal ? null : containerState(d.status);
  const meta = d.meta;
  const processes = d.processes || { pm2: [], services: [] };

  const pm2List: Pm2Process[] = processes.pm2;
  const supervisorList = processes.supervisor ?? [];
  const runtimeServices: SystemService[] =
    processes.services.length > 0
      ? processes.services
      : meta.knownServices.map((s) => ({ ...s }));

  return (
    <div
      className={`bg-gray-900 border-2 rounded-xl shadow-lg flex flex-col min-w-[220px] max-w-[260px] ${meta.color} ${meta.shadowColor}`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!bg-green-500 !w-2.5 !h-2.5"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        className="!bg-green-500 !w-2.5 !h-2.5"
      />

      {/* 헤더 */}
      <div
        className={`${meta.headerBg} rounded-t-xl px-3 py-2 flex items-center gap-2`}
      >
        <div className="min-w-0 flex-1">
          <p className="text-white font-bold text-xs truncate" title={d.label}>
            {d.label}
          </p>
          {meta.label && meta.label !== d.label && (
            <p className="text-[9px] text-gray-400 truncate">{meta.label}</p>
          )}
        </div>
        <span
          className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${
            !state
              ? 'bg-sky-950 text-sky-200'
              : state === 'running'
                ? 'bg-emerald-950 text-emerald-300'
                : state === 'stopped'
                  ? 'bg-gray-700 text-gray-200'
                  : state === 'failed'
                    ? 'bg-rose-950 text-rose-300'
                    : 'bg-amber-950 text-amber-200'
          }`}
        >
          {state ? containerStateLabel(state) : '로컬 서비스'}
        </span>
      </div>

      {/* 이미지 */}
      <div className="px-3 pt-2 pb-1">
        <p
          className="truncate font-mono text-[10px] text-gray-400"
          title={d.image}
        >
          {d.image}
        </p>
      </div>

      {/* 기술 스택 배지 */}
      {meta.stacks.length > 0 && (
        <div className="px-3 pb-2 flex flex-wrap gap-1">
          {meta.stacks.map((s, i) => (
            <span
              key={i}
              className={`text-[9px] px-1.5 py-0.5 rounded font-medium ${s.color}`}
            >
              {s.name}
              {s.badge && <span className="opacity-60 ml-1">{s.badge}</span>}
            </span>
          ))}
        </div>
      )}

      {d.domains && d.domains.length > 0 && (
        <div className="px-3 py-1.5 border-t border-gray-800">
          <p className="text-[8px] text-amber-400 uppercase tracking-wider mb-1">
            Domains
          </p>
          <div className="flex flex-wrap gap-1">
            {d.domains.map((domain) => (
              <span
                key={domain}
                className="min-w-0 rounded bg-amber-950 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 [overflow-wrap:anywhere]"
              >
                {domain}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 포트 매핑 */}
      {d.ports && Object.keys(d.ports).length > 0 && (
        <div className="px-3 py-1.5 border-t border-gray-800">
          <p className="mb-1 text-[10px] uppercase text-gray-400">Ports</p>
          <div className="flex flex-wrap gap-1">
            {Object.entries(d.ports).map(([internal, external]) => (
              <span
                key={internal}
                className="rounded bg-gray-800 px-1.5 py-0.5 font-mono text-[10px] text-gray-300"
              >
                {String(external)}→{internal}
              </span>
            ))}
          </div>
        </div>
      )}

      {d.gateway && (
        <div className="px-3 py-1.5 border-t border-gray-800">
          <p className="mb-1 text-[10px] uppercase text-cyan-400">
            Web Gateway
          </p>
          <div className="rounded-lg border border-cyan-900/70 bg-cyan-950/40 px-2 py-1.5">
            <p className="text-[10px] font-medium text-cyan-200">
              {d.gateway.label}
            </p>
            <div className="mt-1 space-y-0.5">
              {d.gateway.details.map((detail) => (
                <p
                  key={detail}
                  className="text-[9px] leading-4 text-cyan-100/80"
                >
                  {detail}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PM2 프로세스 */}
      {pm2List.length > 0 && (
        <div className="px-3 py-1.5 border-t border-gray-800">
          <div className="flex items-center gap-1 mb-1.5">
            <Cpu size={9} className="text-indigo-400" />
            <p className="text-[8px] text-indigo-400 uppercase tracking-wider">
              PM2 Processes
            </p>
          </div>
          {pm2List.map((p, i) => (
            <div key={i} className="flex items-center gap-1.5 mb-1 last:mb-0">
              <span
                className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${processDot(p.status)}`}
              />
              <span className="text-[10px] text-gray-200 font-mono truncate flex-1">
                {p.name}
              </span>
              <div className="flex gap-1 text-[8px] text-gray-500 flex-shrink-0">
                {p.cpu > 0 && <span>{p.cpu.toFixed(0)}%</span>}
                {p.memory > 0 && <span>{formatBytes(p.memory)}</span>}
                {p.restarts > 0 && (
                  <span className="text-yellow-600">↺{p.restarts}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {supervisorList.length > 0 && (
        <div className="px-3 py-1.5 border-t border-gray-800">
          <div className="flex items-center gap-1 mb-1.5">
            <Cpu size={9} className="text-indigo-400" />
            <p className="text-[8px] text-indigo-400 uppercase tracking-wider">
              Supervisor Processes
            </p>
          </div>
          {supervisorList.map((process) => (
            <div key={process.name} className="mb-1.5 last:mb-0">
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${processDot(process.status)}`}
                />
                <span className="text-[10px] text-gray-200 font-mono truncate flex-1">
                  {process.name}
                </span>
                <span className="text-[8px] text-gray-400">
                  {process.status}
                </span>
              </div>
              <div className="ml-3 flex gap-2 text-[8px] text-gray-500 font-mono">
                <span>PID {process.pid ?? '—'}</span>
                <span>
                  가동{' '}
                  {process.uptimeSeconds === null
                    ? '—'
                    : process.uptimeSeconds < 60
                      ? `${process.uptimeSeconds}s`
                      : formatUptime(process.uptimeSeconds)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 시스템 서비스 */}
      {runtimeServices.length > 0 && (
        <div className="px-3 py-1.5 border-t border-gray-800">
          <div className="flex items-center gap-1 mb-1.5">
            <Database size={9} className="text-sky-400" />
            <p className="text-[8px] text-sky-400 uppercase tracking-wider">
              Services
            </p>
          </div>
          {runtimeServices.map((s, i) => (
            <div key={i} className="flex items-center gap-1.5 mb-1 last:mb-0">
              <span className="text-[11px] leading-none">{s.icon}</span>
              <span className="text-[10px] text-gray-300 flex-1">{s.name}</span>
              <span className="text-[9px] text-gray-500 font-mono flex-shrink-0">
                :{s.port}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
