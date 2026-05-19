import { describe as nodeDescribe, it as nodeIt } from 'node:test';
import assert from 'node:assert';

export const describe: (name: string, fn: () => void) => void = nodeDescribe;
export const it: (name: string, fn: () => void) => void = nodeIt;
export const strictEqual: (actual: unknown, expected: unknown, message?: string) => void =
  assert.strictEqual.bind(assert);
