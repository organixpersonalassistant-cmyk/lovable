import { describe, expect, it } from 'vitest';
import {
  assertDirectConversationAllowed,
  createProximityEnvelope,
  deleteMessageForEveryone,
  invitationHasExpired,
  messagePresentation,
  selectProximityRecipients,
  validateMessageBody,
  type PresenceSnapshot,
} from './domain';

const author: PresenceSnapshot = {
  userId: 'author',
  organizationId: 'organization-a',
  active: true,
  online: true,
  floorId: 'floor-a',
  x: 0,
  y: 0,
};

function peer(userId: string, overrides: Partial<PresenceSnapshot> = {}): PresenceSnapshot {
  return { ...author, userId, ...overrides };
}

const sentAt = new Date('2026-01-01T12:00:00Z');

function message() {
  return createProximityEnvelope({
    id: 'message-a',
    author,
    snapshot: [peer('near', { x: 2 })],
    body: 'Olá!',
    sentAt,
  });
}

describe('proximity recipients', () => {
  it('includes nearby members and the boundary, excluding distant members', () => {
    expect(selectProximityRecipients(author, [
      peer('near', { x: 2 }),
      peer('boundary', { x: 3 }),
      peer('far', { x: 3.1 }),
      peer('diagonal-far', { x: 3, y: 3 }),
    ])).toEqual(['author', 'near', 'boundary']);
  });

  it('excludes other organizations, floors, inactive and offline members', () => {
    expect(selectProximityRecipients(author, [
      peer('other-org', { organizationId: 'organization-b' }),
      peer('other-floor', { floorId: 'floor-b' }),
      peer('inactive', { active: false }),
      peer('offline', { online: false }),
      peer('invalid', { x: NaN }),
    ])).toEqual(['author']);
  });

  it('supports a configurable radius and rejects invalid values', () => {
    expect(selectProximityRecipients(author, [peer('near', { x: 2 })], 1)).toEqual(['author']);
    expect(() => selectProximityRecipients(author, [], -1)).toThrow('INVALID_RADIUS');
    expect(() => selectProximityRecipients(author, [], Infinity)).toThrow('INVALID_RADIUS');
  });

  it('keeps original recipients after movement and excludes them from subsequent sends', () => {
    const moving = peer('moving', { x: 1 });
    const first = createProximityEnvelope({ id: 'first', author, snapshot: [moving], body: 'Antes', sentAt });
    moving.x = 10;
    const second = createProximityEnvelope({ id: 'second', author, snapshot: [moving], body: 'Depois', sentAt });
    expect(first.recipientIds).toContain('moving');
    expect(second.recipientIds).not.toContain('moving');
    expect(Object.isFrozen(first.recipientIds)).toBe(true);
  });
});

describe('message rules', () => {
  it('accepts up to 2,000 Unicode code points and rejects empty or longer messages', () => {
    expect(validateMessageBody(' Olá ')).toBe('Olá');
    expect(validateMessageBody('👍'.repeat(2_000))).toHaveLength(4_000);
    expect(() => validateMessageBody('a'.repeat(2_001))).toThrow('MESSAGE_TOO_LONG');
    expect(() => validateMessageBody('   ')).toThrow('EMPTY_MESSAGE');
  });

  it('erases content while preserving a tombstone and recipients', () => {
    const original = message();
    const deleted = deleteMessageForEveryone(original, author, sentAt);
    expect(deleted.body).toBeNull();
    expect(deleted.recipientIds).toEqual(original.recipientIds);
    expect(messagePresentation(deleted)).toEqual({
      kind: 'deleted', translationKey: 'communication.messageDeleted',
    });
    expect(deleteMessageForEveryone(deleted, author, new Date('2026-01-02')).deletedAt).toBe(deleted.deletedAt);
  });

  it('rejects deletion by another author or organization', () => {
    expect(() => deleteMessageForEveryone(message(), peer('other'), sentAt)).toThrow('NOT_AUTHOR');
    expect(() => deleteMessageForEveryone(message(), { ...author, organizationId: 'organization-b' }, sentAt)).toThrow('DIFFERENT_ORGANIZATION');
  });
});

describe('direct conversations', () => {
  it('requires different active members in the same organization', () => {
    expect(() => assertDirectConversationAllowed(author, peer('other'))).not.toThrow();
    expect(() => assertDirectConversationAllowed(author, peer('other', { active: false }))).toThrow('INACTIVE_MEMBER');
    expect(() => assertDirectConversationAllowed(author, peer('other', { organizationId: 'organization-b' }))).toThrow('DIFFERENT_ORGANIZATION');
    expect(() => assertDirectConversationAllowed(author, author)).toThrow('SELF_CONVERSATION');
  });
});

describe('private invitation expiration', () => {
  it('expires exactly after 30 seconds according to server time', () => {
    expect(invitationHasExpired(sentAt, new Date(sentAt.getTime() + 29_999))).toBe(false);
    expect(invitationHasExpired(sentAt, new Date(sentAt.getTime() + 30_000))).toBe(true);
  });
});
