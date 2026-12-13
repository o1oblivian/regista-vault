// Fails when the shape of src/ drifts from the layout described in docs/ARCHITECTURE.md.
//
//   npm run architecture
//
// Rules (tests are exempt from all of them):
//   1. Layers only point downward. See ALLOWED below: `lib` and `types` import nothing above them, `domain` is
//      pure rules, `db` never reaches into `features` or `services`, and so on.
//   2. No import cycles, between any two files.
//   3. No orphans: every non-test file under src/ is reachable from a route in src/app.
//   4. Files the Supabase edge functions import (Deno) import nothing themselves.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = path.join(ROOT, 'src');
const posix = (p) => p.split(path.sep).join('/');

/** For each top-level folder of src/, the folders its files may import from. A folder may always import itself. */
const ALLOWED = {
  types: ['lib'],
  lib: ['types'],
  config: ['lib'],
  domain: ['lib', 'types'],
  db: ['domain', 'lib', 'types'],
  core: ['components', 'lib', 'types'],
  components: ['core', 'lib', 'types'],
  services: ['config', 'core', 'db', 'domain', 'features', 'lib', 'types'],
  features: ['components', 'config', 'core', 'db', 'domain', 'lib', 'services', 'types'],
  app: ['components', 'config', 'core', 'db', 'domain', 'features', 'lib', 'services', 'types'],
};

/** Folders that hold no application code of their own. */
const SUPPORT_FOLDERS = new Set(['test']);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) out.push(posix(full));
  }
  return out;
}

const isTest = (file) => /\.test\.tsx?$/.test(file);
const relative = (file) => posix(path.relative(ROOT, file));
const areaOf = (file) => posix(path.relative(SRC, file)).split('/')[0];

function specifiersOf(file) {
  const text = fs.readFileSync(file, 'utf8');
  const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const found = [];
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) found.push(node.moduleSpecifier.text);
    else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) found.push(node.moduleSpecifier.text);
    else if (ts.isCallExpression(node) && node.arguments.length >= 1 && ts.isStringLiteral(node.arguments[0])) {
      const callee = node.expression;
      if ((ts.isIdentifier(callee) && callee.text === 'require') || callee.kind === ts.SyntaxKind.ImportKeyword) found.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** The file inside src/ a specifier points at, or null for packages, assets and anything outside src/. */
function resolve(from, specifier) {
  let base;
  if (specifier.startsWith('@/assets/')) return null;
  if (specifier.startsWith('@/')) base = path.join(SRC, specifier.slice(2));
  else if (specifier.startsWith('.')) base = path.resolve(path.dirname(from), specifier);
  else return null;
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) {
    try {
      if (fs.statSync(candidate).isFile() && /\.(ts|tsx)$/.test(candidate)) return posix(candidate);
    } catch {
      // not a file; try the next spelling
    }
  }
  return null;
}

const files = walk(SRC);
const production = files.filter((file) => !isTest(file) && !SUPPORT_FOLDERS.has(areaOf(file)));
const productionSet = new Set(production);
const imports = new Map(); // file -> [resolved src files]
for (const file of files) {
  imports.set(file, [...new Set(specifiersOf(file).map((spec) => resolve(file, spec)).filter(Boolean))]);
}

const problems = [];

// 1. Layers
for (const file of production) {
  const from = areaOf(file);
  const allowed = ALLOWED[from];
  if (!allowed) {
    problems.push(`${relative(file)}: "${from}" is not a known folder of src/. Add it to ALLOWED in scripts/dev/check-architecture.mjs, or move the file.`);
    continue;
  }
  for (const target of imports.get(file)) {
    const to = areaOf(target);
    if (to === from || allowed.includes(to) || SUPPORT_FOLDERS.has(to)) continue;
    problems.push(`${relative(file)} imports ${relative(target)}: "${from}" may not depend on "${to}".`);
  }
}

// 2. Cycles (Tarjan's strongly connected components, over production files)
{
  let counter = 0;
  const index = new Map();
  const low = new Map();
  const onStack = new Set();
  const stack = [];
  const visit = (file) => {
    index.set(file, counter);
    low.set(file, counter);
    counter += 1;
    stack.push(file);
    onStack.add(file);
    for (const next of imports.get(file) ?? []) {
      if (!productionSet.has(next)) continue;
      if (!index.has(next)) {
        visit(next);
        low.set(file, Math.min(low.get(file), low.get(next)));
      } else if (onStack.has(next)) {
        low.set(file, Math.min(low.get(file), index.get(next)));
      }
    }
    if (low.get(file) === index.get(file)) {
      const group = [];
      let member;
      do {
        member = stack.pop();
        onStack.delete(member);
        group.push(member);
      } while (member !== file);
      if (group.length > 1) problems.push(`Import cycle between ${group.length} files:\n    ${group.map(relative).sort().join('\n    ')}`);
    }
  };
  for (const file of production) if (!index.has(file)) visit(file);
}

// 3. Orphans: reachable from a route in src/app (including the tests' subjects, which are never entry points)
{
  const reached = new Set();
  const queue = production.filter((file) => areaOf(file) === 'app');
  for (const file of queue) reached.add(file);
  while (queue.length) {
    for (const next of imports.get(queue.pop()) ?? []) {
      if (!reached.has(next) && productionSet.has(next)) {
        reached.add(next);
        queue.push(next);
      }
    }
  }
  for (const file of production) {
    if (!reached.has(file)) problems.push(`${relative(file)} is not used by any screen. Delete it, or import it where it belongs.`);
  }
}

// 4. Deno edge functions share some of src/. Deno needs explicit extensions and has no "@/" alias or npm packages
//    here, so those files must stand alone.
{
  const functions = path.join(ROOT, 'supabase', 'functions');
  const shared = new Set();
  const stackDirs = [functions];
  while (stackDirs.length) {
    const dir = stackDirs.pop();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stackDirs.push(full);
      else if (entry.name.endsWith('.ts')) {
        for (const spec of specifiersOf(posix(full))) {
          if (!spec.startsWith('.')) continue;
          const target = path.resolve(path.dirname(full), spec);
          if (posix(target).startsWith(`${posix(SRC)}/`)) shared.add(posix(target));
        }
      }
    }
  }
  for (const file of shared) {
    const own = specifiersOf(file);
    if (own.length > 0) problems.push(`${relative(file)} is imported by a Supabase edge function (Deno), so it must import nothing. It imports: ${own.join(', ')}.`);
  }
}

if (problems.length > 0) {
  console.error(`Architecture check failed (${problems.length}):\n`);
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error('\nThe rules are described at the top of scripts/dev/check-architecture.mjs and in docs/ARCHITECTURE.md.');
  process.exit(1);
}
console.log(`Architecture check passed: ${production.length} files, layers respected, no cycles, no orphans.`);
