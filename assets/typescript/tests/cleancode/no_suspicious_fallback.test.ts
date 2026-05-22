/* oxlint-disable typescript/prefer-readonly-parameter-types */

import { collectSourceFiles, getRelativePath, readFile, tryParseSource, walkAST } from './_utils.ts';
import { describe, it, strictEqual } from './_test.ts';

type AstNode = Parameters<typeof walkAST> extends [unknown, infer Visitor]
  ? Visitor extends (node: infer NodeType) => void
    ? NodeType
    : never
  : never;

type FunctionNode = Readonly<Extract<AstNode, { type: 'FunctionExpression' | 'ArrowFunctionExpression' }>>;
type CallExpressionNode = Readonly<Extract<AstNode, { type: 'CallExpression' }>>;
type BlockStatementNode = Readonly<Extract<AstNode, { type: 'BlockStatement' }>>;
type ReturnStatementNode = Readonly<Extract<AstNode, { type: 'ReturnStatement' }>>;
const NO_VIOLATIONS = 0;
const NO_FILES = 0;

function isFunctionNode(node: Readonly<AstNode>): node is FunctionNode {
  return node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression';
}

function isPromiseRejectCall(node: Readonly<AstNode>): node is CallExpressionNode {
  return node.type === 'CallExpression'
    && node.callee.type === 'MemberExpression'
    && !node.callee.computed
    && node.callee.object.type === 'Identifier'
    && node.callee.object.name === 'Promise'
    && node.callee.property.type === 'Identifier'
    && node.callee.property.name === 'reject';
}

function isThrowLike(node: Readonly<AstNode>): boolean {
  return node.type === 'ThrowStatement'
    || isPromiseRejectCall(node)
    || (node.type === 'AwaitExpression' && isPromiseRejectCall(node.argument));
}

function isCatchCall(node: Readonly<AstNode>): node is CallExpressionNode {
  return node.type === 'CallExpression'
    && node.callee.type === 'MemberExpression'
    && !node.callee.computed
    && node.callee.property.type === 'Identifier'
    && node.callee.property.name === 'catch';
}

function getCatchCallback(node: CallExpressionNode): AstNode | null {
  if (node.arguments.length === NO_FILES) {
    return null;
  }

  const [callback] = node.arguments;
  if (!isFunctionNode(callback)) {
    return null;
  }

  return callback;
}

function findSuccessReturns(body: Readonly<BlockStatementNode>): ReturnStatementNode[] {
  const returns: ReturnStatementNode[] = [];

  walkAST(body, (node) => {
    if (node === body || isFunctionNode(node)) return;
    if (node.type === 'ThrowStatement') {
      return;
    }
    if (node.type === 'ReturnStatement' && node.argument && !isThrowLike(node.argument)) {
      returns.push(node);
    }
  });

  return returns;
}

function findCatchSuccessReturns(node: Readonly<AstNode>): AstNode[] {
  if (!isCatchCall(node)) return [];

  const callback = getCatchCallback(node);
  if (callback === null) return [];

  if (callback.body.type === 'BlockStatement') {
    return findSuccessReturns(callback.body);
  }

  if (isThrowLike(callback.body)) {
    return [];
  }

  return [callback.body];
}

describe('no-suspicious-fallback', () => {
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

      strictEqual(
        violations.length,
        NO_VIOLATIONS,
        `Found suspicious fallback(s):\n${violations.join('\n')}`,
      );
    });
  }
});
