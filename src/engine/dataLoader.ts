import rawRosterData from '../../docs/ROSTER_DATA.json';
import type {
  Archetype,
  CardArchetype,
  CardDefinition,
  CardEffects,
  CardInstance,
  CardRarity,
  CardType,
  CardUpgradeOverride,
  PrecedentId,
  PrecedentInstallEffect,
  SanctionCardDefinition,
  StarterDeckDefinition,
} from '../types/cards';
import type { ItemDefinition, ItemEffects } from '../types/items';
import type { RelicDefinition, RelicTier } from '../types/relics';
import type {
  BossTwistDefinition,
  BossTwistId,
  CourthouseEventDefinition,
  CourthouseEventId,
  CourthouseEventOptionDef,
  CourthouseEventOutcome,
  EnemyIntent,
  JudgeDefinition,
  JudgeRuleId,
  JurorTypeDefinition,
  JurorTypeId,
  JuryProfileDefinition,
  JuryProfileId,
  MediaHeadlineDefinition,
  MediaHeadlineId,
  TrialDefinition,
  TrialTier,
  WitnessDefinition,
  WitnessTraitDefinition,
  WitnessTraitId,
} from '../types/trials';

const VALID_ARCHETYPES: ReadonlySet<string> = new Set<Archetype>([
  'INVESTIGATOR',
  'SHOWMAN',
  'STONEWALL',
  'CHAOS_GREMLIN',
]);

const VALID_CARD_TYPES: ReadonlySet<string> = new Set<CardType>([
  'SETUP',
  'ATTACK',
  'DEFENSE',
  'PAYOFF',
  'PRECEDENT',
  'SANCTION',
]);

const VALID_PRECEDENT_IDS: ReadonlySet<string> = new Set<PrecedentId>([
  'prec_stare_decisis',
  'prec_play_to_cameras',
  'prec_standing_objection',
  'prec_contempt_as_art',
]);

const VALID_CARD_RARITIES: ReadonlySet<string> = new Set<CardRarity>([
  'COMMON',
  'UNCOMMON',
  'RARE',
]);

const VALID_RELIC_TIERS: ReadonlySet<string> = new Set<RelicTier>(['STANDARD', 'BOSS']);

const VALID_TRIAL_TIERS: ReadonlySet<string> = new Set<TrialTier>([
  'MISDEMEANOR',
  'FELONY',
  'BOSS',
  'FEDERAL_1',
  'FEDERAL_2',
  'FEDERAL_BOSS',
]);

const VALID_JUDGE_RULES: ReadonlySet<string> = new Set<JudgeRuleId>([
  'WAKE_UP_JURY',
  'STRICT_PROCEDURE',
  'CIRCUS_BENCH',
  'FAST_DOCKET',
  'NO_COOLING',
  'SEALED_RECORD',
  'PRECEDENT_COURT',
  'BURDEN_SHIFT',
]);

const VALID_JURY_PROFILES: ReadonlySet<string> = new Set<JuryProfileId>([
  'jury_true_crime',
  'jury_tabloid',
  'jury_paralegals',
  'jury_chaos_lovers',
  'jury_impatient',
]);

const VALID_JUROR_TYPES: ReadonlySet<string> = new Set<JurorTypeId>([
  'juror_energizer',
  'juror_evidence',
  'juror_drama',
  'juror_contempt',
  'juror_skeptic',
  'juror_shield',
]);

const VALID_WITNESS_TRAITS: ReadonlySet<string> = new Set<WitnessTraitId>([
  'trait_nervous',
  'trait_smug',
  'trait_coached',
  'trait_loose_lips',
  'trait_hot_headed',
  'trait_over_actor',
]);

const VALID_BOSS_TWISTS: ReadonlySet<string> = new Set<BossTwistId>([
  'twist_gag_order',
  'twist_surprise_witness',
  'twist_media_leak',
  'twist_recount_motion',
  'twist_hostile_bench',
  'twist_jury_walkout',
  'twist_emergency_recess',
  'twist_injunction',
  'twist_gag_notice',
  'twist_en_banc',
  'twist_record_sealed',
]);

const VALID_MEDIA_HEADLINES: ReadonlySet<string> = new Set<MediaHeadlineId>([
  'news_viral_clip',
  'news_podcast',
  'news_bad_review',
  'news_snack_scandal',
  'news_prosecutor_ex',
  'news_vip_watching',
  'news_scotus_watch',
  'news_cspan_surge',
  'news_leak_scandal',
  'news_appeal_mania',
]);

const VALID_COURTHOUSE_EVENTS: ReadonlySet<string> = new Set<CourthouseEventId>([
  'evt_vending_machine',
  'evt_intern_coffee',
  'evt_elevator_pitch',
  'evt_mystery_briefcase',
  'evt_shredder_jam',
  'evt_law_library',
  'evt_clerks_whisper',
  'evt_security_checkpoint',
  'evt_lobbyist_cart',
]);

const VALID_EVENT_TONES: ReadonlySet<string> = new Set(['GOOD', 'BAD', 'NEUTRAL']);

const VALID_EFFECT_KEYS: ReadonlySet<string> = new Set<keyof CardEffects>([
  'evidence',
  'jury',
  'witness',
  'block',
  'drama',
  'contempt',
  'sweat',
  'draw',
  'energy',
  'nextTurnEnergyPenalty',
  'exhaust',
  'gotchaJuryPerEvidence',
  'refundEnergyOnGotcha',
  'drawOnGotcha',
  'bonusAtTotalCircus',
  'refundEnergyAtTotalCircus',
  'cashOutDrama',
  'juryFromDramaRatio',
  'blockFromDramaRatio',
  'sweatCoolFromDramaRatio',
  'juryPerSanction',
  'witnessPerSanction',
  'blockPerSanction',
  'refundEnergyIfSanctioned',
  'juryFromBlockRatio',
  'witnessFromBlockRatio',
  'multiplyBlock',
  'cashOutBlock',
  'retainBlockCap',
  'retainAllBlock',
  'juryIfHasBlock',
  'witnessIfHasBlock',
  'blockThreshold',
  'juryIfBlockAtLeast',
  'juryIfWitnessCracked',
  'dramaThreshold',
  'blockIfDramaAtLeast',
  'blockIfHoldingSanction',
  'unplayedEndOfTurnSweat',
  'unplayedEndOfTurnContempt',
  'unplayedNextTurnDrawPenalty',
  'clearRedactions',
  'installPrecedent',
]);

