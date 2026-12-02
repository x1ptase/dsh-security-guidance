<div align="center">

<img src="docs/logo.svg" alt="SECURITY_GUIDANCE — plugin bảo mật cho DeepSeek Harness" width="100%">

**Rà soát nhanh rủi ro bảo mật trong code, Git diff và cả project — ngay trong DeepSeek Harness.**

`pattern-based` · `read-only` · `không cần API key` · `không có dependency`

[Cài đặt](#cài-vào-deepseek-harness) ·
[Prompt mẫu](#prompt-mẫu) ·
[Xếp hạng file](#ưu-tiên-file-cần-quét-security_prioritize_files) ·
[Rule](#các-rule-hiện-có) ·
[Giới hạn](#giới-hạn-và-lưu-ý-bảo-mật)

</div>

## Tổng quan nhanh

| Tool | Dùng khi | Input | Đọc file? |
| --- | --- | --- | :---: |
| `security_guidance_scan` | Quét một đoạn code hoặc `git diff` | `content` (+ `mode`) | Không |
| `security_prioritize_files` | Chọn ra file đáng quét nhất trong cả project | `root`, `top_n` | Có, chỉ đọc |

> [!TIP]
> Kết hợp cả hai: xếp hạng bằng `security_prioritize_files`, rồi quét sâu từng file trong top N bằng `security_guidance_scan`. Xem [prompt mẫu](#prompt-mẫu).

<details>
<summary><b>Mục lục</b></summary>

- [Plugin này làm gì?](#plugin-này-làm-gì)
- [Điều kiện sử dụng](#điều-kiện-sử-dụng)
- [Cài vào DeepSeek Harness](#cài-vào-deepseek-harness)
- [Kiểm tra cài đặt](#kiểm-tra-cài-đặt)
- [Quét project của bạn](#quét-project-của-bạn)
- [Cách gọi tool](#cách-gọi-tool)
- [Kết quả trả về](#kết-quả-trả-về)
- [Các rule hiện có](#các-rule-hiện-có)
- [Prompt mẫu](#prompt-mẫu)
- [Ưu tiên file cần quét: `security_prioritize_files`](#ưu-tiên-file-cần-quét-security_prioritize_files)
- [Chạy test cho người phát triển](#chạy-test-cho-người-phát-triển)
- [Giới hạn và lưu ý bảo mật](#giới-hạn-và-lưu-ý-bảo-mật)
- [Gỡ hoặc cập nhật plugin](#gỡ-hoặc-cập-nhật-plugin)

</details>

## Plugin này làm gì?

`@local/dsh-security-guidance` thêm tool `security_guidance_scan` vào DeepSeek Harness (DSH). Tool phân tích **nội dung văn bản được truyền trực tiếp** và trả về:

- các finding theo rule, mức độ nghiêm trọng và vị trí dòng/cột;
- snippet đã che bớt chuỗi nằm trong dấu nháy;
- gợi ý khắc phục cho từng finding;
- thống kê tổng số finding theo severity.

Tool thứ hai, [`security_prioritize_files`](#ưu-tiên-file-cần-quét-security_prioritize_files), xếp hạng các file của cả project để bạn biết nên quét sâu file nào trước.

Plugin đặc biệt hữu ích khi review thay đổi trước commit/PR: xuất `git diff`, dán vào DSH và yêu cầu agent quét phần code mới thêm.

> [!IMPORTANT]
> Đây là scanner dựa trên pattern/regex, không phải SAST đầy đủ và không thay thế security review. Kết quả có thể báo nhầm hoặc bỏ sót vấn đề.

## Điều kiện sử dụng

- Đã cài ứng dụng **DeepSeek Harness**.
- Có quyền thêm plugin vào profile DSH đang dùng.
- Giữ thư mục plugin tại một vị trí ổn định nếu bạn cài từ local directory.

Plugin này không có dependency npm, không cần API key riêng và không có bước build.

## Cài vào DeepSeek Harness

![Quick start: cài plugin, gửi nội dung, đọc findings](docs/banner-quickstart.svg)

1. Mở DeepSeek Harness.
2. Vào mục **Plugins**.
3. Chọn **Add plugin** (hoặc nút thêm plugin tương đương).
4. Chọn thư mục local của plugin:

   ```text
   /Users/user/Workspace/dsh-security-guidance
   ```

5. Xác nhận cài bundle `@local/dsh-security-guidance` và bảo đảm plugin **Security guidance** đang được bật.
6. Mở một session DSH mới để agent nạp tool vừa được đăng ký.

Plugin được khai báo là Host bundle qua [cordis.patch.yml](cordis.patch.yml) và đăng ký tool trong [index.js](index.js).

### Nếu không thấy nút Add plugin

Hãy cập nhật/kiểm tra phiên bản DSH hoặc nhờ quản trị viên profile cài thư mục plugin này. Không tự sao chép các file vào thư mục profile của DSH; hãy dùng giao diện quản lý plugin để DSH cài bundle đúng cách.

## Kiểm tra cài đặt

Trong một cuộc trò chuyện DSH mới, gửi yêu cầu:

> Hãy gọi `security_guidance_scan` để quét `eval(userInput)` ở chế độ `code` và cho biết finding nhận được.

Kết quả mong đợi có finding `code.eval` với severity `high`.

Nếu agent nói không có tool này:

1. Kiểm tra plugin đã được bật trong **Plugins**.
2. Đóng/mở session mới; nếu vẫn chưa có, khởi động lại DSH.
3. Kiểm tra bạn đã chọn đúng thư mục chứa [package.json](package.json).
4. Chạy [test cục bộ](#chạy-test-cho-người-phát-triển) để loại trừ lỗi source.

## Quét project của bạn

![Quy trình quét bảo mật trong DeepSeek Harness](docs/deepseek-harness-security-flow.svg)

Tool `security_guidance_scan` cố ý **không nhận đường dẫn để tự đọc project**. (Tool [`security_prioritize_files`](#ưu-tiên-file-cần-quét-security_prioritize_files) là ngoại lệ có chủ đích: nó nhận thư mục `root` và chỉ đọc file để xếp hạng.) Bạn tạo/copy nội dung muốn kiểm tra rồi dán vào chat DSH. Thiết kế này giúp giới hạn phạm vi dữ liệu và tránh đọc file hoặc chạy code ngoài ý muốn.

### Cách 1 — Quét staged changes trước khi commit (khuyến nghị)

Trong terminal tại thư mục project:

```bash
git diff --cached
```

Copy toàn bộ output, sau đó gửi vào DSH:

> Dùng `security_guidance_scan` với `mode: "diff"` để quét Git diff sau. Hãy nhóm finding theo severity, chỉ rõ file/dòng trong diff và đề xuất cách xử lý trước khi commit.
>
> ```diff
> # Dán output git diff --cached ở đây
> ```

Chế độ `diff` chỉ quét các dòng được thêm vào (bắt đầu bằng `+`, bỏ qua header `+++`). Vì vậy nó phù hợp cho review thay đổi mới.

### Cách 2 — Quét toàn bộ thay đổi chưa commit

```bash
git diff
```

Dán output vào DSH và yêu cầu agent quét với `mode: "diff"`.

### Cách 3 — Quét một file cụ thể

In nội dung file bằng lệnh phù hợp với shell của bạn, ví dụ:

```bash
cat src/server.js
```

Sau đó gửi nội dung đó vào DSH:

> Dùng `security_guidance_scan` quét code JavaScript sau với `mode: "code"`. Trả về những finding cần ưu tiên xử lý và giải thích ngắn gọn.
>
> ```js
> // Dán nội dung src/server.js ở đây
> ```

### Cách 4 — Quét diff của một commit

```bash
git show --format= --find-renames <commit-sha>
```

Dán output vào DSH và yêu cầu quét với `mode: "diff"`.

### File hoặc diff quá lớn

`content` giới hạn **200.000 ký tự** cho mỗi lần gọi. Hãy chia theo file hoặc theo từng phần diff, đồng thời giữ lại ngữ cảnh file/dòng khi gửi cho agent.

## Cách gọi tool

Thông thường chỉ cần mô tả yêu cầu bằng ngôn ngữ tự nhiên để agent DSH gọi tool. Nếu bạn cần truyền đúng payload, schema là:

```json
{
  "content": "Nội dung code hoặc unified diff cần quét",
  "filename": "src/server.js",
  "language": "javascript",
  "mode": "code"
}
```

| Field | Bắt buộc | Giá trị / giới hạn | Ý nghĩa |
| --- | :---: | --- | --- |
| `content` | Có | Chuỗi không rỗng, tối đa 200.000 ký tự | Code hoặc unified diff để phân tích. |
| `filename` | Không | Tối đa 256 ký tự | Nhãn hiển thị trong kết quả; plugin không mở file này. |
| `language` | Không | Tối đa 40 ký tự | Nhãn ngôn ngữ, ví dụ `javascript`, `python`. |
| `mode` | Không | `code` hoặc `diff` | `code` là mặc định; `diff` chỉ quét dòng thêm vào. |

### Ví dụ quét code

```json
{
  "content": "const api_key = \"abcdef1234567890\";\neval(userInput);",
  "filename": "src/example.js",
  "language": "javascript",
  "mode": "code"
}
```

### Ví dụ quét unified diff

```json
{
  "content": "--- a/src/app.js\n+++ b/src/app.js\n+eval(userInput);\n+const safe = true;",
  "filename": "git diff --cached",
  "language": "javascript",
  "mode": "diff"
}
```

## Kết quả trả về

Một finding có cấu trúc gần như sau:

```json
{
  "rule_id": "code.eval",
  "severity": "high",
  "title": "Dynamic code execution",
  "message": "Dynamic code execution can execute attacker-controlled input.",
  "location": { "line": 2, "column": 1 },
  "snippet": "eval(userInput);",
  "remediation": "Avoid dynamic execution; use a safe parser or allowlist."
}
```

Ngoài mảng `findings`, kết quả còn có:

- `summary`: số finding theo `critical`, `high`, `medium`, `low`, `info` và `total`;
- `scanned`: mode, filename/language (nếu có) và số dòng thực sự đã quét.

Khi review, hãy ưu tiên xử lý `critical` trước, sau đó đánh giá các finding `high` trong ngữ cảnh code thực tế.

## Các rule hiện có

<details>
<summary><b>Xem danh sách 8 rule</b></summary>

| Rule ID | Severity | Dấu hiệu được nhận diện |
| --- | --- | --- |
| `shell.destructive` | critical | Lệnh phá hủy như `rm -rf`, `mkfs`, `dd if=`, `DROP DATABASE`. |
| `secret.hardcoded` | high | Giá trị giống credential gán trực tiếp cho `api_key`, `secret`, `token`, `password`. |
| `code.eval` | high | Thực thi code động qua `eval`, `exec`, `Function`. |
| `shell.interpolation` | high | Chuỗi lệnh shell có khả năng nội suy input. |
| `shell.execution` | high | API khởi chạy process như `exec`, `spawn`, `subprocess.run`, `os.system`. |
| `sql.interpolation` | high | SQL được nối/nội suy chuỗi. |
| `xss.html-injection` | high | Gán HTML qua `innerHTML`, `outerHTML`, `dangerouslySetInnerHTML`. |
| `path.traversal` | high | Đường dẫn file có khả năng bị ảnh hưởng bởi input không tin cậy. |

</details>

Nguồn rule và remediation nằm tại [scanner.js](scanner.js).

## Prompt mẫu

Dán trực tiếp vào chat DSH (trong worktree của project). Cả ba đều yêu cầu chỉ đọc, không sửa file.

**1. Xếp hạng file rồi quét** (dùng cả `security_prioritize_files` và `security_guidance_scan`):

```text
Dùng security_prioritize_files để chọn 10 file quan trọng trong thư mục hiện tại, rồi quét từng file bằng security_guidance_scan và báo cáo theo severity. Không sửa file.
```

**2. Chỉ quét một file** (chỉ `security_guidance_scan`):

```text
Chỉ dùng security_guidance_scan để quét file <tên file> và báo cáo theo severity. Không sửa file.
```

**3. Quét git diff** (chỉ `security_guidance_scan`, chế độ `diff`):

```text
Dùng security_guidance_scan với mode: "diff" để quét git diff dưới đây và báo cáo theo severity. Không sửa file.

<dán output git diff ở đây>
```

Thay `<tên file>` và phần trong `<...>` bằng giá trị thật. Với prompt 3, lấy diff bằng `git diff --cached` (hoặc `git diff`); `security_guidance_scan` giới hạn 200.000 ký tự mỗi lần gọi nên diff dài hãy chia theo file.

## Ưu tiên file cần quét: `security_prioritize_files`

Với một project lớn, dán từng file vào `security_guidance_scan` là không thực tế. Tool `security_prioritize_files` nhận một thư mục project, chấm điểm từng file theo mức độ nhạy cảm về bảo mật rồi trả về **top N file** để bạn chỉ quét sâu những file quan trọng. Tool **chỉ đọc file**, không ghi, không sửa và không chạy code của project.

### Tham số input

| Tham số | Bắt buộc | Mặc định | Ý nghĩa |
| --- | :---: | --- | --- |
| `root` | Có | — | Thư mục project cần xếp hạng. Mọi file phải nằm trong `root` sau khi `resolve()`. |
| `top_n` | Không | `20` | Số file trả về (số nguyên 1–500). |
| `languages` | Không | tự phát hiện theo đuôi file | Danh sách ngôn ngữ cần xét, ví dụ `["python"]`. Chỉ ngôn ngữ có profile mới được xét; chấp nhận alias như `typescript`, `kotlin`. |
| `extensions` | Không | đuôi file của các profile | Ghi đè danh sách đuôi file cần xét, ví dụ `[".py", ".go"]`. |

Tool này chỉ dùng được trong giao diện **DeepSeek Harness** (như `security_guidance_scan`), không có CLI độc lập. Trong một session DSH mới, nhờ agent gọi tool, ví dụ:

> Dùng `security_prioritize_files` với `root` là thư mục project, `top_n: 10`, rồi cho biết file nào nên quét sâu trước.

Payload tương ứng:

```json
{ "root": "<đường dẫn thư mục project>", "top_n": 10, "languages": ["python", "javascript"] }
```

### Ngôn ngữ hỗ trợ sẵn

| Ngôn ngữ | Đuôi file | Tool tầng 4 |
| --- | --- | --- |
| Python | `.py` | `bandit` |
| JavaScript / TypeScript | `.js` `.jsx` `.ts` `.tsx` `.mjs` | `semgrep` |
| Java / Kotlin | `.java` `.kt` | `semgrep` |
| Go | `.go` | `gosec` |
| PHP | `.php` | `semgrep` |
| Ruby | `.rb` | `brakeman` |
| C# | `.cs` | `semgrep` |
| Shell | `.sh` | `shellcheck` |

File có đuôi không thuộc profile nào không gây lỗi; chúng chỉ được đếm trong `summary.unknown_extensions`.

### 4 tầng chấm điểm

![Quy trình 4 tầng của security_prioritize_files](docs/prioritize-pipeline.svg)

1. **Tầng 1 — đường dẫn và tên file (dùng chung mọi ngôn ngữ):** cộng điểm nếu tên file/thư mục chứa từ khóa như `auth`, `token`, `payment`, `admin`, `config`, `api`... Bỏ qua hẳn `tests/`, `node_modules/`, `venv/`, `vendor/`, `dist/`, `*_test.*`, `*.spec.*`, `*.min.js`... (mỗi profile có thể bổ sung). Bảng trọng số là `PATH_WEIGHTS` ở đầu [prioritize.js](prioritize.js); danh sách bỏ qua là `SHARED_IGNORE_DIRS` và `SHARED_IGNORE_GLOBS` ngay bên dưới.
2. **Tầng 2 — nội dung:** dùng `sensitive_patterns` của profile ứng với đuôi file. Mỗi pattern có `weight` và `max_points` riêng nên file lặp nhiều lần không lấn át. Dòng chú thích (theo `comment_prefixes`) bị bỏ qua; file lớn hơn 1 MB bị bỏ qua.
3. **Tầng 3 — điểm vào từ request:** dùng `entrypoint_patterns` (route, controller, handler...) và cộng điểm cao vì đó là nơi dữ liệu người dùng đi vào. Ghi lý do dạng `entrypoint:<pattern>`.
4. **Tầng 4 — luồng dữ liệu qua tool ngoài:** plugin không tự phân tích luồng dữ liệu. Nếu tool của ngôn ngữ (xem bảng trên) có trong `PATH`, plugin chạy nó **một lần** trên `root` (tham số dạng list, không dùng shell, timeout 60 giây), đọc JSON và cộng điểm cho file có issue theo severity.

Trọng số tầng 2 và 3 nằm trong từng profile ở [profiles.js](profiles.js).

> [!NOTE]
> Tầng 4 phụ thuộc tool ngoài mà plugin không cài giúp bạn. Nếu tool không có, tầng này bị bỏ qua cho ngôn ngữ đó, tool vẫn trả kết quả từ tầng 1–3 và ghi `<tool>: unavailable` vào `summary.unavailable`. Nếu tool chạy lỗi, hết thời gian hoặc trả JSON không đọc được, plugin ghi `<tool>: failed (...)` và tiếp tục. Lưu ý `semgrep` với `--config auto` có thể tải rule từ registry của Semgrep qua mạng; hãy đổi `command` trong profile nếu không muốn điều đó.

### Ví dụ output

Kết quả thật từ một thư mục mẫu nhỏ gồm Python, JavaScript và Go, có thêm file trong `tests/`, `node_modules/` và một file `.xyz` (môi trường chưa cài `bandit`, `semgrep`, `gosec`). Ảnh dưới đây là top 5:

![Ví dụ kết quả xếp hạng](docs/prioritize-output.svg)

JSON thật của cùng thư mục mẫu khi gọi với `top_n: 3`:

<details>
<summary><b>Xem JSON</b></summary>

```json
{
  "files": [
    {
      "path": "app/auth.py",
      "language": "python",
      "score": 38,
      "reasons": [
        "path:auth",
        "content:subprocess x3",
        "content:os.system"
      ]
    },
    {
      "path": "src/auth.js",
      "language": "javascript",
      "score": 34,
      "reasons": [
        "path:auth",
        "content:child_process",
        "content:execSync x2"
      ]
    },
    {
      "path": "cmd/auth.go",
      "language": "go",
      "score": 26,
      "reasons": [
        "path:auth",
        "content:exec.Command",
        "content:os/exec"
      ]
    }
  ],
  "summary": {
    "root_scanned": true,
    "languages_detected": {
      "python": 2,
      "go": 1,
      "javascript": 2
    },
    "files_considered": 5,
    "files_scored": 5,
    "skipped": {
      "ignored": 0,
      "ignored_dirs": 2,
      "too_large": 0,
      "unreadable": 0,
      "symlink_outside_root": 0,
      "excluded_by_filter": 0,
      "unknown_extension": 1
    },
    "unknown_extensions": {
      ".xyz": 1
    },
    "unavailable": [
      "bandit: unavailable",
      "semgrep: unavailable",
      "gosec: unavailable"
    ],
    "errors": [],
    "truncated": false
  }
}
```

</details>

- `reasons` cho biết điểm đến từ đâu: `path:*` (tầng 1), `content:*` (tầng 2), `entrypoint:*` (tầng 3), `tool:*` (tầng 4).
- `summary.languages_detected`: số file theo ngôn ngữ; `summary.skipped`: số file/thư mục bị bỏ qua theo từng lý do; `summary.unavailable`: các tool tầng 4 không khả dụng.
- Chỉ file có `score > 0` được xếp hạng.

### Thêm một ngôn ngữ mới

Thêm một object vào mảng `PROFILES` trong [profiles.js](profiles.js); không cần sửa logic chấm điểm. Ví dụ Rust:

```js
{
  name: 'rust',
  aliases: ['rs'],                       // tùy chọn: tên khác dùng cho tham số languages
  extensions: ['.rs'],
  comment_prefixes: ['//'],
  ignore_dirs: ['target'],
  ignore_globs: ['*_generated.rs'],
  sensitive_patterns: [                  // pattern là chuỗi regex; label tùy chọn (mặc định = pattern)
    { pattern: 'Command::new', weight: 8, max_points: 16 },
    { pattern: '\\bunsafe\\b', weight: 4, max_points: 8, label: 'unsafe' }
  ],
  entrypoint_patterns: [                 // path_regex tùy chọn: chỉ áp dụng cho đường dẫn khớp
    { pattern: '#\\[(?:get|post)\\(', weight: 12, label: '#[get/post]' }
  ],
  external_tool: {                       // tùy chọn; bỏ trường này nếu không có tool
    name: 'cargo-audit',
    command: ['cargo-audit', 'audit', '--json'],   // {root} và {files} được thay thế
    ok_exit_codes: [0],
    results_path: 'items',               // đường dẫn (dấu chấm) tới mảng issue trong JSON; '' = chính JSON
    file_field: 'file',
    severity_field: 'severity',
    severity_points: { HIGH: 12, MEDIUM: 6 },
    max_points: 20
  }
}
```

Tính mở rộng được kiểm thử bằng một profile `.rs` chỉ gồm dữ liệu cấu hình (xem [tests/prioritize.test.js](tests/prioritize.test.js)).

### Hạn chế

- Dựa trên heuristic và regex, nên có thể **bỏ sót** file quan trọng hoặc **báo nhầm** (ví dụ từ khóa `auth` khớp cả `author`).
- Chỉ xếp hạng file để bạn ưu tiên review; không kiểm tra dependency/CVE hay cấu hình triển khai (Docker, CI, hạ tầng).
- Chất lượng phụ thuộc vào độ đầy đủ của profile từng ngôn ngữ; ngôn ngữ chưa có profile không được xếp hạng.
- Tầng 4 phụ thuộc tool ngoài (xem ghi chú ở trên).
- Không đi theo symlink trỏ ra ngoài `root` và không đi vào thư mục symlink; bỏ qua file lớn hơn 1 MB hoặc không phải UTF-8 (được ghi vào `summary.skipped` và `summary.errors`).

## Chạy test cho người phát triển

Từ thư mục plugin:

```bash
npm test
```

Bộ test hiện kiểm tra đăng ký Host tool, các finding tiêu biểu, chế độ `diff`, input sạch, các ràng buộc input, và tool `security_prioritize_files` (4 tầng, thư mục đa ngôn ngữ, symlink ra ngoài `root`, tool ngoài không có, profile tùy biến). Test dùng Node.js built-in test runner, không cần cài package bổ sung.

## Giới hạn và lưu ý bảo mật

`security_guidance_scan` chỉ xử lý dữ liệu trong `content` (riêng `security_prioritize_files` có đọc file trong `root`, xem phần trên):

- **Không** mở file dựa trên `filename`.
- **Không** quét tự động cả workspace/project.
- **Không** gọi mạng, đọc dependency hay xác thực secret.
- **Không** chạy code hoặc chạy lệnh shell.
- Snippet kết quả che chuỗi trong dấu nháy, nhưng bạn vẫn không nên dán secret thật vào chat nếu không cần thiết.

Các rule là heuristic theo regex. Một finding không tự chứng minh có lỗ hổng; ngược lại, không có finding cũng không chứng minh code an toàn. Hãy dùng kết quả để định hướng review, test và threat modeling phù hợp.

## Gỡ hoặc cập nhật plugin

- **Gỡ:** vào **Plugins** trong DSH, tìm **Security guidance** hoặc bundle `@local/dsh-security-guidance`, sau đó chọn Remove/Uninstall.
- **Tắt tạm thời:** dùng nút disable trong plugin manager nếu profile hỗ trợ.
- **Cập nhật source local:** chạy `npm test` trước. Sau khi thay source, khởi động lại DSH để bảo đảm Host module được nạp lại; không dựa vào session đang mở để xác nhận code mới.

## Tài liệu liên quan

- [Chi tiết plugin trong DSH](docs/DETAIL.md)
- [Manifest package](package.json)
- [Điểm đăng ký tool](index.js)
- [Mã scanner và danh sách rule](scanner.js)
- [Test scanner](tests/scanner.test.js)

---

**Trạng thái:** source đã có test cục bộ; cần cài vào một profile DSH và gọi tool thực tế để xác nhận runtime integration.
