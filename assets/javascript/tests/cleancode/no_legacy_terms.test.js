import { collectSourceFiles, getRelativePath, readFile } from './_utils.js';
import { describe, it } from 'node:test';
import assert from 'node:assert';

const NO_FILES = 0;
const LEGACY_TERMS = ['legacy', 'temporary', 'hack', 'workaround', 'backcompat', 'deprecated'];

function termsInLine(line) {
  const lower = line.toLowerCase();
  return LEGACY_TERMS.filter((t) => lower.includes(t));
}

describe('no-legacy-terms', () => {
  const files = collectSourceFiles(['src', 'app', 'lib'], ['.js', '.mjs', '.cjs']);
  if (files.length === NO_FILES) return;

  const allViolations = [];

  for (const file of files) {
    const code = readFile(file);
    const rel = getRelativePath(file);

    for (const [i, line] of code.split('\n').entries()) {
      const terms = termsInLine(line);
      if (!terms.length) continue;
      allViolations.push(`  ${rel}:${i + 1}: ${line.trim()} [${terms.join(', ')}]`);
    }
  }

  it('legacy terms', () => {
    assert.strictEqual(
      allViolations.length,
      0,
      `Legacy-language terms found:\n${allViolations.join('\n')}`,
    );
  });
});