const VALID_ITEM_EFFECT_KEYS: ReadonlySet<string> = new Set<keyof ItemEffects>([
  'energy',
  'sweat',
  'block',
  'contempt',
  'witness',
  'jury',
  'draw',
  'discardHandAndDraw',
]);

export interface RosterMeta {
  title: string;
  version: string;
  cardCount: number;
  relicCount: number;
  trialCount: number;
}

export interface RosterData {
  meta: RosterMeta;
  archetypes: Archetype[];
  starterDecks: Record<Archetype, StarterDeckDefinition>;
  cards: CardDefinition[];
  sanctionCards: SanctionCardDefinition[];
  relics: RelicDefinition[];
  items: ItemDefinition[];
  judges: JudgeDefinition[];
  juryProfiles: JuryProfileDefinition[];
  jurorTypes: JurorTypeDefinition[];
  witnessTraits: WitnessTraitDefinition[];
  witnesses: WitnessDefinition[];
  bossTwists: BossTwistDefinition[];
  mediaHeadlines: MediaHeadlineDefinition[];
  courthouseEvents: CourthouseEventDefinition[];
  trials: TrialDefinition[];
}

export type AnyCardDefinition = CardDefinition | SanctionCardDefinition;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Invalid roster data: expected non-empty string for ${label}`);
  }
  return value;
}

function assertNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Invalid roster data: expected finite number for ${label}`);
  }
  return value;
}

function validateEffects(value: unknown, label: string): CardEffects {
  if (!isRecord(value)) {
    throw new Error(`Invalid roster data: expected object for ${label}`);
  }
  const effects: CardEffects = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!VALID_EFFECT_KEYS.has(key)) {
      throw new Error(`Invalid roster data: unknown effect key "${key}" in ${label}`);
    }
    if (
      key === 'exhaust' ||
      key === 'cashOutDrama' ||
      key === 'cashOutBlock' ||
      key === 'retainAllBlock' ||
      key === 'clearRedactions'
    ) {
      if (typeof entry !== 'boolean') {
        throw new Error(`Invalid roster data: expected boolean for ${label}.${key}`);
      }
      effects[key] = entry;
    } else if (key === 'installPrecedent') {
      if (!isRecord(entry)) {
        throw new Error(`Invalid roster data: expected object for ${label}.installPrecedent`);
      }
      const precId = assertString(entry['id'], `${label}.installPrecedent.id`);
      if (!VALID_PRECEDENT_IDS.has(precId)) {
        throw new Error(`Invalid roster data: unknown precedent id "${precId}" in ${label}`);
      }
      const prec: PrecedentInstallEffect = {
        id: precId as PrecedentId,
        amount: assertNumber(entry['amount'], `${label}.installPrecedent.amount`),
      };
      if (entry['secondaryAmount'] !== undefined) {
        prec.secondaryAmount = assertNumber(
          entry['secondaryAmount'],
          `${label}.installPrecedent.secondaryAmount`,
        );
      }
      effects.installPrecedent = prec;
    } else {
      const num = assertNumber(entry, `${label}.${key}`);
      (effects as Record<string, number | boolean>)[key] = num;
    }
  }
  return effects;
}

function validateItemEffects(value: unknown, label: string): ItemEffects {
  if (!isRecord(value)) {
    throw new Error(`Invalid roster data: expected object for ${label}`);
  }
  const effects: ItemEffects = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!VALID_ITEM_EFFECT_KEYS.has(key)) {
      throw new Error(`Invalid roster data: unknown item effect key "${key}" in ${label}`);
    }
    (effects as Record<string, number>)[key] = assertNumber(entry, `${label}.${key}`);
  }
  return effects;
}

export function validateIntent(value: unknown, label: string): EnemyIntent {
  if (!isRecord(value)) {
    throw new Error(`Invalid roster data: expected object for ${label}`);
  }
  const intent: EnemyIntent = {
    name: assertString(value['name'], `${label}.name`),
  };
  if (value['sweat'] !== undefined) intent.sweat = assertNumber(value['sweat'], `${label}.sweat`);
  if (value['drama'] !== undefined) intent.drama = assertNumber(value['drama'], `${label}.drama`);
  if (value['contempt'] !== undefined) {
    intent.contempt = assertNumber(value['contempt'], `${label}.contempt`);
  }
  if (value['redactCards'] !== undefined) {
    intent.redactCards = assertNumber(value['redactCards'], `${label}.redactCards`);
  }
  if (value['stripBlock'] !== undefined) {
    intent.stripBlock = assertNumber(value['stripBlock'], `${label}.stripBlock`);
  }
  if (value['drainEvidence'] !== undefined) {
    intent.drainEvidence = assertNumber(value['drainEvidence'], `${label}.drainEvidence`);
  }
  if (value['healWitness'] !== undefined) {
    intent.healWitness = assertNumber(value['healWitness'], `${label}.healWitness`);
  }
  if (value['addCurseId'] !== undefined) {
    const cid = assertString(value['addCurseId'], `${label}.addCurseId`);
    if (cid !== 'snc_01' && cid !== 'snc_02') {
      throw new Error(`Invalid roster data: invalid addCurseId "${cid}" in ${label}`);
    }
    intent.addCurseId = cid;
  }
  return intent;
}

