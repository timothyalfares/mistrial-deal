export type TrialTier =
  | 'MISDEMEANOR'
  | 'FELONY'
  | 'BOSS'
  | 'FEDERAL_1'
  | 'FEDERAL_2'
  | 'FEDERAL_BOSS';

export type JudgeRuleId =
  | 'WAKE_UP_JURY'
  | 'STRICT_PROCEDURE'
  | 'CIRCUS_BENCH'
  | 'FAST_DOCKET'
  | 'NO_COOLING'
  | 'SEALED_RECORD'
  | 'PRECEDENT_COURT'
  | 'BURDEN_SHIFT';

export type JuryProfileId =
  | 'jury_true_crime'
  | 'jury_tabloid'
  | 'jury_paralegals'
  | 'jury_chaos_lovers'
  | 'jury_impatient';

export type JurorTypeId =
  | 'juror_energizer'
  | 'juror_evidence'
  | 'juror_drama'
  | 'juror_contempt'
  | 'juror_skeptic'
  | 'juror_shield';

export type WitnessTraitId =
  | 'trait_nervous'
  | 'trait_smug'
  | 'trait_coached'
  | 'trait_loose_lips'
  | 'trait_hot_headed'
  | 'trait_over_actor';

export type BossTwistId =
  | 'twist_gag_order'
  | 'twist_surprise_witness'
  | 'twist_media_leak'
  | 'twist_recount_motion'
  | 'twist_hostile_bench'
  | 'twist_jury_walkout'
  | 'twist_emergency_recess'
  | 'twist_injunction'
  | 'twist_gag_notice'
  | 'twist_en_banc'
  | 'twist_record_sealed';

export type MediaHeadlineId =
  | 'news_viral_clip'
  | 'news_podcast'
  | 'news_bad_review'
  | 'news_snack_scandal'
  | 'news_prosecutor_ex'
  | 'news_vip_watching'
  | 'news_scotus_watch'
  | 'news_cspan_surge'
  | 'news_leak_scandal'
  | 'news_appeal_mania';

export type CourthouseEventId =
  | 'evt_vending_machine'
  | 'evt_intern_coffee'
  | 'evt_elevator_pitch'
  | 'evt_mystery_briefcase'
  | 'evt_shredder_jam'
  | 'evt_law_library'
  | 'evt_clerks_whisper'
  | 'evt_security_checkpoint'
  | 'evt_lobbyist_cart';

export interface CourthouseEventOutcome {
  title: string;
  summary: string;
  tone: 'GOOD' | 'BAD' | 'NEUTRAL';
  sweatDelta?: number;
  clearSweat?: boolean;
  maxSweatDelta?: number;
  grantRandomRelic?: boolean;
  grantRandomRareCard?: boolean;
  grantRandomItem?: boolean;
  notarizeRandomCard?: boolean;
  opensPurge?: boolean;
  fallbackMaxSweatIfRested?: number;
}

export interface CourthouseEventOptionDef {
  id: string;
  label: string;
  description: string;
  isWalkAway?: boolean;
  gamble?: {
    winChance: number;
    win: CourthouseEventOutcome;
    lose: CourthouseEventOutcome;
  };
  outcome?: CourthouseEventOutcome;
}

export interface CourthouseEventDefinition {
  id: CourthouseEventId;
  title: string;
  flavor: string;
  options: CourthouseEventOptionDef[];
}

export const JUROR_SEAT_THRESHOLDS = [15, 35, 55, 75, 90] as const;

export interface JudgeDefinition {
  id: string;
  name: string;
  ruleId: JudgeRuleId;
  ruleSummary: string;
}

export interface JuryProfileDefinition {
  id: JuryProfileId;
  name: string;
  summary: string;
  targetJuryMultiplier: number;
}

export interface JurorTypeDefinition {
  id: JurorTypeId;
  name: string;
  shortLabel: string;
  effectSummary: string;
}

export interface JurorSeatState {
  seatIndex: number;
  threshold: number;
  typeId: JurorTypeId;
  name: string;
  shortLabel: string;
  effectSummary: string;
  flipped: boolean;
}

export interface WitnessTraitDefinition {
  id: WitnessTraitId;
  name: string;
  summary: string;
  maxWitnessMultiplier?: number;
}

export interface WitnessDefinition {
  id: string;
  name: string;
  tier: TrialTier;
  portraitPath: string;
  idleQuote: string;
  caseTitle: string;
  prosecutorName: string;
  intents: EnemyIntent[];
  phase2Intents?: EnemyIntent[];
}

export interface BossTwistDefinition {
  id: BossTwistId;
  name: string;
  summary: string;
}

export interface MediaHeadlineDefinition {
  id: MediaHeadlineId;
  headlines: string[];
  summary: string;
  statTag: string;
  startingDrama?: number;
  startingContempt?: number;
  startingEvidence?: number;
  startingJury?: number;
  turn1BonusEnergy?: number;
  witnessMaxMultiplier?: number;
  targetJuryMultiplier?: number;
  firstCardBonusJury?: number;
}

export interface EnemyIntent {
  name: string;
  sweat?: number;
  drama?: number;
  contempt?: number;
  redactCards?: number;
  addCurseId?: 'snc_01' | 'snc_02';
  stripBlock?: number;
  drainEvidence?: number;
  healWitness?: number;
}

export interface TrialDefinition {
  id: string;
  name: string;
  tier: TrialTier;
  prosecutorName: string;
  witnessName: string;
  judgeName?: string;
  judgeRuleId?: JudgeRuleId;
  judgeRuleSummary?: string;
  targetJuryScore: number;
  maxWitnessCredibility: number;
  intents: EnemyIntent[];
}
