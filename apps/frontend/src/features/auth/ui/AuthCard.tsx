import type { ReactNode } from 'react';
import { ControlMark } from '@/shared/ui/ControlMark';

export function AuthCard({
  children,
  brandInHeading = false,
}: {
  children: ReactNode;
  brandInHeading?: boolean;
}) {
  return (
    <div className="auth-shell">
      <div className="auth-panel">
        <div
          className="mx-auto mb-5 size-14"
          role="img"
          aria-label="kscold-control"
          aria-hidden={brandInHeading}
        >
          <ControlMark size={56} intro />
        </div>
        {children}
      </div>
    </div>
  );
}

export function AuthStepHeading({
  title,
  description,
}: {
  title: string;
  description: ReactNode;
}) {
  return (
    <>
      <h1 className="text-center text-2xl font-bold text-white">{title}</h1>
      <p className="mb-6 mt-2 break-keep text-center text-sm leading-6 text-slate-400">
        {description}
      </p>
    </>
  );
}
