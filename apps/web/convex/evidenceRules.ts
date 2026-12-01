import { Doc } from './_generated/dataModel';

/**
 * Shared evidence rules (PRD §3.3).
 * Conflict rule: within a window, readings for one channel are grouped by
 * independence group (falling back to provenance source). A conflict is
 * reported when the value ranges of two independent groups do not overlap —
 * disagreement is preserved, never silently overwritten (AEG-REQ-015).
 */

export interface ChannelReading {
  group: string;
  value: number;
  observedAt: number;
}

export function groupOf(provenance: Doc<'observations'>['provenance']): string {
  return provenance.independenceGroup ?? provenance.source;
}

export function detectConflicts(readings: ChannelReading[]): {
  conflict: boolean;
  groups: { group: string; latestValue: number; latestAt: number }[];
} {
  const byGroup = new Map<string, ChannelReading[]>();
  for (const reading of readings) {
    const bucket = byGroup.get(reading.group) ?? [];
    bucket.push(reading);
    byGroup.set(reading.group, bucket);
  }
  const groups = [...byGroup.entries()].map(([group, list]) => {
    const latest = list.reduce((a, b) => (b.observedAt > a.observedAt ? b : a));
    return { group, latestValue: latest.value, latestAt: latest.observedAt };
  });
  if (groups.length < 2) return { conflict: false, groups };

  const ranges = [...byGroup.values()].map((list) => {
    const values = list.map((r) => r.value);
    return { min: Math.min(...values), max: Math.max(...values) };
  });
  let conflict = false;
  for (let i = 0; i < ranges.length && !conflict; i++) {
    for (let j = i + 1; j < ranges.length; j++) {
      const a = ranges[i];
      const b = ranges[j];
      if (a.max < b.min || b.max < a.min) {
        conflict = true;
        break;
      }
    }
  }
  return { conflict, groups };
}

/**
 * AEG-REQ-012: evidence classes shown to the user. Derived from provenance
 * source type only — GroundTruth is research material and is never surfaced
 * as operational evidence (AEG-ACC-008); the schema has no GroundTruth
 * provenance value, and this mapping stays closed.
 */
export type EvidenceKind = 'telemetry' | 'inspection' | 'historical' | 'derived' | 'simulation';

const KIND_BY_SOURCE_TYPE: Record<Doc<'observations'>['provenance']['sourceType'], EvidenceKind> = {
  OnlineSensor: 'telemetry',
  Inspection: 'inspection',
  ManualRecord: 'historical',
  Derived: 'derived',
  Simulation: 'simulation',
};

export function kindOf(sourceType: Doc<'observations'>['provenance']['sourceType']): EvidenceKind {
  return KIND_BY_SOURCE_TYPE[sourceType];
}
