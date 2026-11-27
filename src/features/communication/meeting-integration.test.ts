import { describe, expect, it } from 'vitest';
import { validateMeetingAccess, type MeetingAccess } from './meeting-integration';
import type { CommunicationSession } from './integration';

const now = Date.parse('2026-01-01T12:00:00Z');
const session: CommunicationSession = {
  member: { userId: 'member-a', organizationId: 'org-a', active: true },
  locale: 'pt-BR',
};
const access: MeetingAccess = {
  leaseId: 'lease-a',
  meetingId: 'meeting-a',
  organizationId: 'org-a',
  userId: 'member-a',
  url: 'https://example.daily.co/private-room',
  token: 'opaque-server-token',
  expiresAt: '2026-01-01T13:00:00Z',
};

describe('Daily access defensive validation', () => {
  it('accepts a matching unexpired access grant', () => {
    expect(() => validateMeetingAccess(access, session, now)).not.toThrow();
  });

  it('rejects another organization or user', () => {
    expect(() => validateMeetingAccess({ ...access, organizationId: 'org-b' }, session, now)).toThrow('MEETING_ACCESS_MISMATCH');
    expect(() => validateMeetingAccess({ ...access, userId: 'member-b' }, session, now)).toThrow('MEETING_ACCESS_MISMATCH');
  });

  it('rejects inactive membership', () => {
    expect(() => validateMeetingAccess(access, { ...session, member: { ...session.member, active: false } }, now)).toThrow('INVALID_MEETING_SESSION');
  });

  it('rejects expiration at the exact boundary and malformed timestamps', () => {
    expect(() => validateMeetingAccess({ ...access, expiresAt: new Date(now).toISOString() }, session, now)).toThrow('EXPIRED_MEETING_ACCESS');
    expect(() => validateMeetingAccess({ ...access, expiresAt: 'invalid' }, session, now)).toThrow('EXPIRED_MEETING_ACCESS');
  });

  it('rejects insecure, unrelated and credential-bearing URLs', () => {
    for (const url of [
      'http://example.daily.co/room',
      'https://example.daily.co.attacker.example/room',
      'https://daily.co/room',
      'https://user:password@example.daily.co/room',
      'https://example.daily.co/room?t=secret',
      'https://example.daily.co/',
    ]) {
      expect(() => validateMeetingAccess({ ...access, url }, session, now)).toThrow('INVALID_DAILY_ROOM_URL');
    }
  });

  it('rejects missing token or lease', () => {
    expect(() => validateMeetingAccess({ ...access, token: ' ' }, session, now)).toThrow('INVALID_MEETING_ACCESS');
    expect(() => validateMeetingAccess({ ...access, leaseId: '' }, session, now)).toThrow('INVALID_MEETING_ACCESS');
  });
});
