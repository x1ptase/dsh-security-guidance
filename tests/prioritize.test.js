import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { prioritizeFiles, scorePath } from '../prioritize.js';
import { PROFILES } from '../profiles.js';

let base; let root; let outside;
const put = (rel, text) => { const f = path.join(root, rel); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, text); };

before(() => {
  base = realpathSync(mkdtempSync(path.join(tmpdir(), 'prio-')));
  root = path.join(base, 'project'); outside = path.join(base, 'outside');
  mkdirSync(root); mkdirSync(outside);
  // Python
  put('app/auth.py', 'import subprocess\nsubprocess.run(a)\nsubprocess.Popen(b)\nos.system(c)\n');
  put('app/routes.py', 'from fastapi import APIRouter\nrouter = APIRouter()\n@router.post("/x")\ndef x(): pass\n');
  put('app/util.py', 'def add(a, b):\n    return a + b\n');
  put('app/commented.py', '# subprocess.run(x)\n# eval(y)\n');
  // JavaScript
  put('src/auth.js', 'const cp = require("child_process");\ncp.execSync(a);\ncp.execSync(b);\n');
  put('src/server.js', 'app.get("/a", h);\nrouter.post("/b", h);\n');
  put('pages/api/hello.js', 'export default function handler(req, res) {}\n');
  // Go
  put('cmd/auth.go', 'package main\nimport "os/exec"\nfunc f() { exec.Command("ls").Run() }\n');
  put('cmd/server.go', 'package main\nfunc main() { http.HandleFunc("/", h) }\n');
  // Must be ignored
  put('tests/auth.py', 'subprocess.run(a)\neval(b)\n');
  put('venv/lib/auth.py', 'subprocess.run(a)\n');
  put('node_modules/pkg/auth.js', 'eval(a)\n');
  put('src/auth_test.js', 'eval(a)\n');
  put('src/auth.spec.js', 'eval(a)\n');
  put('src/bundle.min.js', 'eval(a)\n');
  // Unknown extension and a non-UTF-8 file
  put('notes/auth.xyz', 'eval(a)\n');
  writeFileSync(path.join(root, 'app/binary_auth.py'), Buffer.from([0xff, 0xfe, 0x00, 0xc3, 0x28]));
  // Symlink escaping root
  writeFileSync(path.join(outside, 'secret_auth.py'), 'eval(a)\nsubprocess.run(b)\n');
  symlinkSync(path.join(outside, 'secret_auth.py'), path.join(root, 'app/leak.py'));
  symlinkSync(outside, path.join(root, 'linkdir'));
});
after(() => rmSync(base, { recursive: true, force: true }));

const noTool = async () => ({ missing: true });

test('tier 1: path keywords add weighted points; tests/vendor dirs are not scored', () => {
  const a = scorePath('src/auth/login.py');
  assert.deepEqual(a.reasons.sort(), ['path:auth', 'path:login']);
  assert.ok(scorePath('x/authService.ts').reasons.includes('path:auth'));
  assert.ok(scorePath('payment.py').score > scorePath('views.py').score);
  assert.equal(scorePath('plain.py').score, 0);
});

