import type { ChatMessage, MemberSnapshot } from './domain';

/** Integration boundary only: no new authentication or Supabase client is created here. */
export interface CommunicationSession {
  member: MemberSnapshot;
  locale: string;
}

export type ChatTarget =
  | { kind: 'proximity'; floorId: string }
  | { kind: 'direct'; peerUserId: string };

export interface HistoryPage {
  messages: readonly ChatMessage[];
  nextCursor: string | null;
}

export interface DirectConversation {
  id: string;
  peerUserId: string;
  peerDisplayName: string;
  unreadCount: number;
  lastMessage: ChatMessage | null;
}

export type ChatEvent =
  | { type: 'message'; message: ChatMessage }
  | { type: 'message-deleted'; messageId: string; deletedAt: string }
  | { type: 'unread-changed'; conversationId: string; unreadCount: number };

/**
 * Implement against the existing authenticated Supabase services.
 * Every method must derive the actor and organization from the verified session.
 * Organization/channel filters are not a replacement for server authorization/RLS.
 * Send-time recipients must be calculated and stored by the server transaction.
 * Deleted message content must never be returned, including in previews and exports.
 */
export interface CommunicationServices {
  getSession(): Promise<CommunicationSession | null>;
  listDirectConversations(input: {
    cursor: string | null;
    signal?: AbortSignal;
  }): Promise<{ conversations: readonly DirectConversation[]; nextCursor: string | null }>;
  loadHistory(input: {
    target: ChatTarget;
    cursor: string | null;
    signal?: AbortSignal;
  }): Promise<HistoryPage>;
  sendMessage(input: {
    target: ChatTarget;
    body: string;
    idempotencyKey: string;
  }): Promise<ChatMessage>;
  deleteMessage(messageId: string): Promise<void>;
  markRead(input: { conversationId: string; throughMessageId: string }): Promise<void>;
  subscribe(input: {
    onEvent: (event: ChatEvent) => void;
    onError: (error: Error) => void;
  }): () => void;
  translate(key: string, values?: Record<string, string | number>): string;
}
