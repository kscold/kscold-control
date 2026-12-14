import { useState } from 'react';
import { TextInput } from '@/shared/ui/FormControls';
import { useAuth, type LoginStep } from '../model/useAuth';
import { AuthCard, AuthStepHeading } from './AuthCard';
import { LOGIN_PRIMARY_BUTTON_CLASS } from './login.styles';
import { MfaChallenge } from './MfaChallenge';
import { MfaEnrollmentStep } from './MfaEnrollmentStep';
import { RecoveryCodesPanel } from './RecoveryCodesPanel';

function RecoveryCodesStep({
  codes,
  onContinue,
}: {
  codes: string[];
  onContinue: () => void;
}) {
  const [saved, setSaved] = useState(false);
  return (
    <>
      <AuthStepHeading
        title="복구 코드 저장"
        description="2단계 인증을 켰습니다. 인증 앱을 잃어버리면 이 코드로 로그인합니다."
      />
      <RecoveryCodesPanel
        codes={codes}
        saved={saved}
        onSavedChange={setSaved}
      />
      <button
        type="button"
        disabled={!saved}
        onClick={onContinue}
        className={`mt-5 ${LOGIN_PRIMARY_BUTTON_CLASS}`}
      >
        계속
      </button>
    </>
  );
}

/**
 * 입력 검증과 에러 처리를 포함한 로그인 폼 UI
 */
export function LoginForm() {
  const {
    mode,
    email,
    password,
    confirmPassword,
    error,
    isLoading,
    registrationEnabled,
    setEmail,
    setPassword,
    setConfirmPassword,
    changeMode,
    handleSubmit,
    step,
    handleVerified,
    handleEnrolled,
    handleChallengeExpired,
    returnToCredentials,
    enterConsole,
  } = useAuth();

  const renderMfaStep = (
    current: Exclude<LoginStep, { kind: 'credentials' }>,
  ) => {
    switch (current.kind) {
      case 'mfa':
        return (
          <MfaChallenge
            challenge={current.challenge}
            onVerified={handleVerified}
            onExpired={handleChallengeExpired}
            onBack={returnToCredentials}
          />
        );
      case 'enroll':
        return (
          <MfaEnrollmentStep
            challenge={current.challenge}
            enrollment={current.enrollment}
            onEnrolled={handleEnrolled}
            onExpired={handleChallengeExpired}
            onBack={returnToCredentials}
          />
        );
      case 'recovery-codes':
        return (
          <RecoveryCodesStep codes={current.codes} onContinue={enterConsole} />
        );
    }
  };

  if (step.kind !== 'credentials') {
    return <AuthCard>{renderMfaStep(step)}</AuthCard>;
  }

  return (
    <AuthCard brandInHeading={mode === 'login'}>
      <h1 className="text-center text-2xl font-bold">
        {mode === 'login' ? 'kscold-control' : '개발자 접근 요청'}
      </h1>
      <p className="auth-description mb-6 mt-2 text-center text-sm leading-6">
        {mode === 'login'
          ? '운영 인프라와 배포 키를 안전하게 관리합니다.'
          : '가입 후 관리자의 승인이 완료되면 허용된 화면만 열립니다.'}
      </p>

      {registrationEnabled && (
        <div className="auth-modes mb-5 grid grid-cols-2">
          <button
            type="button"
            onClick={() => changeMode('login')}
            aria-pressed={mode === 'login'}
            className="min-h-11 rounded-md px-2 text-sm"
          >
            로그인
          </button>
          <button
            type="button"
            onClick={() => changeMode('register')}
            aria-pressed={mode === 'register'}
            className="min-h-11 rounded-md px-2 text-sm"
          >
            회원가입 요청
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="auth-error motion-safe:animate-in fade-in slide-in-from-top-1 duration-150 mb-4 rounded-lg border px-3 py-2.5 text-sm"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="form-label">
            이메일
          </label>
          <TextInput
            id="login-email"
            name="email"
            autoComplete="username"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="developer@example.com"
            required
          />
        </div>

        <div>
          <label htmlFor="login-password" className="form-label">
            비밀번호
          </label>
          <TextInput
            id="login-password"
            name="password"
            autoComplete={
              mode === 'login' ? 'current-password' : 'new-password'
            }
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={mode === 'register' ? 8 : undefined}
            placeholder="8자 이상 비밀번호"
            required
          />
        </div>

        {mode === 'register' && (
          <div>
            <label htmlFor="login-confirm" className="form-label">
              비밀번호 확인
            </label>
            <TextInput
              id="login-confirm"
              name="confirmPassword"
              autoComplete="new-password"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              minLength={8}
              placeholder="비밀번호를 다시 입력하세요"
              required
            />
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className={LOGIN_PRIMARY_BUTTON_CLASS}
          aria-busy={isLoading}
        >
          {isLoading
            ? '처리 중...'
            : mode === 'login'
              ? '로그인'
              : '가입하고 승인 대기'}
        </button>
      </form>
    </AuthCard>
  );
}
