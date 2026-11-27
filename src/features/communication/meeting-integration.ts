import type { CommunicationSession } from './integration';

/** Application DTOs only; these are not database table or column names. */
export interface MeetingAccess {
  leaseId: string;
  meetingId: string;
  organizationId: string;
  userId: string;
  url: string;
  token: string;
  expiresAt: string;
}

/** Implement using the existing authenticated services, not browser-generated tokens. */
export interface MeetingServices {
  getSession(): Promise<CommunicationSession | null>;
  acquireAccess(input: { roomId: string }): Promise<MeetingAccess>;
  /** Idempotent. Must release presence and close the meeting when its last lease ends. */
  releaseAccess(leaseId: string): Promise<void>;
  /** Server must expire abandoned leases even if the browser never sends a release. */
  renewAccess(leaseId: string): Promise<void>;
  /** Must also notify on logout, organization change, removal and meeting termination. */
  subscribeAccess(input: {
    leaseId: string;
    onRevoked: () => void;
    onError: () => void;
  }): () => void;
  translate(key: string, values?: Record<string, string | number>): string;
}

/** Defensive client checks; never a substitute for JWT verification or server authorization. */
export function validateMeetingAccess(
  access: MeetingAccess,
  session: CommunicationSession,
  now = Date.now(),
): void {
  if (!session.member.active || !session.member.userId || !session.member.organizationId) {
    throw new Error('INVALID_MEETING_SESSION');
  }
  if (access.organizationId !== session.member.organizationId || access.userId !== session.member.userId) {
    throw new Error('MEETING_ACCESS_MISMATCH');
  }
  if (!access.leaseId || !access.meetingId || !access.token.trim()) {
    throw new Error('INVALID_MEETING_ACCESS');
  }
  const expiresAt = Date.parse(access.expiresAt);
  if (!Number.isFinite(expiresAt) || expiresAt <= now) {
    throw new Error('EXPIRED_MEETING_ACCESS');
  }
  const url = new URL(access.url);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.daily.co') ||
      url.username || url.password || url.port || url.search || url.hash || url.pathname === '/') {
    throw new Error('INVALID_DAILY_ROOM_URL');
  }
}
