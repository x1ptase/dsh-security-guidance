# Security guidance

`security_guidance_scan` nhận một chuỗi code hoặc unified diff và trả về các cảnh báo pattern-based có vị trí, mức độ và hướng khắc phục.

## Giới hạn của `security_guidance_scan`

- Chỉ quét `content` được truyền trực tiếp; không mở đường dẫn, đọc workspace, gọi mạng hay thực thi code.
- Với `mode: diff`, chỉ các dòng bắt đầu bằng `+` (không phải `+++`) được phân tích.
- Đây không phải SAST/AST, dependency scanner hay secret verifier; kết quả cần được review bởi người.
- Mẫu shell execution/injection là heuristic; có thể bỏ sót hoặc báo nhầm.

## `security_prioritize_files`

Nhận thư mục `root` và xếp hạng các file theo mức độ nhạy cảm về bảo mật để bạn chỉ quét sâu top N file (mặc định 20). Chấm điểm theo 4 tầng: tên đường dẫn, nội dung (`sensitive_patterns`), điểm vào request (`entrypoint_patterns`) và kết quả tool ngoài. Mọi thứ đặc thù ngôn ngữ nằm trong language profile ở `profiles.js`. Xem README để biết tham số, ví dụ output và cách thêm ngôn ngữ.

### Giới hạn

- Chỉ **đọc** file trong `root`; không ghi, không sửa, không thực thi code của project. Đường dẫn được `resolve()` và phải nằm trong `root`; symlink trỏ ra ngoài `root` bị bỏ qua, không đi theo thư mục symlink.
- Bỏ qua file lớn hơn 1 MB, file không đọc được hoặc sai encoding (được ghi vào `summary`), và các thư mục như `tests/`, `node_modules/`, `venv/`, `vendor/`, `dist/`.
- Tầng 4 chạy tool ngoài (`bandit`, `semgrep`, `gosec`, `brakeman`, `shellcheck`) nếu có trong `PATH`: một lần cho mỗi tool, tham số dạng list, không dùng shell, timeout 60 giây. Tool không có thì ghi `<tool>: unavailable` và bỏ qua tầng này. `semgrep` với `--config auto` có thể tải rule qua mạng.
- Dựa trên heuristic/regex nên có thể bỏ sót hoặc báo nhầm; không kiểm dependency/CVE hay cấu hình triển khai; chất lượng phụ thuộc độ đầy đủ của profile từng ngôn ngữ.