export function validateEventOutcome(value: unknown, label: string): CourthouseEventOutcome {
  if (!isRecord(value)) {
    throw new Error(`Invalid roster data: expected object for ${label}`);
  }
  const tone = assertString(value['tone'], `${label}.tone`);
  if (!VALID_EVENT_TONES.has(tone)) {
    throw new Error(`Invalid roster data: unknown tone "${tone}" in ${label}`);
  }
  const out: CourthouseEventOutcome = {
    title: assertString(value['title'], `${label}.title`),
    summary: assertString(value['summary'], `${label}.summary`),
    tone: tone as CourthouseEventOutcome['tone'],
  };
  const numKeys = ['sweatDelta', 'maxSweatDelta', 'fallbackMaxSweatIfRested'] as const;
  for (const key of numKeys) {
    if (value[key] !== undefined) out[key] = assertNumber(value[key], `${label}.${key}`);
  }
  const boolKeys = [
    'clearSweat',
    'grantRandomRelic',
    'grantRandomRareCard',
    'grantRandomItem',
    'notarizeRandomCard',
    'opensPurge',
  ] as const;
  for (const key of boolKeys) {
    if (value[key] !== undefined) {
      if (typeof value[key] !== 'boolean') {
        throw new Error(`Invalid roster data: expected boolean for ${label}.${key}`);
      }
      out[key] = value[key];
    }
  }
  return out;
}


