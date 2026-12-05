export const PLAN_ALLOWANCE_SECONDS = {
  free: 10 * 60,
  pro: 120 * 60,
} as const;

export const MAX_RECORDING_SECONDS = 120;
export const RESERVATION_LIFETIME_MINUTES = 10;
export const TRANSCRIPTION_RATE_LIMIT_PER_MINUTE = 5;

export type PlanName = keyof typeof PLAN_ALLOWANCE_SECONDS;
