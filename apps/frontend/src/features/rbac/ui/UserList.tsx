import { SelectField, TextInput } from '@/shared/ui/FormControls';
import { useState } from 'react';
import {
  DatabaseBackup,
  Users,
  Edit2,
  Eye,
  Key,
  KeyRound,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {
  BackupAccessTarget,
  KeyManagementAccessTarget,
  User,
} from '@/entities/user';
import { PERMISSIONS } from '@/shared/config/permissions';
import { ROLES } from '@/shared/config/roles';
import { TargetScopeSection } from './TargetScopeSection';

interface UserListProps {
  users: User[];
  onAssignRoles: (user: User) => void;
  onUpdatePassword: (userId: string, password: string) => Promise<boolean>;
  onDelete: (userId: string, email: string) => void;
  onResetTerminalLimit: (userId: string) => void;
  onUpdateTerminalLimit: (userId: string, limit: number) => Promise<boolean>;
  onCreateUser: () => void;
  onApproveKeyManager: (userId: string) => Promise<boolean>;
  keyManagementTargets: KeyManagementAccessTarget[];
  keyManagementAssignments: Record<string, string[]>;
  onUpdateKeyManagementTargets: (
    userId: string,
    targetIds: string[],
  ) => Promise<boolean>;
  backupTargets: BackupAccessTarget[];
  backupAssignments: Record<string, string[]>;
  onUpdateBackupTargets: (
    userId: string,
    targetIds: string[],
  ) => Promise<boolean>;
  onPreviewUser: (user: User) => void;
}

const getRoleBadgeColor = (roleName: string) => {
  switch (roleName) {
    // admin 은 백엔드에서 super_admin 과 동일한 전역 권한을 가지므로 같은 색으로 표시한다
    case ROLES.ADMIN:
    case ROLES.SUPER_ADMIN:
      return 'bg-purple-600';
    case ROLES.OPERATOR:
      return 'bg-blue-600';
    case ROLES.READ_ONLY:
      return 'bg-gray-600';
    case ROLES.TERMINAL_ONLY:
      return 'bg-green-600';
    case ROLES.PENDING_APPROVAL:
      return 'bg-amber-600';
    case ROLES.KEY_MANAGER:
      return 'bg-cyan-700';
    default:
      return 'bg-gray-500';
  }
};

/**
 * 사용자 목록을 인라인 편집 기능과 함께 보여준다
 */
export function UserList({
  users,
  onAssignRoles,
  onUpdatePassword,
  onDelete,
  onResetTerminalLimit,
  onUpdateTerminalLimit,
  onCreateUser,
  onApproveKeyManager,
  keyManagementTargets,
  keyManagementAssignments,
  onUpdateKeyManagementTargets,
  backupTargets,
  backupAssignments,
  onUpdateBackupTargets,
  onPreviewUser,
}: UserListProps) {
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editPassword, setEditPassword] = useState('');
  const [editingTerminalLimitId, setEditingTerminalLimitId] = useState<
    string | null
  >(null);
  const [editTerminalLimit, setEditTerminalLimit] = useState<number>(10);

  const handleSavePassword = async (userId: string) => {
    const success = await onUpdatePassword(userId, editPassword);
    if (success) {
      setEditingUserId(null);
      setEditPassword('');
    }
  };

  const handleSaveTerminalLimit = async (userId: string) => {
    const success = await onUpdateTerminalLimit(userId, editTerminalLimit);
    if (success) {
      setEditingTerminalLimitId(null);
    }
  };

  return (
    <div className="bg-gray-800 rounded-lg p-3 sm:p-4 border border-gray-700">
      <div className="flex items-center justify-between mb-3 sm:mb-4">
        <h2 className="text-base sm:text-lg font-semibold text-white flex items-center gap-2">
          <Users size={18} className="sm:w-5 sm:h-5" />
          사용자 (Users)
        </h2>
        <button
          onClick={onCreateUser}
          className="px-2.5 sm:px-3 py-1.5 bg-blue-600 text-white text-xs sm:text-sm rounded hover:bg-blue-700"
        >
          + 생성
        </button>
      </div>
      <div className="space-y-2 sm:space-y-3">
        {users.map((user) => {
          const isPending = user.roles.some(
            (role) => role.name === ROLES.PENDING_APPROVAL,
          );
          const terminalLimit = user.terminalCommandLimit ?? -1;
          const isGlobalAdmin = user.roles.some(
            (role) =>
              role.name === ROLES.ADMIN || role.name === ROLES.SUPER_ADMIN,
          );
          const isKeyManager = user.roles.some(
            (role) => role.name === ROLES.KEY_MANAGER,
          );
          const assignedTargetIds = isGlobalAdmin
            ? keyManagementTargets.map((target) => target.id)
            : (keyManagementAssignments[user.id] ?? []);
          // 백업은 조회 권한이 있는 사용자에게만 범위를 정한다. 관리 권한이 있으면 전체를 본다.
          const rolePermissions = new Set(
            user.roles.flatMap((role) =>
              (role.permissions ?? []).map((permission) => permission.name),
            ),
          );
          const seesAllBackups =
            isGlobalAdmin || rolePermissions.has(PERMISSIONS.BACKUP_MANAGE);
          const canReadBackups =
            seesAllBackups || rolePermissions.has(PERMISSIONS.BACKUP_READ);
          const assignedBackupIds = seesAllBackups
            ? backupTargets.map((target) => target.id)
            : (backupAssignments[user.id] ?? []);
          return (
            <div
              key={user.id}
              className={`p-2.5 sm:p-3 rounded border ${
                isPending
                  ? 'border-amber-500/60 bg-amber-950/20'
                  : 'border-gray-600 bg-gray-900/40'
              }`}
            >
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1 min-w-0">
                  <h3 className="text-white font-medium text-sm sm:text-base truncate">
                    {user.email}
                  </h3>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {user.roles.length > 0 ? (
                      user.roles.map((role) => (
                        <span
                          key={role.id}
                          className={`px-2 py-1 text-xs ${getRoleBadgeColor(role.name)} text-white rounded`}
                        >
                          {role.name}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-gray-500">역할 없음</span>
                    )}
                  </div>
                  <div className="mt-2 space-y-1">
                    {editingTerminalLimitId === user.id ? (
                      <div className="mt-2 grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                        <SelectField
                          value={editTerminalLimit}
                          onChange={(e) =>
                            setEditTerminalLimit(parseInt(e.target.value))
                          }
                          className="col-span-2 sm:col-span-1"
                          aria-label="터미널 사용 한도"
                        >
                          <option value="0">차단 (0회)</option>
                          <option value="-1">무제한</option>
                          <option value="5">5회</option>
                          <option value="10">10회</option>
                          <option value="20">20회</option>
                          <option value="50">50회</option>
                          <option value="100">100회</option>
                        </SelectField>
                        <button
                          onClick={() => handleSaveTerminalLimit(user.id)}
                          className="min-h-11 rounded-lg bg-emerald-700 px-3 text-sm text-white hover:bg-emerald-800"
                        >
                          저장
                        </button>
                        <button
                          onClick={() => setEditingTerminalLimitId(null)}
                          className="min-h-11 rounded-lg bg-gray-700 px-3 text-sm text-white hover:bg-gray-600"
                        >
                          취소
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-gray-400">
                          터미널:{' '}
                          {terminalLimit === 0
                            ? '차단'
                            : `${user.terminalCommandCount || 0}/${
                                terminalLimit === -1
                                  ? '무제한'
                                  : `${terminalLimit}회`
                              }`}
                        </span>
                        {terminalLimit > 0 && (
                          <button
                            onClick={() => onResetTerminalLimit(user.id)}
                            className="px-2 py-0.5 text-xs bg-blue-600 text-white rounded hover:bg-blue-700"
                          >
                            리셋
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setEditingTerminalLimitId(user.id);
                            setEditTerminalLimit(
                              user.terminalCommandLimit ?? -1,
                            );
                          }}
                          className="px-2 py-0.5 text-xs bg-purple-600 text-white rounded hover:bg-purple-700"
                          title="제한 변경"
                        >
                          제한 변경
                        </button>
                      </div>
                    )}
                  </div>
                  {(isGlobalAdmin || isKeyManager) && (
                    <TargetScopeSection
                      tone="cyan"
                      icon={KeyRound}
                      title="운영 키 범위"
                      items={keyManagementTargets.map((target) => ({
                        id: target.id,
                        label: target.displayName,
                        hint: target.environment,
                      }))}
                      assignedIds={assignedTargetIds}
                      fullAccessLabel={
                        isGlobalAdmin ? '관리자 전체 접근' : undefined
                      }
                      emptyLabel="배정된 운영 키 대상 없음"
                      editLabel="범위 변경"
                      saveLabel="범위 저장"
                      onSave={(ids) =>
                        onUpdateKeyManagementTargets(user.id, ids)
                      }
                    />
                  )}
                  {canReadBackups && (
                    <TargetScopeSection
                      tone="teal"
                      icon={DatabaseBackup}
                      title="백업 열람 범위"
                      items={backupTargets.map((target) => ({
                        id: target.id,
                        label: target.name,
                      }))}
                      assignedIds={assignedBackupIds}
                      fullAccessLabel={
                        seesAllBackups ? '관리자 전체 열람' : undefined
                      }
                      emptyLabel="볼 수 있는 백업 대상 없음"
                      editLabel="열람 범위 변경"
                      saveLabel="열람 범위 저장"
                      onSave={(ids) => onUpdateBackupTargets(user.id, ids)}
                    />
                  )}
                  {editingUserId === user.id && (
                    <div className="mt-2 grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                      <TextInput
                        type="password"
                        placeholder="새 비밀번호"
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        className="col-span-2 sm:col-span-1"
                        aria-label="새 비밀번호"
                      />
                      <button
                        onClick={() => handleSavePassword(user.id)}
                        className="min-h-11 rounded-lg bg-emerald-700 px-3 text-sm text-white hover:bg-emerald-800"
                      >
                        저장
                      </button>
                      <button
                        onClick={() => {
                          setEditingUserId(null);
                          setEditPassword('');
                        }}
                        className="min-h-11 rounded-lg bg-gray-700 px-3 text-sm text-white hover:bg-gray-600"
                      >
                        취소
                      </button>
                    </div>
                  )}
                  {isPending && (
                    <button
                      type="button"
                      onClick={() => void onApproveKeyManager(user.id)}
                      className="mt-3 inline-flex items-center gap-2 rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
                    >
                      <UserCheck size={15} /> 대시보드 + 운영 키 관리자 승인
                    </button>
                  )}
                  {!isGlobalAdmin && (
                    <button
                      type="button"
                      onClick={() => onPreviewUser(user)}
                      className="mt-3 inline-flex items-center gap-2 rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-400/20"
                      title="이 사용자의 권한으로 보이는 화면을 읽기 전용으로 확인"
                    >
                      <Eye size={15} /> QA 화면 보기
                    </button>
                  )}
                </div>
                <div className="flex gap-1 ml-2">
                  <button
                    onClick={() => onAssignRoles(user)}
                    className="p-2 text-blue-400 hover:text-blue-300"
                    title="역할 수정"
                  >
                    <Edit2 size={16} />
                  </button>
                  <button
                    onClick={() => setEditingUserId(user.id)}
                    className="p-2 text-yellow-400 hover:text-yellow-300"
                    title="비밀번호 변경"
                  >
                    <Key size={16} />
                  </button>
                  <button
                    onClick={() => onDelete(user.id, user.email)}
                    className="p-2 text-red-400 hover:text-red-300"
                    title="사용자 삭제"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