export function validateRosterData(raw: unknown): RosterData {
  if (!isRecord(raw)) {
    throw new Error('Invalid roster data: root must be an object');
  }

  const metaRaw = raw['meta'];
  if (!isRecord(metaRaw)) {
    throw new Error('Invalid roster data: missing meta object');
  }
  const meta: RosterMeta = {
    title: assertString(metaRaw['title'], 'meta.title'),
    version: assertString(metaRaw['version'], 'meta.version'),
    cardCount: assertNumber(metaRaw['cardCount'], 'meta.cardCount'),
    relicCount: assertNumber(metaRaw['relicCount'], 'meta.relicCount'),
    trialCount: assertNumber(metaRaw['trialCount'], 'meta.trialCount'),
  };

  const archetypesRaw = raw['archetypes'];
  if (!Array.isArray(archetypesRaw)) {
    throw new Error('Invalid roster data: archetypes must be an array');
  }
  const archetypes: Archetype[] = archetypesRaw.map((entry, idx) => {
    const str = assertString(entry, `archetypes[${idx}]`);
    if (!VALID_ARCHETYPES.has(str)) {
      throw new Error(`Invalid roster data: unknown archetype "${str}"`);
    }
    return str as Archetype;
  });

  const cardsRaw = raw['cards'];
  if (!Array.isArray(cardsRaw)) {
    throw new Error('Invalid roster data: cards must be an array');
  }
  const cardIds = new Set<string>();
  const cards: CardDefinition[] = cardsRaw.map((entry, idx) => {
    const label = `cards[${idx}]`;
    if (!isRecord(entry)) {
      throw new Error(`Invalid roster data: expected object for ${label}`);
    }
    const id = assertString(entry['id'], `${label}.id`);
    if (cardIds.has(id)) {
      throw new Error(`Invalid roster data: duplicate card id "${id}"`);
    }
    cardIds.add(id);

    const arch = assertString(entry['archetype'], `${label}.archetype`);
    if (!VALID_ARCHETYPES.has(arch) && arch !== 'NEUTRAL') {
      throw new Error(`Invalid roster data: unknown archetype "${arch}" in ${label}`);
    }
    const type = assertString(entry['type'], `${label}.type`);
    if (!VALID_CARD_TYPES.has(type) || type === 'SANCTION') {
      throw new Error(`Invalid roster data: invalid card type "${type}" in ${label}`);
    }
    const card: CardDefinition = {
      id,
      name: assertString(entry['name'], `${label}.name`),
      archetype: arch as CardArchetype,
      cost: assertNumber(entry['cost'], `${label}.cost`),
      type: type as CardType,
      effects: validateEffects(entry['effects'], `${label}.effects`),
    };
    if (entry['isGotchaPayoff'] !== undefined) {
      if (typeof entry['isGotchaPayoff'] !== 'boolean') {
        throw new Error(`Invalid roster data: isGotchaPayoff must be boolean in ${label}`);
      }
      card.isGotchaPayoff = entry['isGotchaPayoff'];
    }
    if (entry['rarity'] !== undefined) {
      const rarity = assertString(entry['rarity'], `${label}.rarity`);
      if (!VALID_CARD_RARITIES.has(rarity)) {
        throw new Error(`Invalid roster data: unknown card rarity "${rarity}" in ${label}`);
      }
      card.rarity = rarity as CardRarity;
    }
    if (entry['minAct'] !== undefined) {
      if (entry['minAct'] !== 1 && entry['minAct'] !== 2) {
        throw new Error(`Invalid roster data: minAct must be 1 or 2 in ${label}`);
      }
      card.minAct = entry['minAct'];
    }
    if (entry['upgrade'] !== undefined) {
      const rawUpgrade = entry['upgrade'];
      if (!isRecord(rawUpgrade)) {
        throw new Error(`Invalid roster data: ${label}.upgrade must be an object`);
      }
      const upgrade: CardUpgradeOverride = {};
      if (rawUpgrade['cost'] !== undefined) {
        const upgCost = assertNumber(rawUpgrade['cost'], `${label}.upgrade.cost`);
        if (upgCost < 0) {
          throw new Error(`Invalid roster data: upgrade.cost cannot be negative in ${label}`);
        }
        upgrade.cost = upgCost;
      }
      if (rawUpgrade['effects'] !== undefined) {
        upgrade.effects = validateEffects(rawUpgrade['effects'], `${label}.upgrade.effects`);
      }
      card.upgrade = upgrade;
    }
    return card;
  });

  const sanctionCardsRaw = raw['sanctionCards'];
  if (!Array.isArray(sanctionCardsRaw) || sanctionCardsRaw.length === 0) {
    throw new Error('Invalid roster data: sanctionCards must be a non-empty array');
  }
  const sanctionCards: SanctionCardDefinition[] = sanctionCardsRaw.map((entry, idx) => {
    const label = `sanctionCards[${idx}]`;
    if (!isRecord(entry)) {
      throw new Error(`Invalid roster data: expected object for ${label}`);
    }
    const id = assertString(entry['id'], `${label}.id`);
    if (cardIds.has(id)) {
      throw new Error(`Invalid roster data: duplicate card id "${id}"`);
    }
    cardIds.add(id);
    if (entry['type'] !== 'SANCTION') {
      throw new Error(`Invalid roster data: sanction card type must be "SANCTION" in ${label}`);
    }
    return {
      id,
      name: assertString(entry['name'], `${label}.name`),
      cost: assertNumber(entry['cost'], `${label}.cost`),
      type: 'SANCTION',
      effects: validateEffects(entry['effects'], `${label}.effects`),
    };
  });

  const relicsRaw = raw['relics'];
  if (!Array.isArray(relicsRaw)) {
    throw new Error('Invalid roster data: relics must be an array');
  }
  const relicIds = new Set<string>();
  const relics: RelicDefinition[] = relicsRaw.map((entry, idx) => {
    const label = `relics[${idx}]`;
    if (!isRecord(entry)) {
      throw new Error(`Invalid roster data: expected object for ${label}`);
    }
    const id = assertString(entry['id'], `${label}.id`);
    if (relicIds.has(id)) {
      throw new Error(`Invalid roster data: duplicate relic id "${id}"`);
    }
    relicIds.add(id);
    const rawArch = entry['archetype'];
    let archetype: Archetype | undefined;
    if (rawArch !== undefined) {
      if (typeof rawArch !== 'string' || !VALID_ARCHETYPES.has(rawArch)) {
        throw new Error(`Invalid roster data: invalid archetype "${String(rawArch)}" in ${label}.archetype`);
      }
      archetype = rawArch as Archetype;
    }
    const rawTier = entry['tier'];
    let tier: RelicTier | undefined;
    if (rawTier !== undefined) {
      if (typeof rawTier !== 'string' || !VALID_RELIC_TIERS.has(rawTier)) {
        throw new Error(`Invalid roster data: invalid tier "${String(rawTier)}" in ${label}.tier`);
      }
      tier = rawTier as RelicTier;
    }
    return {
      id,
      name: assertString(entry['name'], `${label}.name`),
      effect: assertString(entry['effect'], `${label}.effect`),
      ...(archetype !== undefined ? { archetype } : {}),
      ...(tier !== undefined ? { tier } : {}),
    };
  });

  const itemsRaw = raw['items'];
  const itemIds = new Set<string>();
  const items: ItemDefinition[] = [];
  if (itemsRaw !== undefined) {
    if (!Array.isArray(itemsRaw)) {
      throw new Error('Invalid roster data: items must be an array');
    }
    itemsRaw.forEach((entry, idx) => {
      const label = `items[${idx}]`;
      if (!isRecord(entry)) {
        throw new Error(`Invalid roster data: expected object for ${label}`);
      }
      const id = assertString(entry['id'], `${label}.id`);
      if (itemIds.has(id)) {
        throw new Error(`Invalid roster data: duplicate item id "${id}"`);
      }
      itemIds.add(id);
      items.push({
        id,
        name: assertString(entry['name'], `${label}.name`),
        description: assertString(entry['description'], `${label}.description`),
        effects: validateItemEffects(entry['effects'], `${label}.effects`),
      });
    });
  }

  const judgesRaw = raw['judges'];
  if (!Array.isArray(judgesRaw) || judgesRaw.length === 0) {
    throw new Error('Invalid roster data: judges must be a non-empty array');
  }
  const judgeIds = new Set<string>();
  const judges: JudgeDefinition[] = judgesRaw.map((entry, idx) => {
    const label = `judges[${idx}]`;
    if (!isRecord(entry)) {
      throw new Error(`Invalid roster data: expected object for ${label}`);
    }
    const id = assertString(entry['id'], `${label}.id`);
    if (judgeIds.has(id)) {
      throw new Error(`Invalid roster data: duplicate judge id "${id}"`);
    }
    judgeIds.add(id);
    const ruleId = assertString(entry['ruleId'], `${label}.ruleId`);
    if (!VALID_JUDGE_RULES.has(ruleId)) {
      throw new Error(`Invalid roster data: unknown judgeRuleId "${ruleId}" in ${label}`);
    }
    return {
      id,
      name: assertString(entry['name'], `${label}.name`),
      ruleId: ruleId as JudgeRuleId,
      ruleSummary: assertString(entry['ruleSummary'], `${label}.ruleSummary`),
    };
  });

  const juryProfilesRaw = raw['juryProfiles'];
  if (!Array.isArray(juryProfilesRaw) || juryProfilesRaw.length === 0) {
    throw new Error('Invalid roster data: juryProfiles must be a non-empty array');
  }
  const juryProfileIds = new Set<string>();
  const juryProfiles: JuryProfileDefinition[] = juryProfilesRaw.map((entry, idx) => {
    const label = `juryProfiles[${idx}]`;
    if (!isRecord(entry)) {
      throw new Error(`Invalid roster data: expected object for ${label}`);
    }
    const id = assertString(entry['id'], `${label}.id`);
    if (!VALID_JURY_PROFILES.has(id)) {
      throw new Error(`Invalid roster data: unknown juryProfile id "${id}" in ${label}`);
    }
    if (juryProfileIds.has(id)) {
      throw new Error(`Invalid roster data: duplicate juryProfile id "${id}"`);
    }
    juryProfileIds.add(id);
    const targetJuryMultiplier = assertNumber(
      entry['targetJuryMultiplier'],
      `${label}.targetJuryMultiplier`,
    );
    if (targetJuryMultiplier <= 0) {
      throw new Error(`Invalid roster data: ${label}.targetJuryMultiplier must be positive`);
    }
    return {
      id: id as JuryProfileId,
      name: assertString(entry['name'], `${label}.name`),
      summary: assertString(entry['summary'], `${label}.summary`),
      targetJuryMultiplier,
    };
  });

  const jurorTypesRaw = raw['jurorTypes'];
  if (!Array.isArray(jurorTypesRaw) || jurorTypesRaw.length < 5) {
    throw new Error('Invalid roster data: jurorTypes must contain at least 5 entries');
  }
  const jurorTypeIds = new Set<string>();
  const jurorTypes: JurorTypeDefinition[] = jurorTypesRaw.map((entry, idx) => {
    const label = `jurorTypes[${idx}]`;
    if (!isRecord(entry)) {
      throw new Error(`Invalid roster data: expected object for ${label}`);
    }
    const id = assertString(entry['id'], `${label}.id`);
    if (!VALID_JUROR_TYPES.has(id)) {
      throw new Error(`Invalid roster data: unknown jurorType id "${id}" in ${label}`);
    }
    if (jurorTypeIds.has(id)) {
      throw new Error(`Invalid roster data: duplicate jurorType id "${id}"`);
    }
    jurorTypeIds.add(id);
    return {
      id: id as JurorTypeId,
      name: assertString(entry['name'], `${label}.name`),
      shortLabel: assertString(entry['shortLabel'], `${label}.shortLabel`),
      effectSummary: assertString(entry['effectSummary'], `${label}.effectSummary`),
    };
  });

  const witnessTraitsRaw = raw['witnessTraits'];
  if (!Array.isArray(witnessTraitsRaw) || witnessTraitsRaw.length === 0) {
    throw new Error('Invalid roster data: witnessTraits must be a non-empty array');
  }
  const witnessTraitIds = new Set<string>();
  const witnessTraits: WitnessTraitDefinition[] = witnessTraitsRaw.map((entry, idx) => {
    const label = `witnessTraits[${idx}]`;
    if (!isRecord(entry)) {
      throw new Error(`Invalid roster data: expected object for ${label}`);
    }
    const id = assertString(entry['id'], `${label}.id`);
    if (!VALID_WITNESS_TRAITS.has(id)) {
      throw new Error(`Invalid roster data: unknown witnessTrait id "${id}" in ${label}`);
    }
    if (witnessTraitIds.has(id)) {
      throw new Error(`Invalid roster data: duplicate witnessTrait id "${id}"`);
    }
    witnessTraitIds.add(id);
    const trait: WitnessTraitDefinition = {
      id: id as WitnessTraitId,
      name: assertString(entry['name'], `${label}.name`),
      summary: assertString(entry['summary'], `${label}.summary`),
    };
    if (entry['maxWitnessMultiplier'] !== undefined) {
      const mult = assertNumber(
        entry['maxWitnessMultiplier'],
        `${label}.maxWitnessMultiplier`,
      );
      if (mult <= 0) {
        throw new Error(`Invalid roster data: ${label}.maxWitnessMultiplier must be positive`);
      }
      trait.maxWitnessMultiplier = mult;
    }
    return trait;
  });

  const witnessesRaw = raw['witnesses'];
  if (!Array.isArray(witnessesRaw) || witnessesRaw.length === 0) {
    throw new Error('Invalid roster data: witnesses must be a non-empty array');
  }
  const witnessIds = new Set<string>();
  const witnesses: WitnessDefinition[] = witnessesRaw.map((entry, idx) => {
    const label = `witnesses[${idx}]`;
    if (!isRecord(entry)) {
      throw new Error(`Invalid roster data: expected object for ${label}`);
    }
    const id = assertString(entry['id'], `${label}.id`);
    if (witnessIds.has(id)) {
      throw new Error(`Invalid roster data: duplicate witness id "${id}"`);
    }
    witnessIds.add(id);
    const tier = assertString(entry['tier'], `${label}.tier`);
    if (!VALID_TRIAL_TIERS.has(tier)) {
      throw new Error(`Invalid roster data: unknown witness tier "${tier}" in ${label}`);
    }
    const intentsRaw = entry['intents'];
    if (!Array.isArray(intentsRaw) || intentsRaw.length === 0) {
      throw new Error(`Invalid roster data: intents must be non-empty array in ${label}`);
    }
    let phase2Intents: EnemyIntent[] | undefined;
    if (entry['phase2Intents'] !== undefined) {
      const p2Raw = entry['phase2Intents'];
      if (!Array.isArray(p2Raw) || p2Raw.length === 0) {
        throw new Error(`Invalid roster data: phase2Intents must be non-empty array in ${label}`);
      }
      phase2Intents = p2Raw.map((intent, intentIdx) =>
        validateIntent(intent, `${label}.phase2Intents[${intentIdx}]`),
      );
    }
    return {
      id,
      name: assertString(entry['name'], `${label}.name`),
      tier: tier as TrialTier,
      portraitPath: assertString(entry['portraitPath'], `${label}.portraitPath`),
      idleQuote: assertString(entry['idleQuote'], `${label}.idleQuote`),
      caseTitle: assertString(entry['caseTitle'], `${label}.caseTitle`),
      prosecutorName: assertString(entry['prosecutorName'], `${label}.prosecutorName`),
      intents: intentsRaw.map((intent, intentIdx) =>
        validateIntent(intent, `${label}.intents[${intentIdx}]`),
      ),
      ...(phase2Intents !== undefined ? { phase2Intents } : {}),
    };
  });

  const bossTwistsRaw = raw['bossTwists'];
  if (!Array.isArray(bossTwistsRaw) || bossTwistsRaw.length === 0) {
    throw new Error('Invalid roster data: bossTwists must be a non-empty array');
  }
  const bossTwistIds = new Set<string>();
  const bossTwists: BossTwistDefinition[] = bossTwistsRaw.map((entry, idx) => {
    const label = `bossTwists[${idx}]`;
    if (!isRecord(entry)) {
      throw new Error(`Invalid roster data: expected object for ${label}`);
    }
    const id = assertString(entry['id'], `${label}.id`);
    if (!VALID_BOSS_TWISTS.has(id)) {
      throw new Error(`Invalid roster data: unknown bossTwist id "${id}" in ${label}`);
    }
    if (bossTwistIds.has(id)) {
      throw new Error(`Invalid roster data: duplicate bossTwist id "${id}"`);
    }
    bossTwistIds.add(id);
    return {
      id: id as BossTwistId,
      name: assertString(entry['name'], `${label}.name`),
      summary: assertString(entry['summary'], `${label}.summary`),
    };
  });

  const mediaHeadlinesRaw = raw['mediaHeadlines'];
  if (!Array.isArray(mediaHeadlinesRaw) || mediaHeadlinesRaw.length === 0) {
    throw new Error('Invalid roster data: mediaHeadlines must be a non-empty array');
  }
  const mediaHeadlineIds = new Set<string>();
  const mediaHeadlines: MediaHeadlineDefinition[] = mediaHeadlinesRaw.map((entry, idx) => {
    const label = `mediaHeadlines[${idx}]`;
    if (!isRecord(entry)) {
      throw new Error(`Invalid roster data: expected object for ${label}`);
    }
    const id = assertString(entry['id'], `${label}.id`);
    if (!VALID_MEDIA_HEADLINES.has(id)) {
      throw new Error(`Invalid roster data: unknown mediaHeadline id "${id}" in ${label}`);
    }
    if (mediaHeadlineIds.has(id)) {
      throw new Error(`Invalid roster data: duplicate mediaHeadline id "${id}"`);
    }
    mediaHeadlineIds.add(id);
    const headlinesRaw = entry['headlines'];
    if (!Array.isArray(headlinesRaw) || headlinesRaw.length === 0) {
      throw new Error(`Invalid roster data: ${label}.headlines must be a non-empty array`);
    }
    const def: MediaHeadlineDefinition = {
      id: id as MediaHeadlineId,
      headlines: headlinesRaw.map((h, hIdx) => assertString(h, `${label}.headlines[${hIdx}]`)),
      summary: assertString(entry['summary'], `${label}.summary`),
      statTag: assertString(entry['statTag'], `${label}.statTag`),
    };
    const numKeys = [
      'startingDrama',
      'startingContempt',
      'startingEvidence',
      'startingJury',
      'turn1BonusEnergy',
      'witnessMaxMultiplier',
      'targetJuryMultiplier',
      'firstCardBonusJury',
    ] as const;
    for (const key of numKeys) {
      if (entry[key] !== undefined) {
        const val = assertNumber(entry[key], `${label}.${key}`);
        def[key] = val;
      }
    }
    return def;
  });


  const courthouseEventsRaw = raw['courthouseEvents'];
  if (!Array.isArray(courthouseEventsRaw) || courthouseEventsRaw.length === 0) {
    throw new Error('Invalid roster data: courthouseEvents must be a non-empty array');
  }
  const courthouseEventIds = new Set<string>();
  const courthouseEvents: CourthouseEventDefinition[] = courthouseEventsRaw.map((entry, idx) => {
    const label = `courthouseEvents[${idx}]`;
    if (!isRecord(entry)) {
      throw new Error(`Invalid roster data: expected object for ${label}`);
    }
    const id = assertString(entry['id'], `${label}.id`);
    if (!VALID_COURTHOUSE_EVENTS.has(id)) {
      throw new Error(`Invalid roster data: unknown courthouseEvent id "${id}" in ${label}`);
    }
    if (courthouseEventIds.has(id)) {
      throw new Error(`Invalid roster data: duplicate courthouseEvent id "${id}"`);
    }
    courthouseEventIds.add(id);
    const optionsRaw = entry['options'];
    if (!Array.isArray(optionsRaw) || optionsRaw.length === 0) {
      throw new Error(`Invalid roster data: ${label}.options must be a non-empty array`);
    }
    const options: CourthouseEventOptionDef[] = optionsRaw.map((opt, optIdx) => {
      const optLabel = `${label}.options[${optIdx}]`;
      if (!isRecord(opt)) {
        throw new Error(`Invalid roster data: expected object for ${optLabel}`);
      }
      const def: CourthouseEventOptionDef = {
        id: assertString(opt['id'], `${optLabel}.id`),
        label: assertString(opt['label'], `${optLabel}.label`),
        description: assertString(opt['description'], `${optLabel}.description`),
      };
      if (opt['isWalkAway'] !== undefined) {
        if (typeof opt['isWalkAway'] !== 'boolean') {
          throw new Error(`Invalid roster data: ${optLabel}.isWalkAway must be boolean`);
        }
        def.isWalkAway = opt['isWalkAway'];
      }
      if (opt['outcome'] !== undefined) {
        def.outcome = validateEventOutcome(opt['outcome'], `${optLabel}.outcome`);
      }
      if (opt['gamble'] !== undefined) {
        const g = opt['gamble'];
        if (!isRecord(g)) {
          throw new Error(`Invalid roster data: ${optLabel}.gamble must be object`);
        }
        const winChance = assertNumber(g['winChance'], `${optLabel}.gamble.winChance`);
        if (winChance <= 0 || winChance >= 1) {
          throw new Error(`Invalid roster data: ${optLabel}.gamble.winChance must be in (0, 1)`);
        }
        def.gamble = {
          winChance,
          win: validateEventOutcome(g['win'], `${optLabel}.gamble.win`),
          lose: validateEventOutcome(g['lose'], `${optLabel}.gamble.lose`),
        };
      }
      return def;
    });
    return {
      id: id as CourthouseEventId,
      title: assertString(entry['title'], `${label}.title`),
      flavor: assertString(entry['flavor'], `${label}.flavor`),
      options,
    };
  });

  const trialsRaw = raw['trials'];
  if (!Array.isArray(trialsRaw)) {
    throw new Error('Invalid roster data: trials must be an array');
  }
  const trialIds = new Set<string>();
  const trials: TrialDefinition[] = trialsRaw.map((entry, idx) => {
    const label = `trials[${idx}]`;
    if (!isRecord(entry)) {
      throw new Error(`Invalid roster data: expected object for ${label}`);
    }
    const id = assertString(entry['id'], `${label}.id`);
    if (trialIds.has(id)) {
      throw new Error(`Invalid roster data: duplicate trial id "${id}"`);
    }
    trialIds.add(id);
    const tier = assertString(entry['tier'], `${label}.tier`);
    if (!VALID_TRIAL_TIERS.has(tier)) {
      throw new Error(`Invalid roster data: unknown trial tier "${tier}" in ${label}`);
    }
    const intentsRaw = entry['intents'];
    if (!Array.isArray(intentsRaw) || intentsRaw.length === 0) {
      throw new Error(`Invalid roster data: intents must be non-empty array in ${label}`);
    }
    const trialDef: TrialDefinition = {
      id,
      name: assertString(entry['name'], `${label}.name`),
      tier: tier as TrialTier,
      prosecutorName: assertString(entry['prosecutorName'], `${label}.prosecutorName`),
      witnessName: assertString(entry['witnessName'], `${label}.witnessName`),
      targetJuryScore: assertNumber(entry['targetJuryScore'], `${label}.targetJuryScore`),
      maxWitnessCredibility: assertNumber(
        entry['maxWitnessCredibility'],
        `${label}.maxWitnessCredibility`,
      ),
      intents: intentsRaw.map((intent, intentIdx) =>
        validateIntent(intent, `${label}.intents[${intentIdx}]`),
      ),
    };
    if (entry['judgeName'] !== undefined) {
      trialDef.judgeName = assertString(entry['judgeName'], `${label}.judgeName`);
    }
    if (entry['judgeRuleId'] !== undefined) {
      const ruleId = assertString(entry['judgeRuleId'], `${label}.judgeRuleId`);
      if (!VALID_JUDGE_RULES.has(ruleId)) {
        throw new Error(`Invalid roster data: unknown judgeRuleId "${ruleId}" in ${label}`);
      }
      trialDef.judgeRuleId = ruleId as JudgeRuleId;
    }
    if (entry['judgeRuleSummary'] !== undefined) {
      trialDef.judgeRuleSummary = assertString(
        entry['judgeRuleSummary'],
        `${label}.judgeRuleSummary`,
      );
    }
    return trialDef;
  });

  const starterDecksRaw = raw['starterDecks'];
  if (!isRecord(starterDecksRaw)) {
    throw new Error('Invalid roster data: starterDecks must be an object');
  }
  const starterDecks = {} as Record<Archetype, StarterDeckDefinition>;
  for (const arch of archetypes) {
    const deckRaw = starterDecksRaw[arch];
    if (!isRecord(deckRaw)) {
      throw new Error(`Invalid roster data: missing starter deck for archetype "${arch}"`);
    }
    const startingRelicId = assertString(
      deckRaw['startingRelicId'],
      `starterDecks.${arch}.startingRelicId`,
    );
    if (!relicIds.has(startingRelicId)) {
      throw new Error(
        `Invalid roster data: unknown startingRelicId "${startingRelicId}" in starterDecks.${arch}`,
      );
    }
    const idsRaw = deckRaw['cardIds'];
    if (!Array.isArray(idsRaw) || idsRaw.length === 0) {
      throw new Error(`Invalid roster data: cardIds must be non-empty array in starterDecks.${arch}`);
    }
    const deckCardIds = idsRaw.map((cid, cidIdx) => {
      const id = assertString(cid, `starterDecks.${arch}.cardIds[${cidIdx}]`);
      if (!cardIds.has(id)) {
        throw new Error(`Invalid roster data: unknown card id "${id}" in starterDecks.${arch}`);
      }
      return id;
    });
    let randomNeutralCommons: number | undefined;
    if (deckRaw['randomNeutralCommons'] !== undefined) {
      randomNeutralCommons = assertNumber(
        deckRaw['randomNeutralCommons'],
        `starterDecks.${arch}.randomNeutralCommons`,
      );
      if (!Number.isInteger(randomNeutralCommons) || randomNeutralCommons < 0) {
        throw new Error(
          `Invalid roster data: randomNeutralCommons must be a non-negative integer in starterDecks.${arch}`,
        );
      }
    }
    starterDecks[arch] = {
      startingRelicId,
      cardIds: deckCardIds,
      ...(randomNeutralCommons !== undefined ? { randomNeutralCommons } : {}),
    };
  }

  if (cards.length !== meta.cardCount) {
    throw new Error(
      `Invalid roster data: meta.cardCount (${meta.cardCount}) !== actual (${cards.length})`,
    );
  }
  if (relics.length !== meta.relicCount) {
    throw new Error(
      `Invalid roster data: meta.relicCount (${meta.relicCount}) !== actual (${relics.length})`,
    );
  }
  if (trials.length !== meta.trialCount) {
    throw new Error(
      `Invalid roster data: meta.trialCount (${meta.trialCount}) !== actual (${trials.length})`,
    );
  }

  return {
    meta,
    archetypes,
    starterDecks,
    cards,
    sanctionCards,
    relics,
    items,
    judges,
    juryProfiles,
    jurorTypes,
    witnessTraits,
    witnesses,
    bossTwists,
    mediaHeadlines,
    courthouseEvents,
    trials,
  };
}

