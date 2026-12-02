# Security guidance

`security_guidance_scan` nhận một chuỗi code hoặc unified diff và trả về các cảnh báo pattern-based có vị trí, mức độ và hướng khắc phục.

## Giới hạn

- Chỉ quét `content` được truyền trực tiếp; không mở đường dẫn, đọc workspace, gọi mạng hay thực thi code.
- Với `mode: diff`, chỉ các dòng bắt đầu bằng `+` (không phải `+++`) được phân tích.
- Đây không phải SAST/AST, dependency scanner hay secret verifier; kết quả cần được review bởi người.
- Mẫu shell execution/injection là heuristic; có thể bỏ sót hoặc báo nhầm.
