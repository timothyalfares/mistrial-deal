import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ENGINE_DIR = join(process.cwd(), 'src', 'engine');

const FORBIDDEN_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'react import', regex: /from\s+['"]react['"]/ },
  { label: 'capacitor import', regex: /from\s+['"]@capacitor\// },
  { label: 'window global', regex: /\bwindow\./ },
  { label: 'document global', regex: /\bdocument\./ },
  { label: 'Math.random()', regex: /Math\.random\s*\(/ },
  { label: 'Date.now()', regex: /Date\.now\s*\(/ },
];

describe('Architecture guardrails (src/engine/)', () => {
  it('contains zero DOM, React, Capacitor, or non-deterministic calls', () => {
    const files = readdirSync(ENGINE_DIR).filter((file) => file.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of files) {
      const content = readFileSync(join(ENGINE_DIR, file), 'utf8');
      for (const rule of FORBIDDEN_PATTERNS) {
        if (rule.regex.test(content)) {
          violations.push(`${file} uses forbidden ${rule.label}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