let cachedRoster: RosterData | null = null;
const cardLookupCache = new WeakMap<RosterData, Map<string, AnyCardDefinition>>();
const upgradedCardCache = new WeakMap<RosterData, Map<string, AnyCardDefinition>>();
const relicLookupCache = new WeakMap<RosterData, Map<string, RelicDefinition>>();

function getRelicLookup(roster: RosterData): Map<string, RelicDefinition> {
  let map = relicLookupCache.get(roster);
  if (!map) {
    map = new Map<string, RelicDefinition>();
    for (const r of roster.relics) map.set(r.id, r);
    relicLookupCache.set(roster, map);
  }
  return map;
}

export function getRelicById(roster: RosterData, relicId: string): RelicDefinition | undefined {
  return getRelicLookup(roster).get(relicId);
}

export function getItemById(roster: RosterData, itemId: string): ItemDefinition | undefined {
  return roster.items.find((i) => i.id === itemId);
}

function getUpgradedCardLookup(roster: RosterData): Map<string, AnyCardDefinition> {
  let map = upgradedCardCache.get(roster);
  if (!map) {
    map = new Map<string, AnyCardDefinition>();
    upgradedCardCache.set(roster, map);
  }
  return map;
}

function getCardLookup(roster: RosterData): Map<string, AnyCardDefinition> {
  let map = cardLookupCache.get(roster);
  if (!map) {
    map = new Map<string, AnyCardDefinition>();
    for (const c of roster.cards) map.set(c.id, c);
    for (const s of roster.sanctionCards) map.set(s.id, s);
    cardLookupCache.set(roster, map);
  }
  return map;
}

