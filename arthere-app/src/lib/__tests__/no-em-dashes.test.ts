/**
 * REQUIRED DESIGN FEATURES, COPY-1: no em dashes in visitor-facing text.
 * See REQUIRED-DESIGN-FEATURES.md. Reads string literals, templates and JSX
 * text, so code comments are free to use them.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const SRC = path.resolve(__dirname, '../..');
/** Not seen by visitors: admin screens, prototypes, and prompts sent to Claude. */
const SKIP = /^(app\/(admin|concepts|preview)\/|lib\/(claude|event-import)\.ts$)|__tests__/;
const EM_DASH = /\u2014|&mdash;|&#8212;|&#x2014;/i;

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(e.name) ? [full] : [];
  });
}

function emDashes(file: string): string[] {
  const text = fs.readFileSync(file, 'utf8');
  if (!/\u2014|&mdash;|&#8212;|&#x2014;|\\u2014/i.test(text)) return [];
  const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const found: string[] = [];
  const visit = (n: ts.Node) => {
    const isText = ts.isStringLiteralLike(n) || ts.isJsxText(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n);
    if (isText && EM_DASH.test((n as ts.LiteralLikeNode).text)) {
      const line = sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
      found.push(`${path.relative(SRC, file)}:${line}`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return found;
}

describe('REQUIRED DESIGN FEATURES: COPY-1 no em dashes', () => {
  it('visitor-facing text has none', () => {
    const files = sourceFiles(SRC).filter(f => !SKIP.test(path.relative(SRC, f)));
    expect(files.length).toBeGreaterThan(50);
    expect(files.flatMap(emDashes)).toEqual([]);
  });
});
