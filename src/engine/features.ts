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
  /**
   * Witness Traits / Quirks (Nervous, Smug, Well-Coached, Loose Lips, Hot-Headed, Over-Actor)
   * and the DOUBLE_QUIRK track mutator.
   * Turned off by default to reduce trial cognitive load; can be re-enabled in custom settings.
   */
  witnessTraits: false,
  /**
   * Jury Profiles (True-Crime Addicts, Tabloid Regulars, Retired Paralegals,
   * Hungover Night-Shift, Impatient Commuters).
   * Turned off by default so each trial has one persistent courtroom rule (Judge)
   * plus optional Trial-Start Media Headlines; can be re-enabled in custom settings.
   */
  juryProfiles: false,
  /**
   * Case Heat (-2 to +3 map heat affecting the Final Boss's opening Drama / Target Jury).
   * Turned off by default to reduce Docket Map cognitive load; can be re-enabled in custom settings.
   */
  caseHeat: false,
} as const;
