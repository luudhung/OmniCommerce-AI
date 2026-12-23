# Hướng dẫn sử dụng

1. Bấm `start.cmd` để mở ứng dụng. Khi có bản cài Windows, lệnh mở đúng bản cài và giữ hồ sơ đang dùng. Khi chưa cài, lệnh chạy từ mã nguồn và hiện địa chỉ trong cửa sổ lệnh.
2. Tạo hồ sơ cho shop và kết nối các kênh của bạn ở Cài đặt. Có thể thêm nhiều hồ sơ và kênh.
3. Cấu hình AI tại Cài đặt → AI viết nội dung. Chọn Ollama nếu dùng AI cục bộ.
4. Kéo video vào vùng nhận trên máy tính, hoặc dùng điện thoại quét QR. Chọn Cùng Wi-Fi hoặc Từ xa tùy đường gửi; máy tính cần đang chạy.
5. Xem lại nội dung, ảnh bìa, kênh và sản phẩm; đăng ngay hoặc xếp lịch.
6. Dùng Kịch bản để chuẩn bị video, Khám kênh để xem nội dung và lời khuyên.
7. Mở **Hộp thư** để quản lý hội thoại, danh bạ, nhãn, bản nháp và mẫu trả lời của shop đang chọn. Mỗi shop giữ dữ liệu riêng; chuyển shop bằng nút trên đầu ứng dụng.

Kênh mạng xã hội yêu cầu chính chủ đăng nhập/ủy quyền. Khóa AI, token kênh và video lưu riêng trên máy. Không có đăng nhập vào ứng dụng hoặc mua gói.

Thông báo: cấu hình bot Telegram hoặc webhook gửi email của bạn. Góp ý được lưu trên máy nếu chưa thiết lập nơi nhận.

Thanh “Đang thao tác tự động” báo các bước mã chương trình đang làm trong trình duyệt, ví dụ đọc Fanpage, điền nội dung hoặc tải video. “AI đang hỗ trợ” chỉ hiện khi phần mềm gọi AI xử lý bước bị kẹt. ChatGPT qua Codex và Claude qua ứng dụng vẫn dùng mô hình của nhà cung cấp qua Internet; Ollama tại localhost mới xử lý bằng mô hình trên máy. Chế độ nội dung mẫu không gọi AI.

Mở **Hộp thư**: kênh chat gần nhất tự hiển thị ngay trong vùng nội dung của giao diện chính. Thanh Zalo / Facebook / Shopee / TikTok chuyển kênh tại chỗ; chọn tài khoản nếu shop có nhiều kênh. Chat giữ nguyên khi chuyển sang Video, Lịch đăng, Kịch bản hoặc Cài đặt rồi quay lại. Không có màn hình tab hay nút “Không gian làm việc” riêng. Facebook có hộp thư Fanpage và Messenger cá nhân; TikTok có tin nhắn thường và TikTok Shop.

Gửi tin nhắn và tệp trong tab Chat trực tiếp bằng giao diện của nền tảng. Mục **Ghi chú đã lưu** là dữ liệu cục bộ; nút Lưu tại đó không gửi tới khách. Mỗi nền tảng hiển thị danh sách hội thoại của mình trong cùng vùng làm việc; chưa trộn tin nhắn thành một danh sách đa kênh.

Nhập dữ liệu Inbox Local: Hộp thư → Dữ liệu → Nhập JSON, chọn `LocalData/inbox.json` của ứng dụng cũ hoặc tệp sao lưu. Mặc định gộp và giữ dữ liệu đang có, bỏ qua mã hội thoại trùng. Có thể chọn thay thế; trước khi nhập luôn lưu bản dự phòng. Dữ liệu tích hợp nằm ở `data/inbox/<mã-shop>.json`; bản trước lần lưu là `.json.bak`, các bản trước khi nhập ở `data/inbox/backups/`. Hộp thư chỉ được phục vụ trên máy tính chạy ứng dụng.

Lần đầu chuyển sang cửa sổ nhúng có thể cần đăng nhập lại vì phiên Chrome cũ và phiên nhúng tách biệt. Sau lần này, chat và đăng video dùng chung phiên; dữ liệu Chrome cũ được giữ nguyên. Google không cho phép đăng nhập trong WebView2: dùng kết nối API YouTube trong Cài đặt. Không tự mở trình duyệt ngoài để vượt giới hạn này.

**Thoát ứng dụng:** bấm nút nguồn Thoát ứng dụng ở góc trên bên phải, hoặc nút X của cửa sổ. Cả hai đều thoát hẳn, lưu dữ liệu và dừng tiến trình nền; thao tác đăng hoặc gửi video đang dở sẽ dừng. Nút thu nhỏ vẫn giữ ứng dụng chạy. Không cần dùng Task Manager.
