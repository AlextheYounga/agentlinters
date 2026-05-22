import { collectSourceFiles, getRelativePath, readFile, tryParseSource, walkAST } from './_utils.js';
import { describe, it } from 'node:test';
import assert from 'node:assert';

const NO_VIOLATIONS = 0;
const NO_FILES = 0;

function isFunctionNode(node) {
  return node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression';
}

function isPromiseRejectCall(node) {
  return node.type === 'CallExpression'
    && node.callee.type === 'MemberExpression'
    && !node.callee.computed
    && node.callee.object.type === 'Identifier'
    && node.callee.object.name === 'Promise'
    && node.callee.property.type === 'Identifier'
    && node.callee.property.name === 'reject';
}

function isThrowLike(node) {
  return node.type === 'ThrowStatement'
    || isPromiseRejectCall(node)
    || (node.type === 'AwaitExpression' && isPromiseRejectCall(node.argument));
}

function findSuccessReturns(body) {
  const returns = [];
  let hasThrow = false;

  walkAST(body, (node) => {
    if (node === body || isFunctionNode(node)) return;
    if (node.type === 'ThrowStatement') {
      hasThrow = true;
    }
    if (node.type === 'ReturnStatement' && node.argument && !isThrowLike(node.argument)) {
      returns.push(node);
    }
  });

  if (hasThrow) {
    return [];
  }

  return returns;
}

function findCatchSuccessReturns(node) {
  if (node.type !== 'CallExpression') return [];
  if (node.callee.type !== 'MemberExpression' || node.callee.computed) return [];
  if (node.callee.property.type !== 'Identifier' || node.callee.property.name !== 'catch') return [];

  const [callback] = node.arguments;
  if (!callback || !isFunctionNode(callback)) return [];

  if (callback.body.type === 'BlockStatement') {
    return findSuccessReturns(callback.body);
  }

  if (isThrowLike(callback.body)) {
    return [];
  }

  return [callback.body];
}

describe('no-suspicious-fallback', () => {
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
  if (node.type === 'TryStatement' && node.handler) {
          for (const match of findSuccessReturns(node.handler.body)) {
            violations.push(`  L${match.loc.start.line}: catch recovers to success without rethrow`);
          }
        }

        for (const match of findCatchSuccessReturns(node)) {
          const { line } = match.loc.start;
          violations.push(`  L${line}: .catch() callback returns success without rethrow`);
        }
      });

      assert.strictEqual(
        violations.length,
        NO_VIOLATIONS,
        `Found suspicious fallback(s):\n${violations.join('\n')}`,
      );
    });
  }
});
