import type { ReactNode } from 'react';

export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="auth-shell">
      <div className="auth-panel">
        <div className="mx-auto mb-5 size-14">
          <img
            src="/favicon.svg"
            alt="kscold-control"
            width={56}
            height={56}
            className="h-full w-full"
          />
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