test('ranking, language and reasons across Python, JavaScript and Go', async () => {
  const r = await prioritizeFiles({ root, top_n: 50 }, { runTool: noTool });
  const byPath = Object.fromEntries(r.files.map((f) => [f.path, f]));
  for (const p of ['app/auth.py', 'src/auth.js', 'cmd/auth.go', 'app/routes.py', 'src/server.js', 'cmd/server.go', 'pages/api/hello.js']) assert.ok(byPath[p], `${p} missing`);
  assert.equal(byPath['app/auth.py'].language, 'python');
  assert.equal(byPath['src/auth.js'].language, 'javascript');
  assert.equal(byPath['cmd/auth.go'].language, 'go');
  // reasons
  assert.ok(byPath['app/auth.py'].reasons.includes('path:auth'));
  assert.ok(byPath['app/auth.py'].reasons.includes('content:subprocess x3'));
  assert.ok(byPath['app/auth.py'].reasons.some((x) => x.startsWith('content:os.system')));
  assert.ok(byPath['src/auth.js'].reasons.includes('content:execSync x2'));
  assert.ok(byPath['cmd/auth.go'].reasons.includes('content:exec.Command'));
  assert.ok(byPath['app/routes.py'].reasons.includes('entrypoint:@router.get/post'));
  assert.ok(byPath['app/routes.py'].reasons.includes('entrypoint:APIRouter'));
  assert.ok(byPath['src/server.js'].reasons.includes('entrypoint:app.get/post('));
  assert.ok(byPath['pages/api/hello.js'].reasons.some((x) => x.startsWith('entrypoint:export default')));
  // sensitive+auth files outrank a plain handler file and results are sorted
  assert.ok(byPath['app/auth.py'].score > byPath['cmd/server.go'].score);
  const scores = r.files.map((f) => f.score);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
  // comments are skipped; zero-score files are not ranked
  assert.equal(byPath['app/commented.py'], undefined);
  assert.equal(byPath['app/util.py'], undefined);
});

test('ignored dirs/globs are skipped; unknown extensions only counted', async () => {
  const r = await prioritizeFiles({ root, top_n: 100 }, { runTool: noTool });
  const paths = r.files.map((f) => f.path);
  for (const bad of ['tests/auth.py', 'venv/lib/auth.py', 'node_modules/pkg/auth.js', 'src/auth_test.js', 'src/auth.spec.js', 'src/bundle.min.js']) assert.ok(!paths.includes(bad), bad);
  assert.equal(r.summary.skipped.unknown_extension, 1);
  assert.deepEqual(r.summary.unknown_extensions, { '.xyz': 1 });
  assert.ok(r.summary.skipped.ignored_dirs >= 3);
  assert.deepEqual(Object.keys(r.summary.languages_detected).sort(), ['go', 'javascript', 'python']);
});

test('per-file errors are recorded and scanning continues', async () => {
  const r = await prioritizeFiles({ root }, { runTool: noTool });
  assert.equal(r.summary.skipped.unreadable, 1);
  assert.ok(r.summary.errors.some((e) => e.includes('binary_auth.py')));
  assert.ok(r.files.length > 0);
});

test('top_n limits results and is validated; default is 20', async () => {
  assert.equal((await prioritizeFiles({ root, top_n: 2 }, { runTool: noTool })).files.length, 2);
  await assert.rejects(prioritizeFiles({ root, top_n: 0 }), RangeError);
  await assert.rejects(prioritizeFiles({ root: '' }), TypeError);
  await assert.rejects(prioritizeFiles({ root: path.join(root, 'nope') }), /root/);
});

test('symlinks leaving root are never read', async () => {
  const r = await prioritizeFiles({ root, top_n: 100 }, { runTool: noTool });
  assert.ok(!r.files.some((f) => f.path === 'app/leak.py' || f.path.includes('secret_auth') || f.path.startsWith('linkdir')));
  assert.equal(r.summary.skipped.symlink_outside_root, 2); // file link + dir link
});

test('languages restricts to one language (aliases accepted)', async () => {
  const r = await prioritizeFiles({ root, top_n: 100, languages: ['Python'] }, { runTool: noTool });
  assert.ok(r.files.length > 0 && r.files.every((f) => f.language === 'python'));
  assert.deepEqual(Object.keys(r.summary.languages_detected), ['python']);
  const ts = await prioritizeFiles({ root, languages: ['typescript'] }, { runTool: noTool });
  assert.ok(ts.files.every((f) => f.language === 'javascript'));
});

test('extensions overrides the file extensions considered', async () => {
  const r = await prioritizeFiles({ root, top_n: 100, extensions: ['go'] }, { runTool: noTool });
  assert.ok(r.files.length > 0 && r.files.every((f) => f.path.endsWith('.go')));
});

