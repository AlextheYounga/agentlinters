/* oxlint-disable import/no-named-export */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parse } from '@babel/parser';

const IGNORE_DIRS = new Set(['node_modules', 'dist', 'build', 'coverage', '.next', 'out', 'vendor']);

function walkFiles(dir, files, extensions) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    if (statSync(fullPath).isDirectory()) {
      if (!IGNORE_DIRS.has(entry)) {
        walkFiles(fullPath, files, extensions);
      }
      continue;
    }

    if (extensions.some((ext) => entry.endsWith(ext))) {
      files.push(fullPath);
    }
  }
}

function collectSourceFiles(srcDirs, extensions) {
  const files = [];
  for (const srcDir of srcDirs) {
    walkFiles(join(process.cwd(), srcDir), files, extensions);
  }
  return files;
}

function parseSource(code, parserPlugins) {
  return parse(code, { sourceType: 'unambiguous', plugins: parserPlugins });
}

function tryParseSource(code, parserPlugins) {
  try {
    return parseSource(code, parserPlugins);
  } catch {
    return null;
  }
}

function readFile(filePath) {
  return readFileSync(filePath, 'utf-8');
}

function getRelativePath(filePath) {
  return relative(process.cwd(), filePath);
}

function walkArrayChildren(children, visitor, walkNode) {
  for (const item of children) {
    if (item && typeof item.type === 'string') {
      walkNode(item, visitor);
    }
  }
}

function walkAST(node, visitor) {
  if (!node || typeof node.type !== 'string') return;
  visitor(node);
  for (const key of Object.keys(node)) {
    const child = node[key];
    if (Array.isArray(child)) {
      walkArrayChildren(child, visitor, walkAST);
      continue;
    }
    if (child && typeof child.type === 'string') {
      walkAST(child, visitor);
    }
  }
}

export {
  collectSourceFiles,
  getRelativePath,
  parseSource,
  readFile,
  tryParseSource,
  walkAST,
};
