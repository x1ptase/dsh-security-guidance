# Security guidance

Plugin có hai tool, đều dựa trên pattern/regex (không phải SAST):

| Tool | Làm gì | Đọc file? |
| --- | --- | :---: |
| `security_guidance_scan` | Quét code hoặc unified diff được truyền vào, trả về cảnh báo có vị trí, mức độ và hướng khắc phục. | Không |
| `security_prioritize_files` | Xếp hạng file của một project theo mức độ nhạy cảm để chỉ quét sâu top N file. | Có, chỉ đọc |

Cách kết hợp: xếp hạng bằng `security_prioritize_files`, rồi quét từng file trong top N bằng `security_guidance_scan`. Xem README để có prompt mẫu.

## 1. `security_guidance_scan`

Nhận một chuỗi code hoặc unified diff và trả về các cảnh báo pattern-based có vị trí, mức độ và hướng khắc phục.

### Input

| Tham số | Bắt buộc | Ý nghĩa |
| --- | :---: | --- |
| `content` | Có | Code hoặc unified diff cần quét (tối đa 200.000 ký tự). |
| `filename` | Không | Nhãn hiển thị trong kết quả; plugin không mở file này. |
| `language` | Không | Nhãn ngôn ngữ, ví dụ `javascript`, `python`. |
| `mode` | Không | `code` (mặc định) hoặc `diff` (chỉ quét dòng thêm vào). |

### Output

- `findings`: mỗi finding gồm `rule_id`, `severity`, `title`, `message`, `location` (dòng/cột), `snippet` đã che chuỗi trong dấu nháy và `remediation`.
- `summary`: số finding theo `critical`, `high`, `medium`, `low`, `info` và `total`.
- `scanned`: mode, filename/language (nếu có) và số dòng thực sự đã quét.

16 rule theo 4 mức: `critical` (lệnh shell phá hủy), `high` (secret hardcode, thực thi code động, gọi/nội suy shell, nội suy SQL, chèn HTML, path traversal), `medium` (hash yếu, random không an toàn, tắt kiểm tra TLS, CORS `*`), `low` (cookie thiếu cờ bảo vệ, TODO bảo mật), `info` (bật debug, log giá trị nhạy cảm). Xem README để biết danh sách rule và ví dụ.

### Giới hạn

- Chỉ quét `content` được truyền trực tiếp; không mở đường dẫn, đọc workspace, gọi mạng hay thực thi code.
- Với `mode: diff`, chỉ các dòng bắt đầu bằng `+` (không phải `+++`) được phân tích.
- Đây không phải SAST/AST, dependency scanner hay secret verifier; kết quả cần được review bởi người.
- Mẫu shell execution/injection là heuristic; có thể bỏ sót hoặc báo nhầm.

## 2. `security_prioritize_files`

Nhận thư mục `root` và xếp hạng các file theo mức độ nhạy cảm về bảo mật để bạn chỉ quét sâu top N file (mặc định 20). Chấm điểm theo 4 tầng: tên đường dẫn, nội dung (`sensitive_patterns`), điểm vào request (`entrypoint_patterns`) và kết quả tool ngoài. Mọi thứ đặc thù ngôn ngữ nằm trong language profile ở `profiles.js`. Xem README để biết tham số, ví dụ output và cách thêm ngôn ngữ.

### Input

| Tham số | Bắt buộc | Ý nghĩa |
| --- | :---: | --- |
| `root` | Có | Thư mục project cần xếp hạng. |
| `top_n` | Không | Số file trả về (1–500), mặc định `20`. |
| `languages` | Không | Ngôn ngữ cần xét; mặc định tự phát hiện theo đuôi file. |
| `extensions` | Không | Ghi đè danh sách đuôi file cần xét. |

### Output

- `files`: danh sách file đã xếp hạng, mỗi file gồm `path`, `language`, `score` và `reasons` (ví dụ `path:auth`, `content:subprocess x3`, `entrypoint:@router.post`).
- `summary`: ngôn ngữ phát hiện, số file bị bỏ qua theo từng lý do, đuôi file lạ và các tool tầng 4 không khả dụng.

### Giới hạn

- Chỉ **đọc** file trong `root`; không ghi, không sửa, không thực thi code của project. Đường dẫn được `resolve()` và phải nằm trong `root`; symlink trỏ ra ngoài `root` bị bỏ qua, không đi theo thư mục symlink.
- Bỏ qua file lớn hơn 1 MB, file không đọc được hoặc sai encoding (được ghi vào `summary`), và các thư mục như `tests/`, `node_modules/`, `venv/`, `vendor/`, `dist/`.
- Tầng 4 chạy tool ngoài (`bandit`, `semgrep`, `gosec`, `brakeman`, `shellcheck`) nếu có trong `PATH`: một lần cho mỗi tool, tham số dạng list, không dùng shell, timeout 60 giây. Tool không có thì ghi `<tool>: unavailable` và bỏ qua tầng này. `semgrep` với `--config auto` có thể tải rule qua mạng.
- Dựa trên heuristic/regex nên có thể bỏ sót hoặc báo nhầm; không kiểm dependency/CVE hay cấu hình triển khai; chất lượng phụ thuộc độ đầy đủ của profile từng ngôn ngữ.
