const MAX_CONTENT = 200_000;
const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'];

const RULES = [
  { id: 'secret.hardcoded', severity: 'high', title: 'Hardcoded secret-like value', re: /(?:api[_-]?key|secret|token|password)\s*[:=]\s*["'][^"']{8,}["']/i, message: 'A credential-like value appears hardcoded.', remediation: 'Move secrets to a managed secret store or environment injection.' },
  { id: 'code.eval', severity: 'high', title: 'Dynamic code execution', re: /\b(eval|exec|Function)\s*\(/, message: 'Dynamic code execution can execute attacker-controlled input.', remediation: 'Avoid dynamic execution; use a safe parser or allowlist.' },
  { id: 'shell.interpolation', severity: 'high', title: 'Shell command interpolation', re: /(?:child_process|subprocess|os\.system|shell\s*:\s*true|`[^`]*(?:\$\{|\+\s*\w+))/i, message: 'A shell command appears to include interpolated input.', remediation: 'Use argument arrays, avoid shells, and validate input.' },
  { id: 'sql.interpolation', severity: 'high', title: 'SQL string interpolation', re: /(?:SELECT|INSERT|UPDATE|DELETE)[^\n]*(?:\$\{|%s|\+\s*\w+|f["'])/i, message: 'SQL appears to be assembled with interpolation or concatenation.', remediation: 'Use parameterized queries and bound parameters.' },
  { id: 'xss.html-injection', severity: 'high', title: 'Unsafe HTML injection', re: /(?:innerHTML|outerHTML|dangerouslySetInnerHTML)\s*[=(]/, message: 'Untrusted content may be inserted as HTML.', remediation: 'Prefer text rendering or sanitize with a strict allowlist.' },
  { id: 'path.traversal', severity: 'high', title: 'Potential path traversal', re: /(?:open|readFile|writeFile|sendFile|Path\s*\()[^\n]*(?:req\.|request\.|params|query|\.\.|userInput)/i, message: 'A filesystem path may be influenced by untrusted input.', remediation: 'Resolve against an allowlisted root and reject traversal segments.' },
  { id: 'shell.destructive', severity: 'critical', title: 'Destructive shell command', re: /\b(?:rm\s+-rf|mkfs|dd\s+if=|DROP\s+DATABASE)\b/i, message: 'A destructive command can cause irreversible data loss.', remediation: 'Remove it from automated paths and require explicit safeguards.' },
  { id: 'shell.execution', severity: 'high', title: 'Shell command execution', re: /(?:exec\.(?:Sync|File|FileSync)|spawn(?:Sync)?|exec\(|subprocess\.(?:run|Popen|call)|os\.system)\s*\(/, message: 'A process-launch API can be unsafe when its arguments are influenced by untrusted input.', remediation: 'Avoid shell mode, use fixed executables and argument arrays, and validate untrusted values.' },
  // Medium / low / info rules (added after the original high/critical set).
  { id: 'crypto.weak-hash', severity: 'medium', title: 'Weak hash algorithm', re: /(?:hashlib\.(?:md5|sha1)\b|createHash\(\s*["'](?:md5|sha1)["']|MessageDigest\.getInstance\(\s*["'](?:MD5|SHA-?1)["']|\b(?:md5|sha1)\s*\()/i, message: 'MD5 and SHA-1 are broken for security purposes such as passwords, signatures and integrity checks.', remediation: 'Use SHA-256 or stronger; use bcrypt, scrypt or Argon2 for passwords.' },
  { id: 'random.insecure', severity: 'medium', title: 'Non-cryptographic randomness for a secret', re: /(?:(?:token|secret|password|session|nonce|otp)[^\n]*(?:Math\.random|\brandom\.(?:random|randint|choice))|(?:Math\.random|\brandom\.(?:random|randint|choice))[^\n]*(?:token|secret|password|session|nonce|otp))/i, message: 'A predictable random generator appears to be used for a security-sensitive value.', remediation: 'Use a cryptographically secure generator (crypto.randomBytes, secrets, SecureRandom).' },
  { id: 'tls.verification-disabled', severity: 'medium', title: 'TLS certificate verification disabled', re: /(?:verify\s*=\s*False|rejectUnauthorized\s*:\s*false|InsecureSkipVerify\s*:\s*true|CURLOPT_SSL_VERIFYPEER\s*,\s*(?:false|0)|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*["']?0)/, message: 'Disabling certificate verification allows man-in-the-middle attacks.', remediation: 'Keep verification on; trust a specific CA bundle instead of disabling checks.' },
  { id: 'cors.wildcard', severity: 'medium', title: 'Wildcard CORS origin', re: /(?:Access-Control-Allow-Origin["']?\s*[:,]\s*["']\*["']|\borigin\s*:\s*["']\*["']|allow_origins\s*=\s*\[\s*["']\*["'])/i, message: 'Any website can read responses from this endpoint.', remediation: 'Allow only specific trusted origins, especially for authenticated endpoints.' },
  { id: 'cookie.insecure-flags', severity: 'low', title: 'Cookie security flag disabled', re: /(?<![A-Za-z0-9])(?:http_?only|secure)\s*[:=]\s*false\b/i, message: 'A cookie is configured without HttpOnly or Secure protection.', remediation: 'Set HttpOnly and Secure (and SameSite) on session and auth cookies.' },
  { id: 'todo.security', severity: 'low', title: 'Security-related TODO', re: /\b(?:TODO|FIXME|HACK|XXX)\b[^\n]*(?:security|auth|password|secret|token|sanitize|validate|encrypt|vuln)/i, message: 'A pending security-related task is left in the code.', remediation: 'Resolve the task or track it in an issue before release.' },
  { id: 'debug.enabled', severity: 'info', title: 'Debug mode enabled', re: /\bdebug\s*[:=]\s*(?:True|true)\b/i, message: 'Debug mode can expose stack traces, secrets or interactive consoles in production.', remediation: 'Make sure debug is disabled outside local development.' },
  { id: 'log.sensitive', severity: 'info', title: 'Sensitive value may be logged', re: /(?:console\.(?:log|debug|info)|\blogger?\.(?:info|debug|warning|error)|\blogging\.(?:info|debug|warning|error)|\bprint(?:ln)?|\bLog\.[dviwe])\s*\([^\n]*(?:password|passwd|secret|token|api[_-]?key)/i, message: 'A log statement appears to include a credential-like value.', remediation: 'Do not log secrets; redact or omit them.' }
];

function diffLines(content) {
  return content.split(/\r?\n/).flatMap((line, index) => line.startsWith('+') && !line.startsWith('+++') ? [{ text: line.slice(1), line: index + 1 }] : []);
}

function redact(text) {
  return text.replace(/(["'])([^"']{4,})(\1)/g, '$1[redacted]$3').slice(0, 240);
}

export function scan(input = {}) {
  if (!input || typeof input.content !== 'string' || input.content.length === 0) throw new TypeError('content must be a non-empty string');
  if (input.content.length > MAX_CONTENT) throw new RangeError(`content exceeds ${MAX_CONTENT} characters`);
  const mode = input.mode ?? 'code';
  if (mode !== 'code' && mode !== 'diff') throw new TypeError('mode must be code or diff');
  const lines = mode === 'diff' ? diffLines(input.content) : input.content.split(/\r?\n/).map((text, i) => ({ text, line: i + 1 }));
  const findings = [];
  for (const item of lines) for (const rule of RULES) {
    const match = rule.re.exec(item.text);
    if (match) findings.push({ rule_id: rule.id, severity: rule.severity, title: rule.title, message: rule.message, location: { line: item.line, column: match.index + 1 }, snippet: redact(item.text.trim()), remediation: rule.remediation });
  }
  const summary = Object.fromEntries(SEVERITIES.map((severity) => [severity, findings.filter((f) => f.severity === severity).length]));
  summary.total = findings.length;
  return { findings, summary, scanned: { mode, ...(input.filename ? { filename: input.filename } : {}), ...(input.language ? { language: input.language } : {}), lines: lines.length } };
}

export { MAX_CONTENT };
