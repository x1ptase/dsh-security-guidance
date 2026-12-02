# Security guidance for DeepSeek Harness

> Plugin DSH giúp agent rà soát nhanh các mẫu rủi ro bảo mật thường gặp trong **code** hoặc **unified Git diff** do bạn cung cấp.

![Security guidance — banner](docs/banner-hero.svg)

## Mục lục

- [Plugin này làm gì?](#plugin-này-làm-gì)
- [Điều kiện sử dụng](#điều-kiện-sử-dụng)
- [Cài vào DeepSeek Harness](#cài-vào-deepseek-harness)
- [Kiểm tra cài đặt](#kiểm-tra-cài-đặt)
- [Quét project của bạn](#quét-project-của-bạn)
- [Cách gọi tool](#cách-gọi-tool)
- [Kết quả trả về](#kết-quả-trả-về)
- [Các rule hiện có](#các-rule-hiện-có)
- [Chạy test cho người phát triển](#chạy-test-cho-người-phát-triển)
- [Giới hạn và lưu ý bảo mật](#giới-hạn-và-lưu-ý-bảo-mật)
- [Gỡ hoặc cập nhật plugin](#gỡ-hoặc-cập-nhật-plugin)

## Plugin này làm gì?

`@local/dsh-security-guidance` thêm tool `security_guidance_scan` vào DeepSeek Harness (DSH). Tool phân tích **nội dung văn bản được truyền trực tiếp** và trả về:

- các finding theo rule, mức độ nghiêm trọng và vị trí dòng/cột;
- snippet đã che bớt chuỗi nằm trong dấu nháy;
- gợi ý khắc phục cho từng finding;
- thống kê tổng số finding theo severity.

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

Plugin cố ý **không nhận đường dẫn để tự đọc project**. Bạn tạo/copy nội dung muốn kiểm tra rồi dán vào chat DSH. Thiết kế này giúp giới hạn phạm vi dữ liệu và tránh đọc file hoặc chạy code ngoài ý muốn.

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

Nguồn rule và remediation nằm tại [scanner.js](scanner.js).

## Chạy test cho người phát triển

Từ thư mục plugin:

```bash
npm test
```

Bộ test hiện kiểm tra đăng ký Host tool, các finding tiêu biểu, chế độ `diff`, input sạch và các ràng buộc input. Test dùng Node.js built-in test runner, không cần cài package bổ sung.

## Giới hạn và lưu ý bảo mật

Plugin chỉ xử lý dữ liệu trong `content`:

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
