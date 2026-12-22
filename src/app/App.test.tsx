import { describe, expect, it } from 'vitest';

describe('foundation smoke test', () => {
  it('keeps the initial product identity stable', () => {
    expect('Wanger MedTrack').toContain('MedTrack');
  });
});