export function loadRosterData(): RosterData {
  if (cachedRoster === null) {
    cachedRoster = validateRosterData(rawRosterData);
  }
  return cachedRoster;
}

export function getCardById(roster: RosterData, cardId: string): AnyCardDefinition {
  const card = getCardLookup(roster).get(cardId);
  if (card) return card;
  throw new Error(`Unknown card id: "${cardId}"`);
}

export function upgradeCardDefinition(card: AnyCardDefinition): AnyCardDefinition {
  if (card.type === 'SANCTION') return card;

  const upgradedName = card.name.endsWith('+') ? card.name : `${card.name}+`;
  if ('upgrade' in card && card.upgrade) {
    const nextEffects: CardEffects = {
      ...card.effects,
      ...(card.upgrade.effects ?? {}),
    };
    return {
      ...card,
      name: upgradedName,
      cost: card.upgrade.cost ?? card.cost,
      effects: nextEffects,
    };
  }

  const nextEffects: CardEffects = { ...card.effects };
  if (nextEffects.jury !== undefined && nextEffects.jury > 0) {
    nextEffects.jury += 3;
  } else if (nextEffects.juryPerSanction !== undefined && nextEffects.juryPerSanction > 0) {
    nextEffects.juryPerSanction += 3;
  } else if (nextEffects.block !== undefined && nextEffects.block > 0) {
    nextEffects.block += 3;
  } else if (nextEffects.blockPerSanction !== undefined && nextEffects.blockPerSanction > 0) {
    nextEffects.blockPerSanction += 3;
  } else if (nextEffects.witness !== undefined && nextEffects.witness < 0) {
    nextEffects.witness -= 3;
  } else if (nextEffects.evidence !== undefined && nextEffects.evidence > 0) {
    nextEffects.evidence += 1;
  } else if (nextEffects.drama !== undefined && nextEffects.drama > 0) {
    nextEffects.drama += 10;
  } else if (nextEffects.draw !== undefined && nextEffects.draw > 0) {
    nextEffects.draw += 1;
  }

  return {
    ...card,
    name: upgradedName,
    effects: nextEffects,
  };
}

