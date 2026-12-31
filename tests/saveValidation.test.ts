import { describe, expect, it } from 'vitest';
import { loadRosterData } from '../src/engine/dataLoader';
import { createRunState, dispatchRun } from '../src/engine/run';
import {
  parseRunEnvelope,
  RUN_SAVE_SCHEMA_VERSION,
  sanitizeAssetPath,
  serializeRunEnvelope,
  validateSavedRunState,
} from '../src/engine/saveValidation';

const roster = loadRosterData();

describe('Security hardening — save validation & asset sanitization', () => {
  it('accepts valid local /assets/ and ./assets/ paths and blocks external URLs, traversal, and scripts', () => {
    expect(sanitizeAssetPath('/assets/witness_brenda.jpg')).toBe('/assets/witness_brenda.jpg');
    expect(sanitizeAssetPath('./assets/witness_brenda.jpg')).toBe('./assets/witness_brenda.jpg');
    expect(sanitizeAssetPath('https://evil.example/track.png')).toBeNull();
    expect(sanitizeAssetPath('//evil.example/x.png')).toBeNull();
    expect(sanitizeAssetPath('javascript:alert(1)')).toBeNull();
    expect(sanitizeAssetPath('data:image/svg+xml,<svg/>')).toBeNull();
    expect(sanitizeAssetPath('/assets/../secret.txt')).toBeNull();
    expect(sanitizeAssetPath('./assets/../secret.txt')).toBeNull();
    expect(sanitizeAssetPath('/assets/foo bar.jpg')).toBeNull();
    expect(sanitizeAssetPath(null)).toBeNull();
  });

  it('validates a real in-progress MAP and COMBAT RunState cleanly', () => {
    const mapRun = createRunState(roster, { seed: 42, archetype: 'INVESTIGATOR' }).state;
    const validatedMap = validateSavedRunState(JSON.parse(JSON.stringify(mapRun)), roster);
    expect(validatedMap).not.toBeNull();
    expect(validatedMap?.difficulty).toBe('STANDARD');

    const combatRun = dispatchRun(mapRun, { type: 'SELECT_NODE', nodeId: 'node_m1' }, roster).state;
    const validatedCombat = validateSavedRunState(JSON.parse(JSON.stringify(combatRun)), roster);
    expect(validatedCombat).not.toBeNull();
    expect(validatedCombat?.activeCombat?.trialId).toBe('trial_01');
  });

  it('strips untrusted witnessPortrait URLs from tampered combat saves', () => {
    const mapRun = createRunState(roster, { seed: 43, archetype: 'SHOWMAN' }).state;
    const combatRun = dispatchRun(mapRun, { type: 'SELECT_NODE', nodeId: 'node_m1' }, roster).state;
    const tampered = JSON.parse(JSON.stringify(combatRun)) as Record<string, unknown>;
    (tampered['activeCombat'] as Record<string, unknown>)['witnessPortrait'] =
      'https://attacker.example/pixel.png';

    const validated = validateSavedRunState(tampered, roster);
    expect(validated).not.toBeNull();
    expect(validated?.activeCombat?.witnessPortrait).toBeNull();
  });

  it('rejects corrupted, ended, or tampered saves with unknown card/relic IDs', () => {
    const base = createRunState(roster, { seed: 44, archetype: 'STONEWALL' }).state;

    expect(validateSavedRunState(null, roster)).toBeNull();
    expect(validateSavedRunState({ ...base, phase: 'RUN_VICTORY' }, roster)).toBeNull();
    expect(validateSavedRunState({ ...base, archetype: 'HACKER' }, roster)).toBeNull();
    expect(validateSavedRunState({ ...base, deckCardIds: ['evil_card'] }, roster)).toBeNull();
    expect(validateSavedRunState({ ...base, relicIds: ['evil_relic'] }, roster)).toBeNull();
    expect(validateSavedRunState({ ...base, maxSweat: 0 }, roster)).toBeNull();
    expect(validateSavedRunState({ ...base, phase: 'COMBAT', activeCombat: null }, roster)).toBeNull();
  });

  it('defaults missing difficulty and event fields on older saves safely', () => {
    const base = JSON.parse(
      JSON.stringify(createRunState(roster, { seed: 45, archetype: 'CHAOS_GREMLIN' }).state),
    ) as Record<string, unknown>;
    delete base['difficulty'];
    delete base['eventTitle'];
    delete base['eventFlavor'];
    delete base['eventResult'];

    const validated = validateSavedRunState(base, roster);
    expect(validated).not.toBeNull();
    expect(validated?.difficulty).toBe('STANDARD');
    expect(validated?.eventTitle).toBeNull();
    expect(validated?.eventResult).toBeNull();
  });

  it('writes schema version 2, migrates v0/v1 saves, and discards unknown versions', () => {
    const runState = createRunState(roster, { seed: 46, archetype: 'INVESTIGATOR' }).state;
    const serialized = serializeRunEnvelope(runState, [], 7);
    const parsedRaw = JSON.parse(serialized) as Record<string, unknown>;
    expect(parsedRaw['version']).toBe(RUN_SAVE_SCHEMA_VERSION);
    expect(RUN_SAVE_SCHEMA_VERSION).toBe(2);

    const loaded = parseRunEnvelope(serialized, roster);
    expect(loaded).not.toBeNull();
    expect(loaded?.version).toBe(2);
    expect(loaded?.actionSeq).toBe(7);

    // Legacy v0 envelope without `version` migrates cleanly to v2
    const legacy = JSON.stringify({ runState, lastCombatEvents: [], actionSeq: 3 });
    const migrated = parseRunEnvelope(legacy, roster);
    expect(migrated).not.toBeNull();
    expect(migrated?.version).toBe(2);
    expect(migrated?.actionSeq).toBe(3);

    // v1 envelope migrates cleanly to v2
    const v1 = JSON.stringify({ version: 1, runState, lastCombatEvents: [], actionSeq: 5 });
    const migratedV1 = parseRunEnvelope(v1, roster);
    expect(migratedV1).not.toBeNull();
    expect(migratedV1?.version).toBe(2);
    expect(migratedV1?.actionSeq).toBe(5);

    // Unknown future schema version is discarded safely
    const future = JSON.stringify({ version: 99, runState, lastCombatEvents: [], actionSeq: 0 });
    expect(parseRunEnvelope(future, roster)).toBeNull();
  });
});
