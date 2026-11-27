export const COMMUNICATION_LIMITS = Object.freeze({
  proximityRadius: 3,
  messageCharacters: 2_000,
  historyPageSize: 50,
  invitationLifetimeMs: 30_000,
  roomParticipants: 70,
  recordingDurationSeconds: 4 * 60 * 60,
  analysisDurationSeconds: 4 * 60 * 60,
  quotaWarningRatio: 0.8,
  reactionLifetimeMs: 4_000,
});

export const ROOM_REACTIONS = ['👍', '❤️', '😂', '🎉', '👏', '🙌'] as const;

export const MONTHLY_ANALYSIS_TIERS: ReadonlyArray<{
  minUsers: number;
  maxUsers: number;
  hours: number | null;
}> = [
  { minUsers: 1, maxUsers: 10, hours: 10 },
  { minUsers: 11, maxUsers: 25, hours: null },
  { minUsers: 26, maxUsers: 40, hours: null },
  { minUsers: 41, maxUsers: 70, hours: null },
];
