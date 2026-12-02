import { promises as fs } from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { PROFILES } from './profiles.js';

// ---- Tunable configuration -------------------------------------------------

// Tier 1: keyword -> points (matched against file/directory name tokens).
export const PATH_WEIGHTS = {
  auth: 12, token: 12, secret: 12, payment: 12, admin: 10, crypto: 9, login: 9,
  session: 8, upload: 8, middleware: 6, sql: 6, db: 6, config: 6, settings: 6,
  handler: 5, controller: 5, routes: 5, media: 4, views: 3, api: 3
};

// Tier 1: ignored for every language (profiles add their own).
export const SHARED_IGNORE_DIRS = [
  'tests', 'test', '__tests__', 'spec', 'migrations', 'node_modules', 'venv', '.venv',
  'vendor', 'target', 'build', 'dist', 'bin', 'obj', '__pycache__', '.git'
];
export const SHARED_IGNORE_GLOBS = ['*_test.*', 'test_*.*', '*.spec.*', '*.min.js'];

export const LIMITS = { maxFileBytes: 1024 * 1024, maxFiles: 50_000, toolTimeoutMs: 60_000, toolMaxBuffer: 64 * 1024 * 1024, maxErrors: 20 };
export const DEFAULT_TOP_N = 20;
const MAX_TOP_N = 500;

// ---- Helpers ---------------------------------------------------------------

const toPosix = (p) => p.split(path.sep).join('/');
const isInside = (root, target) => target === root || target.startsWith(root + path.sep);

function globToRegex(glob) {
  const body = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\u0000/g, '.*');
  return { re: new RegExp(`^${body}$`, 'i'), slash: glob.includes('/') };
}
function matchesAnyGlob(globs, rel, base) {
  return globs.some((g) => g.re.test(g.slash ? rel : base));
}

function pathTokens(segment) {
  const stem = segment.replace(/\.[^.]*$/, '');
  return stem.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean).map((t) => t.toLowerCase());
}
const stemOf = (t) => (t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t);

export function scorePath(rel, weights = PATH_WEIGHTS) {
  const tokens = rel.split('/').flatMap(pathTokens).map(stemOf);
  const reasons = [];
  let score = 0;
  for (const [keyword, points] of Object.entries(weights)) {
    const k = stemOf(keyword);
    if (tokens.some((t) => t === k || (k.length >= 4 && t.startsWith(k)))) { score += points; reasons.push(`path:${keyword}`); }
  }
  return { score, reasons };
}

function compileProfile(profile) {
  const rx = (p, extra) => new RegExp(p.pattern, [...new Set(`${p.flags ?? ''}${extra}`)].join(''));
  return {
    ...profile,
    exts: new Set(profile.extensions.map((e) => e.toLowerCase())),
    ignoreDirs: new Set([...SHARED_IGNORE_DIRS, ...(profile.ignore_dirs ?? [])].map((d) => d.toLowerCase())),
    ignoreGlobs: [...SHARED_IGNORE_GLOBS, ...(profile.ignore_globs ?? [])].map(globToRegex),
    sensitive: (profile.sensitive_patterns ?? []).map((p) => ({ ...p, label: p.label ?? p.pattern, re: rx(p, 'gu') })),
    entry: (profile.entrypoint_patterns ?? []).map((p) => ({ ...p, label: p.label ?? p.pattern, re: rx(p, 'mu'), pathRe: p.path_regex ? new RegExp(p.path_regex) : null }))
  };
}

function countMatches(re, text) {
  re.lastIndex = 0;
  let n = 0;
  while (re.exec(text) !== null) { n += 1; if (re.lastIndex === 0 || n > 10_000) break; }
  return n;
}

function stripComments(text, prefixes) {
  if (!prefixes?.length) return text;
  return text.split(/\r?\n/).filter((line) => { const t = line.trimStart(); return !prefixes.some((p) => t.startsWith(p)); }).join('\n');
}

const getPath = (obj, dotted) => (dotted ? dotted.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj) : obj);

// ---- Tier 4: external tools (interface only) ---------------------------------

function defaultRunTool(command, { cwd, timeout }) {
  return new Promise((resolve) => {
    execFile(command[0], command.slice(1), { cwd, timeout, maxBuffer: LIMITS.toolMaxBuffer, shell: false, windowsHide: true }, (error, stdout) => {
      if (!error) return resolve({ code: 0, stdout });
      if (error.code === 'ENOENT') return resolve({ missing: true });
      if (error.killed || error.signal) return resolve({ failed: 'timeout or killed' });
      resolve({ code: typeof error.code === 'number' ? error.code : -1, stdout });
    });
  });
}

