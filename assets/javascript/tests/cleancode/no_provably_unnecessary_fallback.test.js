import { collectSourceFiles, getRelativePath, readFile, tryParseSource, walkAST } from './_utils.js';
import { describe, it } from 'node:test';
import assert from 'node:assert';

const NO_VIOLATIONS = 0;
const NO_FILES = 0;
const ZERO = 0;
const ZERO_BIGINT = 0n;

function isDefinitelyNonNullish(node) {
  switch (node.type) {
    case 'StringLiteral':
    case 'NumericLiteral':
    case 'BooleanLiteral':
    case 'BigIntLiteral':
      return true;
    case 'ArrayExpression':
    case 'ObjectExpression':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression':
    case 'ClassExpression':
    case 'NewExpression':
    case 'TemplateLiteral':
      return true;
    default:
      return false;
  }
}

function isDefinitelyTruthy(node) {
  switch (node.type) {
    case 'StringLiteral':
      return node.value.length > ZERO;
    case 'NumericLiteral':
      return node.value !== ZERO;
    case 'BooleanLiteral':
      return node.value;
    case 'BigIntLiteral':
      return node.value !== ZERO_BIGINT;
    case 'RegExpLiteral':
    case 'ArrayExpression':
    case 'ObjectExpression':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression':
    case 'ClassExpression':
    case 'NewExpression':
      return true;
    default:
      return false;
  }
}

describe('no-provably-unnecessary-fallback', () => {
  const files = collectSourceFiles(['src', 'app', 'lib'], ['.js', '.mjs', '.cjs']);
  if (files.length === NO_FILES) return;

  for (const file of files) {
    it(getRelativePath(file), () => {
      const code = readFile(file);
      if (code.trim().length === NO_FILES) return;

      const ast = tryParseSource(code, ['jsx']);
      if (ast === null) return;

      const violations = [];
      walkAST(ast, (node) => {
        if (node.type !== 'LogicalExpression') return;
        const src = code.slice(node.start, node.end);
        if (node.operator === '??' && isDefinitelyNonNullish(node.left)) {
          violations.push(`  L${node.loc.start.line}: ${src}`);
        }
        if (node.operator === '||' && isDefinitelyTruthy(node.left)) {
          violations.push(`  L${node.loc.start.line}: ${src}`);
        }
      });

      assert.strictEqual(
        violations.length,
        NO_VIOLATIONS,
        `Found unnecessary fallback(s):\n${violations.join('\n')}`,
      );
    });
  }
});
