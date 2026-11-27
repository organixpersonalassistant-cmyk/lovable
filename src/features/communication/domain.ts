import { COMMUNICATION_LIMITS } from './config';

// Domain DTOs, not database table or column definitions.
export interface MemberSnapshot {
  userId: string;
  organizationId: string;
  active: boolean;
}

export interface PresenceSnapshot extends MemberSnapshot {
  floorId: string;
  online: boolean;
  x: number;
  y: number;
}

export interface ChatMessage {
  id: string;
  organizationId: string;
  authorId: string;
  body: string | null;
  createdAt: string;
  deletedAt: string | null;
}

export interface ProximityEnvelope extends ChatMessage {
  recipientIds: readonly string[];
}

export type CommunicationErrorCode =
  | 'EMPTY_MESSAGE'
  | 'MESSAGE_TOO_LONG'
  | 'INVALID_RADIUS'
  | 'INVALID_PRESENCE'
  | 'INACTIVE_MEMBER'
  | 'DIFFERENT_ORGANIZATION'
  | 'SELF_CONVERSATION'
  | 'NOT_AUTHOR';

export class CommunicationError extends Error {
  constructor(public readonly code: CommunicationErrorCode) {
    super(code);
    this.name = 'CommunicationError';
  }
}

export function validateMessageBody(input: string): string {
  const body = input.trim();
  if (!body) throw new CommunicationError('EMPTY_MESSAGE');
  if (Array.from(body).length > COMMUNICATION_LIMITS.messageCharacters) {
    throw new CommunicationError('MESSAGE_TOO_LONG');
  }
  return body;
}

export function assertDirectConversationAllowed(
  actor: MemberSnapshot,
  recipient: MemberSnapshot,
): void {
  if (!actor.active || !recipient.active) {
    throw new CommunicationError('INACTIVE_MEMBER');
  }
  if (!actor.organizationId || actor.organizationId !== recipient.organizationId) {
    throw new CommunicationError('DIFFERENT_ORGANIZATION');
  }
  if (actor.userId === recipient.userId) {
    throw new CommunicationError('SELF_CONVERSATION');
  }
}

function hasValidPosition(presence: PresenceSnapshot): boolean {
  return Boolean(presence.floorId) && Number.isFinite(presence.x) && Number.isFinite(presence.y);
}

/**
 * Pure rule for a server-authoritative send-time snapshot.
 * This is not authorization: the service must verify the session, membership,
 * floor and positions itself. Never accept browser-supplied recipients.
 * Uses Euclidean distance in floor cells, including the radius boundary.
 * The author is included so their history remains accessible.
 */
export function selectProximityRecipients(
  author: PresenceSnapshot,
  snapshot: readonly PresenceSnapshot[],
  radius: number = COMMUNICATION_LIMITS.proximityRadius,
): readonly string[] {
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new CommunicationError('INVALID_RADIUS');
  }
  if (!author.active || !author.online || !author.userId || !author.organizationId || !hasValidPosition(author)) {
    throw new CommunicationError('INVALID_PRESENCE');
  }

  const recipients = new Set<string>([author.userId]);
  for (const member of snapshot) {
    if (!member.active || !member.online || !member.userId || !hasValidPosition(member)) continue;
    if (member.organizationId !== author.organizationId || member.floorId !== author.floorId) continue;
    if (Math.hypot(member.x - author.x, member.y - author.y) <= radius) {
      recipients.add(member.userId);
    }
  }
  return Object.freeze([...recipients]);
}

/** Recipient IDs must be persisted atomically with the message, never recomputed on history reads. */
export function createProximityEnvelope(input: {
  id: string;
  author: PresenceSnapshot;
  snapshot: readonly PresenceSnapshot[];
  body: string;
  sentAt: Date;
  radius?: number;
}): ProximityEnvelope {
  return {
    id: input.id,
    organizationId: input.author.organizationId,
    authorId: input.author.userId,
    body: validateMessageBody(input.body),
    createdAt: input.sentAt.toISOString(),
    deletedAt: null,
    recipientIds: selectProximityRecipients(input.author, input.snapshot, input.radius),
  };
}

/** The persistence service must erase content and broadcast this tombstone to every original recipient. */
export function deleteMessageForEveryone<T extends ChatMessage>(
  message: T,
  actor: MemberSnapshot,
  deletedAt: Date,
): T {
  if (!actor.active) throw new CommunicationError('INACTIVE_MEMBER');
  if (actor.organizationId !== message.organizationId) {
    throw new CommunicationError('DIFFERENT_ORGANIZATION');
  }
  if (actor.userId !== message.authorId) throw new CommunicationError('NOT_AUTHOR');
  return { ...message, body: null, deletedAt: message.deletedAt ?? deletedAt.toISOString() };
}

export function messagePresentation(message: ChatMessage):
  | { kind: 'text'; text: string }
  | { kind: 'deleted'; translationKey: 'communication.messageDeleted' } {
  if (message.deletedAt !== null) {
    return { kind: 'deleted', translationKey: 'communication.messageDeleted' };
  }
  return { kind: 'text', text: message.body ?? '' };
}

export function invitationExpiresAt(createdAt: Date): Date {
  return new Date(createdAt.getTime() + COMMUNICATION_LIMITS.invitationLifetimeMs);
}

export function invitationHasExpired(createdAt: Date, serverNow: Date): boolean {
  return serverNow.getTime() >= invitationExpiresAt(createdAt).getTime();
}
