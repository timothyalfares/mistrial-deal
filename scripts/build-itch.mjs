import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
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

const distDir = join(process.cwd(), 'dist');
const distAssets = join(distDir, 'assets');

// Remove macOS metadata files copied from public/
function removeJunkFiles(dir) {
  let count = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      count += removeJunkFiles(full);
    } else if (entry.name === '.DS_Store' || entry.name === 'Thumbs.db') {
      rmSync(full, { force: true });
      count++;
    }
  }
  return count;
}

const removedJunk = removeJunkFiles(distDir);

// Strip Act II-only artwork and web-only social preview image from dist/assets
const strippedAssets = [
  'og-banner-1200x630.jpg',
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
for (const rel of strippedAssets) {
  const full = join(distAssets, rel);
  if (existsSync(full)) {
    rmSync(full, { recursive: true, force: true });
    removed++;
  }
}

// Package a fresh itch.io upload zip with index.html at the archive root
const promoDir = join(process.cwd(), 'promo');
mkdirSync(promoDir, { recursive: true });
const zipPath = join(promoDir, 'mistrial-deal-itch.zip');
if (existsSync(zipPath)) {
  rmSync(zipPath, { force: true });
}
execSync(`zip -r -X -q "${zipPath}" .`, { cwd: distDir, stdio: 'inherit' });

console.log(
  `build:itch complete — stripped ${removed} asset(s) & ${removedJunk} metadata file(s); packaged ${zipPath}`,
);
