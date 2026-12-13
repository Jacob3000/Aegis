/**
 * Stage 4A ingestion validation (DOMAIN_MODEL.md §3).
 * Schema validators cover shape; these rules cover the invariants:
 * units (§3.2), no missing-value coercion (§3.11), confidence bounds.
 */

export const KNOWN_UNITS = [
  '%',
  '°C',
  'mm/s',
  'RPM',
  'MPa',
  'kW',
  'wear_index',
  'mm',
  'bar',
  'Hz',
  'V',
  'A',
  'kWh',
  'h',
  'days',
  'ppm',
  'm/s^2',
  // Operational SCADA units (Hill of Towie import). Legitimate channel units,
  // so governed ingestion can load them without weakening the allow-list.
  'm/s',
  'deg',
  'kVar',
  'kVarh',
  'MW',
  'MWh',
  'MVar',
  'kV',
  's',
  'unitless',
] as const;

const KNOWN_UNIT_SET: ReadonlySet<string> = new Set(KNOWN_UNITS);

export function requireKnownUnit(unit: string): void {
  if (!KNOWN_UNIT_SET.has(unit)) {
    throw new Error(`Unknown unit "${unit}". Add it to KNOWN_UNITS if it is a legitimate channel unit.`);
  }
}

export function requireFiniteNumber(value: number, name: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${name} must be a finite number`);
  }
}

export function requirePositiveTimestamp(value: number, name: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive Unix millisecond timestamp`);
  }
}

export function requireConfidence01(value: number, name = 'confidence'): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error(`${name} must be between 0 and 1`);
  }
}

export function requireNonNegative(value: number, name: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a non-negative number`);
  }
}

export function requireNonEmptyString(value: string, name: string, maxLength = 500): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${name} must be a non-empty string`);
  }
  if (value.length > maxLength) {
    throw new Error(`${name} must be at most ${maxLength} characters`);
  }
}

export function requireUnitValuePair(value: number | null, unit: string, quality: string): void {
  requireKnownUnit(unit);
  if (value === null) {
    if (quality !== 'unavailable') {
      throw new Error('A null value is only permitted when quality is "unavailable" (invariant §3.11: missing values are not converted to defaults)');
    }
    return;
  }
  requireFiniteNumber(value, 'value');
}
