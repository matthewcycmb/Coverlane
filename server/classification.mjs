import { meetsImportMinimum } from '../supabase/functions/_shared/catalog.mjs';

// Every published Reel must meet the like and measured-duration policies.
// Owner decisions remain intact; eligibility is checked independently on reads.
export function classifyTrack(track, mode = 'auto_songs') {
  const previous = track.publication;
  if (previous?.reviewedAt || ['hidden', 'deleted'].includes(previous?.status)) return previous;
  if (!meetsImportMinimum(track)) return { kind: 'reel', status: 'pending', reason: 'Requires 1,000 verified likes and at least 20 seconds of audio.', policyVersion: 'likes-duration-v3', mode, classifiedAt: new Date().toISOString() };
  if (previous?.policyVersion === 'likes-duration-v3' && previous.mode === mode) return previous;
  return { kind: 'reel', status: mode === 'review' ? 'pending' : 'published',
    reason: mode === 'review' ? 'Waiting for the creator’s approval.' : 'Meets the Reel like-count and duration policy.',
    policyVersion: 'likes-duration-v3', mode, classifiedAt: new Date().toISOString() };
}

export const isPublished = track => meetsImportMinimum(track) && (!track.publication || track.publication.status === 'published');
