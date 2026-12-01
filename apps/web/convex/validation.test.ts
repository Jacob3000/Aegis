import { describe, it, expect } from 'vitest';
import {
  KNOWN_UNITS,
  requireKnownUnit,
  requireFiniteNumber,
  requirePositiveTimestamp,
  requireConfidence01,
  requireNonNegative,
  requireNonEmptyString,
  requireUnitValuePair,
} from './validation';

describe('ingestion validation', () => {
  it('accepts every known channel unit', () => {
    for (const unit of KNOWN_UNITS) {
      expect(() => requireKnownUnit(unit)).not.toThrow();
    }
  });

  it('rejects unknown units', () => {
    expect(() => requireKnownUnit('furlongs')).toThrowError(/Unknown unit/);
    expect(() => requireKnownUnit('')).toThrowError(/Unknown unit/);
  });

  it('requires finite numbers', () => {
    expect(() => requireFiniteNumber(42.5, 'value')).not.toThrow();
    expect(() => requireFiniteNumber(NaN, 'value')).toThrowError(/finite/);
    expect(() => requireFiniteNumber(Infinity, 'value')).toThrowError(/finite/);
  });

  it('requires positive timestamps', () => {
    expect(() => requirePositiveTimestamp(1_700_000_000_000, 'observedAt')).not.toThrow();
    expect(() => requirePositiveTimestamp(0, 'observedAt')).toThrowError(/positive/);
    expect(() => requirePositiveTimestamp(-5, 'observedAt')).toThrowError(/positive/);
  });

  it('bounds confidence to [0, 1]', () => {
    expect(() => requireConfidence01(0)).not.toThrow();
    expect(() => requireConfidence01(0.5)).not.toThrow();
    expect(() => requireConfidence01(1)).not.toThrow();
    expect(() => requireConfidence01(1.5)).toThrowError(/between 0 and 1/);
    expect(() => requireConfidence01(-0.1)).toThrowError(/between 0 and 1/);
  });

  it('requires non-negative numbers where defined', () => {
    expect(() => requireNonNegative(0, 'uncertainty')).not.toThrow();
    expect(() => requireNonNegative(1.5, 'uncertainty')).not.toThrow();
    expect(() => requireNonNegative(-1, 'uncertainty')).toThrowError(/non-negative/);
  });

  it('requires non-empty strings within length bounds', () => {
    expect(() => requireNonEmptyString('Bearing housing', 'name')).not.toThrow();
    expect(() => requireNonEmptyString('   ', 'name')).toThrowError(/non-empty/);
    expect(() => requireNonEmptyString('x'.repeat(501), 'name', 500)).toThrowError(/at most 500/);
  });

  it('permits null values only for unavailable quality (invariant §3.11)', () => {
    expect(() => requireUnitValuePair(null, 'mm/s', 'unavailable')).not.toThrow();
    expect(() => requireUnitValuePair(null, 'mm/s', 'high')).toThrowError(/only permitted when quality/);
    expect(() => requireUnitValuePair(0, '%', 'high')).not.toThrow();
    expect(() => requireUnitValuePair(NaN, '%', 'high')).toThrowError(/finite/);
    expect(() => requireUnitValuePair(12, 'furlongs', 'high')).toThrowError(/Unknown unit/);
  });
});
