/** A thin horizontal progress bar (0–100). */
export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <span
      className="progress-bar"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-label={label}
    >
      <span className="progress-bar__fill" style={{ width: `${pct}%` }} />
    </span>
  );
}

type RingProps = {
  value: number;
  /** Text in the middle, e.g. `1/2` or `29%`. */
  text: string;
  label: string;
  size?: number;
  tone?: 'on-dark' | 'default';
};

/** A circular progress indicator (0–100). */
export function ProgressRing({ value, text, label, size = 60, tone = 'default' }: RingProps) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={label}
      className={`progress-ring progress-ring--${tone}`}
    >
      <circle className="progress-ring__track" cx="32" cy="32" r={r} fill="none" strokeWidth="6" />
      {pct > 0 && (
        <circle
          className="progress-ring__value"
          cx="32"
          cy="32"
          r={r}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={`${(c * pct) / 100} ${c}`}
          transform="rotate(-90 32 32)"
        />
      )}
      <text x="32" y="38" textAnchor="middle" className="progress-ring__text">
        {text}
      </text>
    </svg>
  );
}
