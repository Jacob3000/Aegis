import { ReactNode } from 'react';

const TONES = {
  zinc: 'border-zinc-300 bg-zinc-100 text-zinc-700',
  red: 'border-red-200 bg-red-50 text-red-700',
  amber: 'border-amber-200 bg-amber-50 text-amber-800',
  green: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  blue: 'border-sky-200 bg-sky-50 text-sky-700',
  purple: 'border-violet-200 bg-violet-50 text-violet-700',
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
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${TONES[tone]}`}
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
    <section className={`rounded-lg border border-zinc-200 bg-white p-5 shadow-sm ${className}`}>
      {children}
    </section>
  );
}

export function CardTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-sm font-semibold tracking-wide text-zinc-900">{children}</h2>;
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <p className="py-8 text-sm text-zinc-500" role="status">
      {label}
    </p>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
      {message}
    </p>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="text-sm text-zinc-500">{children}</p>;
}
