export const DOSE_STATUSES = ['taken', 'skipped', 'uncertain', 'not_recorded'] as const;

export type DoseStatus = (typeof DOSE_STATUSES)[number];
export type DoseEventStatus = Exclude<DoseStatus, 'not_recorded'>;

export interface DoseEvent {
  id: string;
  occurrenceId: string;
  status: DoseEventStatus;
  reportedAt: string;
  correctionOf?: string | null;
}

export interface DoseOccurrence {
  id: string;
  medicationId: string;
  scheduledFor: string;
  timezone: string;
}

export interface DoseEventDraft {
  occurrenceId: string;
  status: DoseEventStatus;
  reportedAt: string;
  note?: string;
  correctionOf?: string;
}

export function getDoseStatus(events: readonly DoseEvent[]): DoseStatus {
  if (events.length === 0) return 'not_recorded';

  const latest = [...events].sort((a, b) => {
    const timeDelta = Date.parse(b.reportedAt) - Date.parse(a.reportedAt);
    return timeDelta || b.id.localeCompare(a.id);
  })[0];

  return latest.status;
}

export function validateDoseEvent(draft: DoseEventDraft): string[] {
  const errors: string[] = [];

  if (!draft.occurrenceId.trim()) errors.push('A dose occurrence is required.');
  if (!['taken', 'skipped', 'uncertain'].includes(draft.status)) {
    errors.push('Choose a valid user-reported status.');
  }
  if (!Number.isFinite(Date.parse(draft.reportedAt))) {
    errors.push('The reported time must be a valid date.');
  }
  if ((draft.note?.length ?? 0) > 1000) errors.push('The note must be 1,000 characters or fewer.');

  return errors;
}

export function createDoseOccurrenceKey(occurrence: DoseOccurrence): string {
  const timestamp = Date.parse(occurrence.scheduledFor);
  if (!Number.isFinite(timestamp)) throw new Error('Invalid scheduled time.');
  if (!occurrence.id || !occurrence.medicationId || !occurrence.timezone) {
    throw new Error('Occurrence identity, medication, and timezone are required.');
  }

  return `${occurrence.medicationId}:${new Date(timestamp).toISOString()}`;
}

export function isValidCorrection(
  correction: DoseEventDraft,
  original: DoseEvent,
): boolean {
  return correction.occurrenceId === original.occurrenceId
    && correction.correctionOf === original.id
    && correction.status !== original.status
    && validateDoseEvent(correction).length === 0;
}
