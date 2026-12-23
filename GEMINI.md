# Thử Gemini với mẫu giả lập

PharmaLink đọc ảnh trong trình duyệt trước. Không gửi đơn thật, thông tin người bệnh hoặc dữ liệu sức khỏe tới Gemini. Chỉ thử với mẫu giả lập, sau khi kiểm tra ảnh và đồng ý gửi. Kết quả chỉ dùng để đối chiếu bản chép. Người dùng cần xác nhận lại danh sách trước khi chèn vào tin nhắn.

## Cấu hình máy chủ

Dùng dự án [Google AI Studio](https://aistudio.google.com/apikey) có Free tier, không liên kết thanh toán. Kiểm tra [giá](https://ai.google.dev/gemini-api/docs/pricing) và [điều khoản](https://ai.google.dev/gemini-api/terms) trước khi bật. Gói Gemini cá nhân không xác định hạn mức API. Máy chủ không kiểm tra được trạng thái thanh toán của dự án.

Đặt GEMINI_API_KEY trong môi trường riêng của backend và GEMINI_FREE_PROJECT=yes sau khi kiểm tra dự án. Không đưa khóa vào docs, Git hoặc nhật ký. Khi chưa đặt GEMINI_MODEL, máy chủ tra danh sách model từ Google khi nhận yêu cầu đầu tiên. Nếu không tìm thấy hoặc gặp lỗi, hãy dùng OCR trên thiết bị. Có thể đặt biến này thành mã mô hình hỗ trợ ảnh và JSON đang được cấp miễn phí trong dự án. Khởi động lại máy chủ. Để tắt, bỏ GEMINI_FREE_PROJECT và khởi động lại.

Bản Windows đóng gói có Cai-Gemini.cmd để lưu khóa vào hồ sơ Windows bằng DPAPI và Tat-Gemini.cmd để xóa khóa trên máy. Chạy lại Chia-se.cmd sau mỗi thay đổi.

## Sử dụng

Đăng nhập vai trò khách hàng, chọn ảnh mẫu rồi đợi đọc xong hoặc bấm Dừng đọc. Mở Thử Gemini với ảnh mẫu, cắt phần trên và dưới, kiểm tra ảnh rồi đánh dấu đồng ý. Khi bấm gửi, phần ảnh đã chọn đi qua máy chủ PharmaLink tới Google. Google có thể dùng dữ liệu gửi qua dịch vụ miễn phí để cải thiện sản phẩm. Mỗi tài khoản được thử tối đa 3 lượt mỗi phút, toàn tiến trình 5 lượt mỗi phút. Đây là giới hạn của ứng dụng, không phải cam kết miễn phí. Khi Google trả mã 429, máy chủ tự gửi lại ảnh mẫu cho model tiếp theo theo thứ tự Helium → 3.8 Flash → 3.6 Flash → 3.5 Flash Lite → 3.1 Flash Lite. Bỏ qua model không có trong danh sách Google. Nếu đặt GEMINI_MODEL, bắt đầu từ model đó. Model tùy chỉnh ngoài danh sách chạy riêng. Khi hết lựa chọn hoặc gặp lỗi khác, ứng dụng giữ bản đọc trên máy.
