export function ControlMark({
  size,
  intro = false,
}: {
  size: number;
  intro?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={intro ? 'control-intro' : undefined}
    >
      {intro ? (
        <>
          <use href="/favicon.svg?v=2#rim" />
          <use href="/favicon.svg?v=2#initial" />
          <use href="/favicon.svg?v=2#crystal" />
        </>
      ) : (
        <use href="/favicon.svg?v=2#mark" />
      )}
    </svg>
  );
}