async function runExternalTools(compiled, filesByLang, rootReal, scoreFor, summary, runTool) {
  const done = new Map(); // tool name -> parsed issue list | null
  for (const profile of compiled) {
    const tool = profile.external_tool;
    const files = filesByLang.get(profile.name);
    if (!tool || !files?.length) continue;
    if (!done.has(tool.name)) {
      let issues = null;
      const command = tool.command.flatMap((a) => (a === '{files}' ? files.map((f) => f.abs) : [a.replace('{root}', rootReal)]));
      if (tool.command.includes('{files}') ? files.length : true) {
        const res = await runTool(command, { cwd: tool.cwd ? tool.cwd.replace('{root}', rootReal) : undefined, timeout: LIMITS.toolTimeoutMs });
        if (res.missing) summary.unavailable.push(`${tool.name}: unavailable`);
        else if (res.failed) summary.unavailable.push(`${tool.name}: failed (${res.failed})`);
        else if (!(tool.ok_exit_codes ?? [0]).includes(res.code)) summary.unavailable.push(`${tool.name}: failed (exit ${res.code})`);
        else {
          try { issues = { tool, list: getPath(JSON.parse(res.stdout || 'null'), tool.results_path) }; if (!Array.isArray(issues.list)) throw new Error('not an array'); }
          catch { issues = null; summary.unavailable.push(`${tool.name}: failed (unreadable output)`); }
        }
      }
      done.set(tool.name, issues);
    }
    const issues = done.get(tool.name);
    if (!issues) continue;
    const perFile = new Map();
    for (const item of issues.list) {
      const file = getPath(item, tool.file_field);
      const sev = String(getPath(item, tool.severity_field) ?? '').toUpperCase();
      if (typeof file !== 'string') continue;
      const abs = path.resolve(rootReal, file);
      const rec = perFile.get(abs) ?? { points: 0, sev: {} };
      rec.points += tool.severity_points?.[sev] ?? 0;
      rec.sev[sev] = (rec.sev[sev] ?? 0) + 1;
      perFile.set(abs, rec);
    }
    for (const f of files) {
      const rec = perFile.get(f.abs);
      if (!rec || rec.points === 0) continue;
      const detail = Object.entries(rec.sev).map(([s, n]) => `${s} x${n}`).join(', ');
      scoreFor(f, Math.min(rec.points, tool.max_points ?? 30), `tool:${tool.name} ${detail}`);
    }
  }
}

// ---- Main ------------------------------------------------------------------

