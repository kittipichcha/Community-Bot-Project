import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseStrictJson } from '../../packages/contracts/codegen/boundary-validator.mjs';
import { REPO_ROOT, walkWorkspaceFiles, parseCliArgs, emitCliResult } from './shared.mjs';

const __filename = fileURLToPath(import.meta.url);

const SPACE_INDENTED_EXTENSIONS = new Set([
  '.js',
  '.cjs',
  '.mjs',
  '.ts',
  '.tsx',
  '.jsx',
  '.py',
  '.json',
  '.yaml',
  '.yml',
  '.toml',
  '.sh',
  '.css',
  '.html',
  '.sql',
  '.prisma',
]);

const CONFLICT_MARKER_REGEX = new RegExp(
  `^(?:${'<'.repeat(7)}(?: |$)|${'='.repeat(7)}$|${'>'.repeat(7)}(?: |$))`,
);

function checkFormatting(options = {}) {
  const rootDir = path.resolve(options.rootDir || REPO_ROOT);
  const strictLf = Boolean(options.strictLf);
  const errors = [];

  const gitattributesPath = path.join(rootDir, '.gitattributes');
  if (!fs.existsSync(gitattributesPath)) {
    errors.push({
      code: 'MISSING_GITATTRIBUTES_LF',
      file: '.gitattributes',
      line: 1,
      message: 'Missing .gitattributes with "* text=auto eol=lf" rule at repository root.',
    });
  } else {
    const rawGitAttr = fs.readFileSync(gitattributesPath, 'utf8');
    if (!/^\*\s+text=auto\s+eol=lf\b/m.test(rawGitAttr)) {
      errors.push({
        code: 'MISSING_GITATTRIBUTES_LF',
        file: '.gitattributes',
        line: 1,
        message: 'Expected .gitattributes to declare "* text=auto eol=lf".',
      });
    }
  }

  const files = walkWorkspaceFiles(rootDir);
  for (const { absPath, relPath } of files) {
    const buf = fs.readFileSync(absPath);
    if (buf.includes(0x00)) {
      errors.push({
        code: 'INVALID_UTF8',
        file: relPath,
        line: 1,
        message: `Embedded NUL byte rejected in ${relPath}.`,
      });
      continue;
    }

    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      errors.push({
        code: 'INVALID_UTF8',
        file: relPath,
        line: 1,
        message: `Malformed UTF-8 byte sequence rejected in ${relPath}.`,
      });
      continue;
    }

    if (text.length === 0) continue;

    if (strictLf && text.includes('\r')) {
      const firstCrLine = text.slice(0, text.indexOf('\r')).split('\n').length;
      errors.push({
        code: 'CRLF_LINE_ENDING',
        file: relPath,
        line: firstCrLine,
        message: `CRLF line ending found in ${relPath}:${firstCrLine}; expected LF.`,
      });
    }

    if (!text.endsWith('\n')) {
      const totalLines = text.replace(/\r\n/g, '\n').split('\n').length;
      errors.push({
        code: 'MISSING_EOF_NEWLINE',
        file: relPath,
        line: totalLines,
        message: `Missing trailing newline at end of ${relPath}.`,
      });
    }

    const normalized = text.replace(/\r\n/g, '\n');
    const lines = normalized.endsWith('\n') ? normalized.slice(0, -1).split('\n') : normalized.split('\n');
    const ext = path.extname(relPath).toLowerCase();
    const checkTabs = SPACE_INDENTED_EXTENSIONS.has(ext);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineNo = i + 1;

      if (CONFLICT_MARKER_REGEX.test(line)) {
        errors.push({
          code: 'MERGE_CONFLICT_MARKER',
          file: relPath,
          line: lineNo,
          message: `Unresolved merge conflict marker in ${relPath}:${lineNo}.`,
        });
      }

      if (/[ \t]+$/.test(line)) {
        errors.push({
          code: 'TRAILING_WHITESPACE',
          file: relPath,
          line: lineNo,
          message: `Trailing whitespace in ${relPath}:${lineNo}.`,
        });
      }

      if (checkTabs && /^[ ]*\t/.test(line)) {
        errors.push({
          code: 'TAB_INDENTATION',
          file: relPath,
          line: lineNo,
          message: `Leading tab indentation in ${relPath}:${lineNo}; use spaces.`,
        });
      }
    }

    if (ext === '.json' || /^packages\/shared-config\/[^/]+\.ya?ml$/.test(relPath)) {
      const parsed = parseStrictJson(normalized, { maxBytes: 32 * 1024 * 1024, maxDepth: 64 });
      if (!parsed.ok) {
        errors.push({
          code: 'INVALID_JSON',
          file: relPath,
          line: 1,
          message: `Invalid strict JSON in ${relPath}: ${parsed.message}`,
        });
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    checkedFiles: files.length,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = parseCliArgs();
  const result = checkFormatting({ rootDir: args.rootDir, strictLf: args.strictLf });
  emitCliResult(result, { json: args.json, label: 'Formatting check' });
}

export { checkFormatting };
