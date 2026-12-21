# Kho tri thức cho chatbot

Chatbot trả lời câu hỏi về chính sách dựa trên các file trong `policies/`. Đây là **bộ chính sách mẫu**,
viết khớp với cách hệ thống đang chạy (hạn thanh toán 15 phút, phương thức thanh toán, hạng ghế...).
Các con số phí, mức giảm giá, hành lý là số minh hoạ: thay bằng chính sách thật trước khi đưa ra khách hàng.

## Cách viết tài liệu

- Mỗi file là một chủ đề, dòng đầu `# Tiêu đề`.
- Mỗi mục `## ...` là một **đoạn** (chunk) độc lập: chatbot trích nguyên đoạn đó làm nguồn, nên mỗi mục
  phải tự đủ nghĩa, không viết "như trên".
- Giữ mỗi mục dưới khoảng 250 từ.

## Nạp dữ liệu vào chatbot

Mọi thứ quản lý ở trang **/admin/knowledge** (API `admin/knowledge/*`, chỉ ADMIN):

- **Tài liệu chính sách**: tạo, sửa hoặc tải file `.md` lên. Lưu xong, hệ thống xếp một job ingest (pg-boss):
  chia đoạn, trích thực thể và quan hệ, tính embedding, rồi thay phần đồ thị của tài liệu đó trong một transaction.
- **Dữ liệu vé**: nút "Đồng bộ dữ liệu vé" kéo ga, tuyến, tàu, giờ chạy, hạng ghế và khoảng giá từ Java (gRPC)
  vào đồ thị. Việc này cũng tự chạy mỗi giờ. Số chỗ còn trống **không** nằm trong đồ thị: nó đổi từng giây,
  nên chatbot tra trực tiếp từ Java khi cần.
- **Thử truy hồi**: gõ câu hỏi để xem chatbot sẽ lấy những đoạn, thực thể và quan hệ nào.

Lần chạy đầu với kho trống, server tự nạp các file trong `policies/` và xếp một lần đồng bộ dữ liệu vé.

## Trích thực thể và quan hệ

Phần trích xuất được cache theo hash nội dung từng đoạn (bảng `kg.extraction_cache`). Chỉ đoạn mới hoặc đoạn
đã sửa mới gọi Gemini (`GEMINI_MODEL`, cần `GEMINI_API_KEY` trong `.env.dev`).
Bộ chính sách mẫu có sẵn phần trích xuất trong `graph/extraction.json`, nên dựng đồ thị mẫu không cần gọi Gemini.
Dữ liệu vé thì dựng đồ thị trực tiếp từ dữ liệu, không bao giờ gọi Gemini.

## Đánh giá truy hồi

```bash
npm run kg:eval              # bộ câu hỏi eval/questions.json trên bộ chính sách mẫu, không cần DB hay API key
npm run kg:eval -- --verbose # in kết quả từng câu
```

Kết quả so sánh cách đi theo đồ thị (Graph RAG) với tìm kiếm vector thuần trên cùng embedding.
Sau khi sửa chính sách, thêm câu hỏi tương ứng vào `eval/questions.json` và chạy lại.