export async function prioritizeFiles(input = {}, options = {}) {
  if (!input || typeof input.root !== 'string' || !input.root) throw new TypeError('root must be a non-empty string');
  const topN = input.top_n ?? DEFAULT_TOP_N;
  if (!Number.isInteger(topN) || topN < 1 || topN > MAX_TOP_N) throw new RangeError(`top_n must be an integer between 1 and ${MAX_TOP_N}`);
  for (const key of ['languages', 'extensions']) {
    if (input[key] !== undefined && (!Array.isArray(input[key]) || input[key].some((v) => typeof v !== 'string'))) throw new TypeError(`${key} must be an array of strings`);
  }
  const rootReal = await fs.realpath(path.resolve(input.root)).catch(() => { throw new Error('root does not exist or is not accessible'); });
  if (!(await fs.stat(rootReal)).isDirectory()) throw new Error('root must be a directory');

  const allProfiles = (options.profiles ?? PROFILES).map(compileProfile);
  const wanted = input.languages?.map((l) => l.toLowerCase());
  const profiles = wanted ? allProfiles.filter((p) => wanted.includes(p.name) || (p.aliases ?? []).some((a) => wanted.includes(a.toLowerCase()))) : allProfiles;
  const extOverride = input.extensions?.map((e) => (e.startsWith('.') ? e : `.${e}`).toLowerCase());
  const profileByExt = new Map();
  for (const p of profiles) for (const e of p.exts) if (!profileByExt.has(e)) profileByExt.set(e, p);
  const runTool = options.runTool ?? defaultRunTool;

  const summary = {
    root_scanned: true, languages_detected: {}, files_considered: 0, files_scored: 0,
    skipped: { ignored: 0, ignored_dirs: 0, too_large: 0, unreadable: 0, symlink_outside_root: 0, excluded_by_filter: 0, unknown_extension: 0 },
    unknown_extensions: {}, unavailable: [], errors: [], truncated: false
  };
  const note = (msg) => { if (summary.errors.length < LIMITS.maxErrors) summary.errors.push(msg); };

  // Walk: collect candidates, skipping ignored dirs and symlinks that leave root.
  const candidates = [];
  const sharedDirs = new Set(SHARED_IGNORE_DIRS.map((d) => d.toLowerCase()));
  const sharedGlobs = SHARED_IGNORE_GLOBS.map(globToRegex);
  async function walk(dirAbs) {
    let entries;
    try { entries = await fs.readdir(dirAbs, { withFileTypes: true }); } catch (e) { summary.skipped.unreadable += 1; note(`readdir ${toPosix(path.relative(rootReal, dirAbs)) || '.'}: ${e.code ?? 'error'}`); return; }
    for (const entry of entries) {
      if (candidates.length >= LIMITS.maxFiles) { summary.truncated = true; return; }
      const abs = path.join(dirAbs, entry.name);
      const rel = toPosix(path.relative(rootReal, abs));
      let isDir = entry.isDirectory();
      let isFile = entry.isFile();
      let real = abs;
      if (entry.isSymbolicLink()) {
        try { real = await fs.realpath(abs); } catch { summary.skipped.unreadable += 1; continue; }
        if (!isInside(rootReal, real)) { summary.skipped.symlink_outside_root += 1; continue; }
        const st = await fs.stat(real).catch(() => null);
        if (!st) continue;
        if (st.isDirectory()) continue; // never follow directory symlinks (avoids loops)
        isFile = st.isFile(); isDir = false;
      }
      if (isDir) {
        if (sharedDirs.has(entry.name.toLowerCase())) { summary.skipped.ignored_dirs += 1; continue; }
        await walk(abs);
      } else if (isFile) {
        candidates.push({ abs, real, rel, base: entry.name });
      }
    }
  }
  await walk(rootReal);

  const filesByLang = new Map();
  const scored = [];
  for (const c of candidates) {
    const ext = path.extname(c.base).toLowerCase();
    if (sharedGlobs.length && matchesAnyGlob(sharedGlobs, c.rel, c.base)) { summary.skipped.ignored += 1; continue; }
    if (extOverride && !extOverride.includes(ext)) { summary.skipped.excluded_by_filter += 1; continue; }
    const profile = profileByExt.get(ext);
    if (!profile) {
      if (wanted && allProfiles.some((p) => p.exts.has(ext))) { summary.skipped.excluded_by_filter += 1; continue; }
      summary.skipped.unknown_extension += 1;
      const key = ext || '(none)';
      summary.unknown_extensions[key] = (summary.unknown_extensions[key] ?? 0) + 1;
      continue;
    }
    const segs = c.rel.split('/').slice(0, -1).map((s) => s.toLowerCase());
    if (segs.some((s) => profile.ignoreDirs.has(s)) || matchesAnyGlob(profile.ignoreGlobs, c.rel, c.base)) { summary.skipped.ignored += 1; continue; }
    summary.files_considered += 1;
    summary.languages_detected[profile.name] = (summary.languages_detected[profile.name] ?? 0) + 1;
    const rec = { ...c, language: profile.name, score: 0, reasons: [] };
    scored.push(rec);
    if (!filesByLang.has(profile.name)) filesByLang.set(profile.name, []);
    filesByLang.get(profile.name).push(rec);
  }

  const scoreFor = (rec, points, reason) => { rec.score += points; rec.reasons.push(reason); };
  const profileOf = new Map(profiles.map((p) => [p.name, p]));

  for (const rec of scored) {
    const profile = profileOf.get(rec.language);
    // Tier 1
    const t1 = scorePath(rec.rel, options.pathWeights ?? PATH_WEIGHTS);
    for (const r of t1.reasons) scoreFor(rec, (options.pathWeights ?? PATH_WEIGHTS)[r.slice(5)], r);
    // Tiers 2 & 3 (single read per file)
    let size;
    try { size = (await fs.stat(rec.real)).size; } catch { summary.skipped.unreadable += 1; note(`stat ${rec.rel}: error`); continue; }
    if (size > LIMITS.maxFileBytes) { summary.skipped.too_large += 1; continue; }
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(await fs.readFile(rec.real)); }
    catch (e) { summary.skipped.unreadable += 1; note(`read ${rec.rel}: ${e.code ?? 'invalid encoding'}`); continue; }
    const code = stripComments(text, profile.comment_prefixes);
    for (const p of profile.sensitive) {
      const n = countMatches(p.re, code);
      if (n > 0) scoreFor(rec, Math.min(p.weight * n, p.max_points), `content:${p.label}${n > 1 ? ` x${n}` : ''}`);
    }
    for (const p of profile.entry) {
      if (p.pathRe && !p.pathRe.test(rec.rel)) continue;
      p.re.lastIndex = 0;
      if (p.re.test(code)) scoreFor(rec, p.weight, `entrypoint:${p.label}`);
    }
  }

  // Tier 4: one run per tool, only for languages actually present.
  await runExternalTools(profiles, filesByLang, rootReal, scoreFor, summary, runTool);

  const ranked = scored.filter((r) => r.score > 0).sort((a, b) => b.score - a.score || a.rel.localeCompare(b.rel));
  summary.files_scored = ranked.length;
  summary.unavailable = [...new Set(summary.unavailable)];
  return {
    files: ranked.slice(0, topN).map((r) => ({ path: r.rel, language: r.language, score: r.score, reasons: r.reasons })),
    summary
  };
}
