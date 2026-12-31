import { execSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

// Build strictly Act I demo for itch.io (no Act II access code configured)
execSync('npm run build', {
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_EDITION: 'demo',
    VITE_ACT2_ACCESS_HASH: '',
  },
});

// Strip Act II-only artwork from dist/assets so the web zip stays lean and spoiler-free
const distAssets = join(process.cwd(), 'dist', 'assets');
const act2Assets = [
  'courtroom_bg_act2.jpg',
  'stop_supply.png',
  'witness_fed_1.jpg',
  'witness_fed_2.jpg',
  'witness_fed_3.jpg',
  'witness_fed_4.jpg',
  'witness_fed_5.jpg',
  'witness_fed_6.jpg',
  'witness_fed_b1.jpg',
  'witness_fed_b2.jpg',
  'cards/inv_10.jpg',
  'cards/inv_11.jpg',
  'cards/sho_10.jpg',
  'cards/sho_11.jpg',
  'cards/sto_10.jpg',
  'cards/sto_11.jpg',
  'cards/cha_10.jpg',
  'cards/cha_11.jpg',
  'cards/neu_13.jpg',
  'cards/neu_14.jpg',
  'cards/snc_02.jpg',
  'items',
];

let removed = 0;
for (const rel of act2Assets) {
  const full = join(distAssets, rel);
  if (existsSync(full)) {
    rmSync(full, { recursive: true, force: true });
    removed++;
  }
}

console.log(`build:itch complete — stripped ${removed} Act II asset(s) from dist/assets/`);
