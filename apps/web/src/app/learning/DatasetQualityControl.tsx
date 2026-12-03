'use client';

import { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { Badge, Tone } from '@/components/ui';

type CheckKind = 'schema' | 'missingness' | 'duplicates' | 'unit_range' | 'leakage' | 'label';
type CheckStatus = 'pass' | 'warn' | 'fail';

const QUALITY_TONE: Record<string, Tone> = {
  pass: 'green',
  warn: 'amber',
  fail: 'red',
};

const LABEL_TONE: Record<string, Tone> = {
  pending: 'amber',
  confirmed: 'green',
  rejected: 'red',
};

/**
 * Stage 6 data-quality and label review (DATA_STRATEGY §4/§6). Quality checks
 * and proposed label changes are append-only evidence: a failing check never
 * deletes data, and a proposed label stays pending until a separate explicit
 * decision. Confirmed labels feed the next dataset version — snapshots are
 * immutable, so nothing here rewrites existing records.
 */
export default function DatasetQualityControl({
  datasetVersionId,
  onRecorded,
}: {
  datasetVersionId: Id<'datasetVersions'>;
  onRecorded: () => void;
}) {
  const createQualityReview = useMutation(api.datasetReviews.createQualityReview);
  const createLabelReview = useMutation(api.datasetReviews.createLabelReview);
  const decideLabelReview = useMutation(api.datasetReviews.decideLabelReview);

  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<CheckKind>('schema');
  const [status, setStatus] = useState<CheckStatus>('pass');
  const [detail, setDetail] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [labelOpen, setLabelOpen] = useState(false);
  const [recordRef, setRecordRef] = useState('');
  const [previousLabel, setPreviousLabel] = useState('');
  const [proposedLabel, setProposedLabel] = useState('');
  const [confidence, setConfidence] = useState('0.8');
  const [rationale, setRationale] = useState('');
  const [decisions, setDecisions] = useState<Record<string, string>>({});

  const qualityReviews = useQuery(
    api.datasetReviews.listQualityReviews,
    open ? { datasetVersionId } : 'skip'
  );
  const labelReviews = useQuery(
    api.datasetReviews.listLabelReviews,
    labelOpen ? { datasetVersionId } : 'skip'
  );

  const fieldClass =
    'mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-500 focus:outline-none';

  const submit = async () => {
    setError(null);
    if (detail.trim().length === 0) {
      setError('Describe what was checked.');
      return;
    }
    setBusy(true);
    try {
      await createQualityReview({
        datasetVersionId,
        checks: [{ kind, status, detail: detail.trim() }],
        notes: notes.trim() || undefined,
      });
      setDetail('');
      setNotes('');
      setOpen(false);
      onRecorded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record quality review.');
    } finally {
      setBusy(false);
    }
  };

  const submitLabel = async () => {
    setError(null);
    if (!recordRef.trim() || !proposedLabel.trim()) {
      setError('Record reference and proposed label are required.');
      return;
    }
    if (rationale.trim().length < 10) {
      setError('Rationale must be at least 10 characters.');
      return;
    }
    const parsedConfidence = Number(confidence);
    if (!Number.isFinite(parsedConfidence) || parsedConfidence < 0 || parsedConfidence > 1) {
      setError('Confidence must be between 0 and 1.');
      return;
    }
    setBusy(true);
    try {
      await createLabelReview({
        datasetVersionId,
        recordRef: recordRef.trim(),
        previousLabel: previousLabel.trim() || undefined,
        proposedLabel: proposedLabel.trim(),
        confidence: parsedConfidence,
        rationale: rationale.trim(),
      });
      setRecordRef('');
      setPreviousLabel('');
      setProposedLabel('');
      setRationale('');
      onRecorded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to propose label change.');
    } finally {
      setBusy(false);
    }
  };

  const decide = async (labelReviewId: Id<'labelReviews'>, decision: 'confirmed' | 'rejected') => {
    setError(null);
    setBusy(true);
    try {
      await decideLabelReview({
        labelReviewId,
        decision,
        note: decisions[labelReviewId]?.trim() || undefined,
      });
      setDecisions((current) => ({ ...current, [labelReviewId]: '' }));
      onRecorded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record label decision.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full space-y-2 border-t border-zinc-100 pt-2">
      {error && <p className="text-xs text-red-700">{error}</p>}

      <div className="flex flex-wrap gap-4">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="text-xs font-medium text-zinc-700 underline underline-offset-2"
        >
          {open ? 'Close quality check' : 'Record quality check'}
        </button>
        <button
          type="button"
          onClick={() => setLabelOpen((v) => !v)}
          className="text-xs font-medium text-zinc-700 underline underline-offset-2"
        >
          {labelOpen ? 'Close label review' : 'Review labels'}
        </button>
      </div>

      {open && (
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="text-xs">
              Check
              <select
                className={fieldClass}
                value={kind}
                onChange={(e) => setKind(e.target.value as CheckKind)}
              >
                <option value="schema">Schema</option>
                <option value="missingness">Missingness</option>
                <option value="duplicates">Duplicates</option>
                <option value="unit_range">Unit / range</option>
                <option value="leakage">Leakage</option>
                <option value="label">Label</option>
              </select>
            </label>
            <label className="text-xs">
              Result
              <select
                className={fieldClass}
                value={status}
                onChange={(e) => setStatus(e.target.value as CheckStatus)}
              >
                <option value="pass">Pass</option>
                <option value="warn">Warn</option>
                <option value="fail">Fail</option>
              </select>
            </label>
            <label className="text-xs">
              Notes (optional)
              <input
                className={fieldClass}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
          </div>
          <label className="block text-xs">
            Detail
            <textarea
              className={fieldClass}
              rows={2}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder="e.g. 12% of labels missing in the final week"
            />
          </label>
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            {busy ? 'Recording…' : 'Record review'}
          </button>
          {qualityReviews && qualityReviews.length > 0 && (
            <ul className="space-y-1 pt-1">
              {qualityReviews.map((review) => (
                <li key={review._id} className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge tone={QUALITY_TONE[review.status] ?? 'zinc'}>{review.status}</Badge>
                  {review.checks.map((check, index) => (
                    <span key={`${review._id}-${index}`} className="text-zinc-600">
                      {check.kind}: {check.detail}
                    </span>
                  ))}
                  <span className="ml-auto text-zinc-400">{review.reviewerId}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {labelOpen && (
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-xs">
              Record reference *
              <input
                className={fieldClass}
                value={recordRef}
                onChange={(e) => setRecordRef(e.target.value)}
                placeholder="obs-2"
              />
            </label>
            <label className="text-xs">
              Previous label (optional)
              <input
                className={fieldClass}
                value={previousLabel}
                onChange={(e) => setPreviousLabel(e.target.value)}
              />
            </label>
            <label className="text-xs">
              Proposed label *
              <input
                className={fieldClass}
                value={proposedLabel}
                onChange={(e) => setProposedLabel(e.target.value)}
              />
            </label>
            <label className="text-xs">
              Confidence (0–1) *
              <input
                className={fieldClass}
                value={confidence}
                onChange={(e) => setConfidence(e.target.value)}
                inputMode="decimal"
              />
            </label>
          </div>
          <label className="block text-xs">
            Rationale * (min 10 characters)
            <textarea
              className={fieldClass}
              rows={2}
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              placeholder="Inspection found pitting consistent with moderate wear"
            />
          </label>
          <button
            type="button"
            onClick={submitLabel}
            disabled={busy}
            className="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
          >
            {busy ? 'Submitting…' : 'Propose label change'}
          </button>

          {labelReviews && labelReviews.length > 0 ? (
            <ul className="space-y-2 pt-1">
              {labelReviews.map((review) => (
                <li key={review._id} className="rounded-md border border-zinc-100 p-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={LABEL_TONE[review.status] ?? 'zinc'}>{review.status}</Badge>
                    <span className="font-mono text-zinc-600">{review.recordRef}</span>
                    <span className="text-zinc-600">
                      {review.previousLabel ? `${review.previousLabel} → ` : ''}
                      {review.proposedLabel}
                    </span>
                    <span className="text-zinc-500">confidence {review.confidence.toFixed(2)}</span>
                    <span className="ml-auto text-zinc-400">
                      {review.decidedBy ? `decided by ${review.decidedBy}` : `by ${review.reviewerId}`}
                    </span>
                  </div>
                  <p className="mt-1 text-zinc-600">{review.rationale}</p>
                  {review.decisionNote && (
                    <p className="mt-1 text-zinc-500">Decision note: {review.decisionNote}</p>
                  )}
                  {review.status === 'pending' && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <input
                        className={`${fieldClass} mt-0 flex-1`}
                        value={decisions[review._id] ?? ''}
                        onChange={(e) =>
                          setDecisions((current) => ({ ...current, [review._id]: e.target.value }))
                        }
                        placeholder="Decision note (optional)"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => decide(review._id, 'confirmed')}
                        className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => decide(review._id, 'rejected')}
                        className="rounded-md border border-red-300 bg-red-50 px-3 py-1.5 font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-zinc-500">No label reviews yet.</p>
          )}
        </div>
      )}
    </div>
  );
}
