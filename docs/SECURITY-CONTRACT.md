# Phạm vi đã duyệt

## Đã xác nhận

- Bundle: `@local/dsh-security-guidance`; Host tool: `security_guidance_scan` và `security_prioritize_files` (xem mục "Phạm vi bổ sung").
- `security_guidance_scan`: chỉ quét code hoặc unified diff do người gọi truyền vào; không truy cập file, mạng, không cài đặt, không xuất bản, không thực thi code và không ghi dữ liệu.
- Các rule pattern gồm (8 rule `critical`/`high` của MVP, sau đó bổ sung 8 rule `medium`/`low`/`info`, xem README): giá trị giống secret được hardcode, thực thi code động, gọi/nội suy lệnh shell, nội suy SQL, chèn HTML, path traversal và lệnh shell phá hủy. Phần phát hiện gọi shell cố ý chỉ mang tính heuristic, không phải bộ phát hiện command injection đầy đủ.
- Input giới hạn 200.000 ký tự. Chế độ diff chỉ xét các dòng được thêm. Mỗi finding gồm rule id, severity, title, message, dòng/cột trong input, snippet đã che và hướng khắc phục.
- Đây không phải SAST/AST đầy đủ, không quét dependency/CVE, không xác thực secret và không tự động sửa code.

## Phạm vi bổ sung: `security_prioritize_files`

Được thêm sau khi duyệt phạm vi MVP; chủ ý nới lỏng quy tắc "không truy cập file" ở trên, **chỉ cho tool này**.

- Đọc file trong thư mục `root` do người gọi cung cấp để xếp hạng mức độ liên quan bảo mật (tên đường dẫn, pattern regex trong nội dung, điểm vào request, kết quả tool phân tích ngoài nếu có). Trả về `path`, `language`, `score`, `reasons` và `summary`.
- Chỉ đọc: không ghi, không sửa, không thực thi code của project được quét.
- Giới hạn phạm vi: mọi đường dẫn đều được `resolve()` và phải nằm trong `root`; symlink trỏ ra ngoài `root` bị bỏ qua và không đi theo thư mục symlink. File lớn hơn 1 MB, file không đọc được hoặc sai encoding bị bỏ qua và được ghi nhận, không gây lỗi toàn tool.
- Tầng 4 có thể chạy các tool phân tích ngoài nằm trong danh sách cho phép (`bandit`, `semgrep`, `gosec`, `brakeman`, `shellcheck`) nếu có trong `PATH`: một lần cho mỗi tool, tham số dạng list không qua shell, timeout 60 giây. Tool không có hoặc chạy lỗi được ghi vào `summary.unavailable` và không làm dừng tool. Lệnh `semgrep` mặc định dùng `--config auto`, có thể tải rule qua mạng; đổi `command` của profile nếu muốn tránh điều này.
- Hành vi đặc thù ngôn ngữ là dữ liệu (`profiles.js`); thêm ngôn ngữ không làm thay đổi logic chấm điểm.
- Vẫn là heuristic: không phải SAST/AST, không quét dependency/CVE hay cấu hình triển khai.

## Bằng chứng nghiệm thu

- `node --test`: 23 test pass, 0 lỗi.
- Test cho `security_guidance_scan` bao phủ: các match tiêu biểu, từng rule `medium`/`low`/`info` (kèm trường hợp code an toàn không bị báo nhầm), dòng thêm trong diff, input sạch, validation và việc che snippet.
- Test cho `security_prioritize_files` bao phủ: bốn tầng chấm điểm trên thư mục đa ngôn ngữ, thư mục bị bỏ qua, đuôi file lạ, symlink trỏ ra ngoài `root`, bộ lọc ngôn ngữ/đuôi file, tool ngoài không có hoặc lỗi (tầng 4 chỉ được kiểm chứng bằng tool giả; chưa cài analyzer thật) và profile ngôn ngữ bổ sung chỉ gồm dữ liệu.
- Chưa kiểm chứng việc đăng ký ở runtime vì chưa kiểm tra tool trên Host thật hay cài đặt. Không coi các tool adapter là đã được chứng minh ở runtime cho đến khi hoàn tất bước kiểm tra đó.