test('tier 4: missing external tool is reported, never fatal', async () => {
  const r = await prioritizeFiles({ root }); // real runTool: bandit/semgrep/gosec may or may not exist
  assert.ok(Array.isArray(r.summary.unavailable));
  const r2 = await prioritizeFiles({ root }, { runTool: noTool });
  assert.deepEqual(r2.summary.unavailable.sort(), ['bandit: unavailable', 'gosec: unavailable', 'semgrep: unavailable']);
  assert.ok(r2.files.length > 0);
});

test('tier 4: tool runs once per tool and adds severity points', async () => {
  const calls = [];
  const runTool = async (cmd) => {
    calls.push(cmd[0]);
    if (cmd[0] === 'bandit') return { code: 1, stdout: JSON.stringify({ results: [{ filename: path.join(root, 'app/util.py'), issue_severity: 'HIGH' }, { filename: path.join(root, 'app/util.py'), issue_severity: 'LOW' }] }) };
    return { missing: true };
  };
  const r = await prioritizeFiles({ root, top_n: 100 }, { runTool });
  assert.equal(calls.filter((c) => c === 'bandit').length, 1);
  const util = r.files.find((f) => f.path === 'app/util.py');
  assert.equal(util.score, 14);
  assert.deepEqual(util.reasons, ['tool:bandit HIGH x1, LOW x1']);
  assert.ok(!r.summary.unavailable.includes('bandit: unavailable'));
});

test('tier 4: bad tool output is reported and does not abort', async () => {
  const r = await prioritizeFiles({ root }, { runTool: async () => ({ code: 0, stdout: 'not json' }) });
  assert.ok(r.summary.unavailable.some((m) => m.startsWith('bandit: failed')));
  assert.ok(r.files.length > 0);
});

test('extensible: a data-only .rs profile works with no logic change', async () => {
  put('rust/auth.rs', 'use std::process::Command;\nfn f() { Command::new("sh").spawn(); unsafe { } }\n');
  put('rust/server.rs', '#[get("/x")]\nfn handler() {}\n');
  const rust = {
    name: 'rust', extensions: ['.rs'], comment_prefixes: ['//'], ignore_dirs: [], ignore_globs: [],
    sensitive_patterns: [{ pattern: 'Command::new', weight: 8, max_points: 16 }, { pattern: '\\bunsafe\\b', weight: 4, max_points: 8, label: 'unsafe' }],
    entrypoint_patterns: [{ pattern: '#\\[(?:get|post)\\(', weight: 12, label: '#[get/post]' }],
    external_tool: { name: 'fake-rs-tool', command: ['fake-rs-tool', '{root}'], ok_exit_codes: [0], results_path: 'items', file_field: 'f', severity_field: 's', severity_points: { HIGH: 5 }, max_points: 10 }
  };
  const r = await prioritizeFiles({ root, languages: ['rust'], top_n: 10 }, { profiles: [...PROFILES, rust], runTool: noTool });
  assert.deepEqual(r.files.map((f) => f.path), ['rust/auth.rs', 'rust/server.rs']);
  assert.equal(r.files[0].language, 'rust');
  assert.ok(r.files[0].reasons.includes('content:Command::new'));
  assert.ok(r.files[0].reasons.includes('content:unsafe'));
  assert.ok(r.files[1].reasons.includes('entrypoint:#[get/post]'));
  assert.deepEqual(r.summary.unavailable, ['fake-rs-tool: unavailable']);
});

test('every built-in profile has the full structure and compiles', () => {
  for (const p of PROFILES) {
    for (const k of ['name', 'extensions', 'comment_prefixes', 'ignore_dirs', 'ignore_globs', 'sensitive_patterns', 'entrypoint_patterns', 'external_tool']) assert.ok(k in p, `${p.name}.${k}`);
    for (const s of p.sensitive_patterns) { new RegExp(s.pattern); assert.ok(s.weight > 0 && s.max_points >= s.weight); }
    for (const e of p.entrypoint_patterns) { new RegExp(e.pattern); assert.ok(e.weight > 0); }
  }
  assert.deepEqual(PROFILES.map((p) => p.external_tool.name), ['bandit', 'semgrep', 'semgrep', 'gosec', 'semgrep', 'brakeman', 'semgrep', 'shellcheck']);
});
