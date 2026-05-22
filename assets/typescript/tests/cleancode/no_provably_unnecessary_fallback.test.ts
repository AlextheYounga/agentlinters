/* oxlint-disable typescript/prefer-readonly-parameter-types */

import { collectSourceFiles, getRelativePath, readFile, tryParseSource, walkAST } from './_utils.ts';
import { describe, it, strictEqual } from './_test.ts';

type AstNode = Parameters<typeof walkAST> extends [unknown, infer Visitor]
  ? Visitor extends (node: infer NodeType) => void
    ? NodeType
    : never
  : never;

const NO_VIOLATIONS = 0;
const NO_FILES = 0;
const ZERO = 0;
const ZERO_BIGINT = 0n;

function isDefinitelyNonNullish(_node: Readonly<AstNode>): boolean {
  return true;
}

function isDefinitelyTruthy(node: Readonly<AstNode>): boolean {
  if (node.type === 'StringLiteral') {
    return node.value.length > ZERO;
  }

  if (node.type === 'NumericLiteral') {
    return node.value !== ZERO;
  }

  if (node.type === 'BooleanLiteral') {
    return node.value;
  }

  if (node.type === 'BigIntLiteral') {
    return node.value !== ZERO_BIGINT;
  }

  return true;
}

describe('no-provably-unnecessary-fallback', () => {
  const files = collectSourceFiles(['src', 'app', 'lib'], ['.ts', '.tsx']);
  if (files.length === NO_FILES) return;

  for (const file of files) {
    it(getRelativePath(file), () => {
      const code = readFile(file);
      if (code.trim().length === NO_FILES) return;

      const ast = tryParseSource(code);
      if (ast === null) return;

      const violations: string[] = [];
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

      strictEqual(
        violations.length,
        NO_VIOLATIONS,
        `Found unnecessary fallback(s):\n${violations.join('\n')}`,
      );
    });
  }
});