export function getInstanceCardDef(
  roster: RosterData,
  instance: CardInstance,
): AnyCardDefinition {
  const base = getCardById(roster, instance.cardId);
  if (!instance.upgraded) return base;
  const cache = getUpgradedCardLookup(roster);
  let upgraded = cache.get(instance.cardId);
  if (!upgraded) {
    upgraded = upgradeCardDefinition(base);
    cache.set(instance.cardId, upgraded);
  }
  return upgraded;
}

export function getStarterDeckNeutralPool(
  roster: RosterData,
  archetype: Archetype,
): CardDefinition[] {
  return roster.cards.filter(
    (card) =>
      card.archetype === 'NEUTRAL' &&
      card.cost === 1 &&
      card.rarity === 'COMMON' &&
      !(archetype === 'CHAOS_GREMLIN' && (card.effects.contempt ?? 0) < 0),
  );
}

export function getTrialById(roster: RosterData, trialId: string): TrialDefinition {
  const trial = roster.trials.find((t) => t.id === trialId);
  if (!trial) {
    throw new Error(`Unknown trial id: "${trialId}"`);
  }
  return trial;
}

export function getJudgeById(roster: RosterData, judgeId: string): JudgeDefinition {
  const judge = roster.judges.find((j) => j.id === judgeId);
  if (!judge) {
    throw new Error(`Unknown judge id: "${judgeId}"`);
  }
  return judge;
}

