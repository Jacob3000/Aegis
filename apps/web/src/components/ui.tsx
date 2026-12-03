import { ReactNode } from 'react';

const TONES = {
  zinc: 'border-zinc-300/70 bg-zinc-100/80 text-zinc-700',
  red: 'border-red-300/60 bg-red-500/10 text-red-700',
  amber: 'border-amber-300/60 bg-amber-500/10 text-amber-800',
  green: 'border-emerald-300/60 bg-emerald-500/10 text-emerald-700',
  blue: 'border-sky-300/60 bg-sky-500/10 text-sky-700',
  purple: 'border-violet-300/60 bg-violet-500/10 text-violet-700',
} as const;

export type Tone = keyof typeof TONES;

const PRIORITY_TONE: Record<string, Tone> = {
  critical: 'red',
  high: 'amber',
  medium: 'blue',
  low: 'zinc',
};

const STATUS_TONE: Record<string, Tone> = {
  active: 'green',
  draft: 'zinc',
  ready: 'blue',
  running: 'amber',
  completed: 'blue',
  archived: 'zinc',
  operational: 'green',
  maintenance: 'amber',
  planned: 'blue',
  decommissioned: 'zinc',
};

export function Badge({ children, tone = 'zinc' }: { children: ReactNode; tone?: Tone }) {
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

export function PriorityBadge({ value }: { value: string }) {
  return <Badge tone={PRIORITY_TONE[value] ?? 'zinc'}>{value}</Badge>;
}

export function StatusBadge({ value }: { value: string }) {
  return <Badge tone={STATUS_TONE[value] ?? 'zinc'}>{value}</Badge>;
}

const EVIDENCE_TONE: Record<string, Tone> = {
  fresh: 'green',
  stale: 'amber',
  missing: 'red',
};

const EVIDENCE_LABEL: Record<string, string> = {
  fresh: 'Fresh evidence',
  stale: 'Stale evidence',
  missing: 'No evidence',
};

export function EvidenceBadge({ status }: { status: string }) {
  return <Badge tone={EVIDENCE_TONE[status] ?? 'zinc'}>{EVIDENCE_LABEL[status] ?? status}</Badge>;
}

export function Card({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`aegis-panel relative overflow-hidden p-5 ${className}`}>
      {children}
    </section>
  );
}

export function CardTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-700">
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 bg-cyan-400/80" />
      {children}
    </h2>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <p
      className="flex items-center gap-2 py-8 font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-500"
      role="status"
    >
      <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" />
      {label}
    </p>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <p
      className="rounded-md border border-red-300/60 bg-red-500/10 px-3 py-2 text-sm text-red-700"
      role="alert"
    >
      {message}
    </p>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="text-sm leading-6 text-zinc-500">{children}</p>;
}
