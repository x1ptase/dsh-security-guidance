// Language profiles for security_prioritize_files.
// Pure data: adding a language means adding one object here (or passing extra
// profiles to prioritizeFiles). No scoring logic depends on a specific language.
//
// Profile shape:
//   name, aliases?, extensions[], comment_prefixes[], ignore_dirs[], ignore_globs[],
//   sensitive_patterns: [{ pattern, flags?, label?, weight, max_points }]
//   entrypoint_patterns: [{ pattern, flags?, label?, weight, path_regex? }]
//   external_tool?: { name, command[], ok_exit_codes[], results_path, file_field,
//                     severity_field, severity_points{}, max_points }
//     command placeholders: {root} -> project root, {files} -> this profile's candidate files.

const sp = (pattern, weight, max_points, label) => ({ pattern, weight, max_points, ...(label ? { label } : {}) });
const ep = (pattern, weight, label, path_regex) => ({ pattern, weight, ...(label ? { label } : {}), ...(path_regex ? { path_regex } : {}) });

export const PROFILES = [
  {
    name: 'python',
    extensions: ['.py'],
    comment_prefixes: ['#'],
    ignore_dirs: ['site-packages', '.tox', '.mypy_cache', '.pytest_cache', 'egg-info'],
    ignore_globs: ['setup.py', 'conftest.py'],
    sensitive_patterns: [
      sp('\\bsubprocess\\b', 6, 18, 'subprocess'),
      sp('\\bos\\.(?:system|popen)\\s*\\(', 8, 16, 'os.system'),
      sp('\\beval\\s*\\(', 8, 16, 'eval'),
      sp('\\bexec\\s*\\(', 8, 16, 'exec'),
      sp('\\bopen\\s*\\(', 2, 6, 'open('),
      sp('\\.execute\\s*\\(', 5, 15, 'cursor.execute'),
      sp('\\bpickle\\.loads?\\b', 8, 16, 'pickle'),
      sp('\\bhashlib\\b', 3, 6, 'hashlib'),
      sp('\\bjwt\\b', 4, 8, 'jwt')
    ],
    entrypoint_patterns: [
      ep('@\\w+\\.route\\s*\\(', 12, '@app.route'),
      ep('@\\w*router\\.(?:get|post|put|delete|patch)\\s*\\(', 12, '@router.get/post'),
      ep('\\bAPIRouter\\b', 8, 'APIRouter'),
      ep('\\burlpatterns\\b', 10, 'urlpatterns'),
      ep('@api_view\\b', 12, '@api_view')
    ],
    external_tool: {
      name: 'bandit',
      command: ['bandit', '-r', '{root}', '-f', 'json', '-q'],
      ok_exit_codes: [0, 1],
      results_path: 'results',
      file_field: 'filename',
      severity_field: 'issue_severity',
      severity_points: { HIGH: 12, MEDIUM: 6, LOW: 2 },
      max_points: 30
    }
  },
  {
    name: 'javascript',
    aliases: ['typescript', 'js', 'ts', 'javascript/typescript'],
    extensions: ['.js', '.jsx', '.ts', '.tsx', '.mjs'],
    comment_prefixes: ['//', '/*', '*'],
    ignore_dirs: ['.next', 'coverage', 'out'],
    ignore_globs: ['*.d.ts', '*.config.js', '*.config.ts'],
    sensitive_patterns: [
      sp('\\beval\\s*\\(', 8, 16, 'eval('),
      sp('\\bnew\\s+Function\\b', 8, 16, 'new Function'),
      sp('\\bchild_process\\b', 6, 12, 'child_process'),
      sp('\\bexecSync\\s*\\(', 8, 16, 'execSync'),
      sp('\\bspawn(?:Sync)?\\s*\\(', 6, 12, 'spawn('),
      sp('\\.innerHTML\\b', 5, 10, 'innerHTML'),
      sp('\\bdangerouslySetInnerHTML\\b', 6, 12, 'dangerouslySetInnerHTML'),
      sp('\\bfs\\.(?:promises\\.)?readFile(?:Sync)?\\s*\\(', 3, 9, 'fs.readFile'),
      sp('\\bjsonwebtoken\\b', 4, 8, 'jsonwebtoken')
    ],
    entrypoint_patterns: [
      ep('\\bapp\\.(?:get|post|put|delete|patch)\\s*\\(', 12, 'app.get/post('),
      ep('\\brouter\\.(?:get|post|put|delete|patch)\\s*\\(', 12, 'router.get/post('),
      ep('@Controller\\b', 10, '@Controller'),
      ep('@(?:Get|Post|Put|Delete|Patch)\\s*\\(', 12, '@Get/@Post'),
      ep('\\bexport\\s+default\\b', 12, 'export default (pages/api)', '(?:^|/)pages/api/')
    ],
    external_tool: {
      name: 'semgrep',
      command: ['semgrep', 'scan', '--json', '--quiet', '--metrics=off', '--config', 'auto', '{root}'],
      ok_exit_codes: [0, 1],
      results_path: 'results',
      file_field: 'path',
      severity_field: 'extra.severity',
      severity_points: { ERROR: 12, WARNING: 6, INFO: 2 },
      max_points: 30
    }
  },
  {
    name: 'java',
    aliases: ['kotlin'],
    extensions: ['.java', '.kt'],
    comment_prefixes: ['//', '/*', '*'],
    ignore_dirs: ['.gradle', '.idea'],
    ignore_globs: [],
    sensitive_patterns: [
      sp('Runtime\\.getRuntime\\(\\)\\.exec\\b', 10, 20, 'Runtime.exec'),
      sp('\\bProcessBuilder\\b', 8, 16, 'ProcessBuilder'),
      sp('\\bcreateStatement\\s*\\(', 6, 12, 'createStatement'),
      sp('\\bObjectInputStream\\b', 8, 16, 'ObjectInputStream'),
      sp('\\bMessageDigest\\b', 3, 6, 'MessageDigest')
    ],
    entrypoint_patterns: [
      ep('@RestController\\b', 12, '@RestController'),
      ep('@RequestMapping\\b', 10, '@RequestMapping'),
      ep('@GetMapping\\b', 12, '@GetMapping'),
      ep('@PostMapping\\b', 12, '@PostMapping')
    ],
    external_tool: {
      name: 'semgrep',
      command: ['semgrep', 'scan', '--json', '--quiet', '--metrics=off', '--config', 'auto', '{root}'],
      ok_exit_codes: [0, 1],
      results_path: 'results',
      file_field: 'path',
      severity_field: 'extra.severity',
      severity_points: { ERROR: 12, WARNING: 6, INFO: 2 },
      max_points: 30
    }
  },
  {
    name: 'go',
    extensions: ['.go'],
    comment_prefixes: ['//', '/*', '*'],
    ignore_dirs: [],
    ignore_globs: ['*.pb.go'],
    sensitive_patterns: [
      sp('\\bexec\\.Command(?:Context)?\\s*\\(', 10, 20, 'exec.Command'),
      sp('"os/exec"', 4, 4, 'os/exec'),
      sp('\\.(?:Query|QueryRow|Exec)(?:Context)?\\s*\\(', 5, 15, 'sql Query('),
      sp('\\bioutil\\.ReadFile\\b', 3, 6, 'ioutil.ReadFile'),
      sp('\\bos\\.Open(?:File)?\\s*\\(', 3, 6, 'os.Open'),
      sp('\\btemplate\\.HTML\\b', 6, 12, 'template.HTML')
    ],
    entrypoint_patterns: [
      ep('\\bhttp\\.HandleFunc\\s*\\(', 12, 'http.HandleFunc'),
      ep('\\b\\w+\\.(?:GET|POST|PUT|DELETE|PATCH)\\s*\\(', 12, 'r.GET/POST('),
      ep('\\bgin\\.', 8, 'gin.'),
      ep('\\bmux\\.', 8, 'mux.')
    ],
    external_tool: {
      name: 'gosec',
      command: ['gosec', '-fmt=json', '-quiet', '-no-fail', './...'],
      cwd: '{root}',
      ok_exit_codes: [0, 1],
      results_path: 'Issues',
      file_field: 'file',
      severity_field: 'severity',
      severity_points: { HIGH: 12, MEDIUM: 6, LOW: 2 },
      max_points: 30
    }
  },
  {
    name: 'php',
    extensions: ['.php'],
    comment_prefixes: ['//', '#', '/*', '*'],
    ignore_dirs: ['storage'],
    ignore_globs: [],
    sensitive_patterns: [
      sp('\\beval\\s*\\(', 8, 16, 'eval('),
      sp('\\bexec\\s*\\(', 8, 16, 'exec('),
      sp('\\bshell_exec\\s*\\(', 8, 16, 'shell_exec'),
      sp('\\bsystem\\s*\\(', 8, 16, 'system('),
      sp('\\bpassthru\\s*\\(', 8, 16, 'passthru'),
      sp('\\bunserialize\\s*\\(', 8, 16, 'unserialize'),
      sp('\\bmysqli_query\\s*\\(', 5, 15, 'mysqli_query'),
      sp('\\b(?:include|require)(?:_once)?\\s*\\(?\\s*\\$', 7, 14, 'include $')
    ],
    entrypoint_patterns: [
      ep('\\$_GET\\b', 10, '$_GET'),
      ep('\\$_POST\\b', 10, '$_POST'),
      ep('\\$_REQUEST\\b', 10, '$_REQUEST'),
      ep('\\bRoute::', 12, 'Route::')
    ],
    external_tool: {
      name: 'semgrep',
      command: ['semgrep', 'scan', '--json', '--quiet', '--metrics=off', '--config', 'auto', '{root}'],
      ok_exit_codes: [0, 1],
      results_path: 'results',
      file_field: 'path',
      severity_field: 'extra.severity',
      severity_points: { ERROR: 12, WARNING: 6, INFO: 2 },
      max_points: 30
    }
  },
  {
    name: 'ruby',
    extensions: ['.rb'],
    comment_prefixes: ['#'],
    ignore_dirs: ['.bundle'],
    ignore_globs: [],
    sensitive_patterns: [
      sp('\\beval\\b', 8, 16, 'eval'),
      sp('\\bsystem\\s*\\(', 8, 16, 'system('),
      sp('`[^`\\n]+`', 5, 10, 'backtick'),
      sp('\\bOpen3\\b', 6, 12, 'Open3'),
      sp('\\bfind_by_sql\\b', 6, 12, 'find_by_sql'),
      sp('\\bMarshal\\.load\\b', 8, 16, 'Marshal.load'),
      sp('\\.html_safe\\b', 5, 10, 'html_safe')
    ],
    entrypoint_patterns: [
      ep("^\\s*get\\s+['\"]", 12, "get '"),
      ep("^\\s*post\\s+['\"]", 12, "post '"),
      ep('\\bresources\\s+:', 10, 'resources :'),
      ep('\\bActionController\\b', 10, 'ActionController')
    ],
    external_tool: {
      name: 'brakeman',
      command: ['brakeman', '-q', '--no-pager', '--no-exit-on-warn', '-f', 'json', '-p', '{root}'],
      ok_exit_codes: [0],
      results_path: 'warnings',
      file_field: 'file',
      severity_field: 'confidence',
      severity_points: { HIGH: 12, MEDIUM: 6, WEAK: 2 },
      max_points: 30
    }
  },
  {
    name: 'csharp',
    aliases: ['c#', 'cs'],
    extensions: ['.cs'],
    comment_prefixes: ['//', '/*', '*'],
    ignore_dirs: [],
    ignore_globs: ['*.Designer.cs'],
    sensitive_patterns: [
      sp('\\bProcess\\.Start\\s*\\(', 10, 20, 'Process.Start'),
      sp('\\bSqlCommand\\b', 6, 12, 'SqlCommand'),
      sp('\\bBinaryFormatter\\b', 8, 16, 'BinaryFormatter'),
      sp('\\bAssembly\\.Load', 8, 16, 'Assembly.Load')
    ],
    entrypoint_patterns: [
      ep('\\[HttpGet\\b', 12, '[HttpGet]'),
      ep('\\[HttpPost\\b', 12, '[HttpPost]'),
      ep('\\[ApiController\\]', 10, '[ApiController]'),
      ep('\\bMapGet\\s*\\(', 12, 'MapGet(')
    ],
    external_tool: {
      name: 'semgrep',
      command: ['semgrep', 'scan', '--json', '--quiet', '--metrics=off', '--config', 'auto', '{root}'],
      ok_exit_codes: [0, 1],
      results_path: 'results',
      file_field: 'path',
      severity_field: 'extra.severity',
      severity_points: { ERROR: 12, WARNING: 6, INFO: 2 },
      max_points: 30
    }
  },
  {
    name: 'shell',
    aliases: ['bash', 'sh'],
    extensions: ['.sh'],
    comment_prefixes: ['#'],
    ignore_dirs: [],
    ignore_globs: [],
    sensitive_patterns: [
      sp('\\brm\\s+-[a-zA-Z]*r[a-zA-Z]*f|\\brm\\s+-[a-zA-Z]*f[a-zA-Z]*r', 8, 16, 'rm -rf'),
      sp('\\b(?:curl|wget)\\b[^\\n|]*\\|\\s*(?:sudo\\s+)?(?:ba|z)?sh\\b', 10, 20, 'curl | sh'),
      sp('\\beval\\b', 8, 16, 'eval'),
      sp('\\bmkfs\\b', 8, 16, 'mkfs'),
      sp('\\bdd\\s+if=', 8, 16, 'dd if=')
    ],
    entrypoint_patterns: [],
    external_tool: {
      name: 'shellcheck',
      command: ['shellcheck', '-f', 'json', '{files}'],
      ok_exit_codes: [0, 1],
      results_path: '',
      file_field: 'file',
      severity_field: 'level',
      severity_points: { ERROR: 8, WARNING: 4, INFO: 1, STYLE: 0 },
      max_points: 20
    }
  }
];