export function getJuryProfileById(
  roster: RosterData,
  profileId: string,
): JuryProfileDefinition {
  const profile = roster.juryProfiles.find((p) => p.id === profileId);
  if (!profile) {
    throw new Error(`Unknown jury profile id: "${profileId}"`);
  }
  return profile;
}

export function getJurorTypeById(
  roster: RosterData,
  jurorTypeId: string,
): JurorTypeDefinition {
  const juror = roster.jurorTypes.find((j) => j.id === jurorTypeId);
  if (!juror) {
    throw new Error(`Unknown juror type id: "${jurorTypeId}"`);
  }
  return juror;
}

export function getWitnessTraitById(
  roster: RosterData,
  traitId: string,
): WitnessTraitDefinition {
  const trait = roster.witnessTraits.find((t) => t.id === traitId);
  if (!trait) {
    throw new Error(`Unknown witness trait id: "${traitId}"`);
  }
  return trait;
}

export function getWitnessById(roster: RosterData, witnessId: string): WitnessDefinition {
  const witness = roster.witnesses.find((w) => w.id === witnessId);
  if (!witness) {
    throw new Error(`Unknown witness id: "${witnessId}"`);
  }
  return witness;
}

export function getBossTwistById(
  roster: RosterData,
  twistId: string,
): BossTwistDefinition {
  const twist = roster.bossTwists.find((t) => t.id === twistId);
  if (!twist) {
    throw new Error(`Unknown boss twist id: "${twistId}"`);
  }
  return twist;
}

export function getMediaHeadlineById(
  roster: RosterData,
  headlineId: string,
): MediaHeadlineDefinition {
  const headline = roster.mediaHeadlines.find((h) => h.id === headlineId);
  if (!headline) {
    throw new Error(`Unknown media headline id: "${headlineId}"`);
  }
  return headline;
}

export function getCourthouseEventById(
  roster: RosterData,
  eventId: string,
): CourthouseEventDefinition {
  const event = roster.courthouseEvents.find((e) => e.id === eventId);
  if (!event) {
    throw new Error(`Unknown courthouse event id: "${eventId}"`);
  }
  return event;
}
