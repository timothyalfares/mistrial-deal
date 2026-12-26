/**
 * Local feature flags for tuning active Mistrial Deal mechanics
 * without deleting parked code paths.
 */
export const FEATURES = {
  /**
   * Individual Juror Seat threshold perks (15% / 35% / 55% / 75% / 90%).
   * Turned off to keep the Jury Box pure visual while Jury Profiles drive variety.
   * Set to `true` to re-enable immediately.
   */
  jurorSeatPerks: false,
} as const;
