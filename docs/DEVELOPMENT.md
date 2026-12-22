# Phát triển

Mã máy chủ nằm ở `app/server.mjs`, mô-đun nghiệp vụ ở `app/src/`, giao diện ở `app/web/`.
`desktop.html`, `desktop.js`, `desktop.css` là giao diện máy tính; `mobile.*` là giao diện điện thoại; `shared.*` dùng chung. `theme.css` thống nhất màu sắc, font, bố cục và responsive.

Chạy `check.cmd -SmokeTest` sau khi sửa nghiệp vụ hoặc đường dẫn. Kiểm thử dùng dữ liệu và video tổng hợp trong thư mục tạm hệ thống, tự dọn khi kết thúc. `format.cmd -Check` kiểm tra định dạng.
Build C# bằng `build-desktop.cmd`: kết quả ở `desktop/build/`, không rải EXE/DLL ra thư mục chính. WebView2 nằm trong `tooling/webview2/`, compiler trong `tooling/roslyn/`.

Biến môi trường: `LDH_DATA_DIR`, `LDH_VIDEO_DIR`, `LDH_PORT`. `start.cmd` mở bản cài Windows khi có sẵn, dùng đúng dữ liệu cá nhân của bộ chạy. Dùng `start.cmd -Source` hoặc các biến môi trường trên để chạy mã nguồn với `data/`, `videos/` của dự án. Hai thư mục dữ liệu này tách biệt; không tự sao chép phiên đăng nhập qua lại.
Không commit dữ liệu, khóa API, cookie trình duyệt hoặc video. Giữ giấy phép của thư viện và công cụ bên thứ ba.

Chat tích hợp dùng DesktopBrowserHost (WebView2) trong MainWindow. ProfileName channel-<kid> dùng chung cho chat, login và automation; mỗi kid có cookie/storage riêng. Máy chủ Node và bộ chạy trao đổi lệnh trên HTTP loopback hiện có, xác thực bằng token ngẫu nhiên chỉ truyền cho tiến trình con qua LDH_DESKTOP_TOKEN. Không có cổng Inbox hay cổng CDP mới. Chạy bằng Node riêng không có host: chat yêu cầu mở ứng dụng Windows. Kiểm thử transport nằm trong desktop-browser-test.mjs; không dùng tài khoản thật trong bộ kiểm thử.

Chat trong vùng nội dung: inbox-live.js phát vị trí khung cho inbox-host.js qua postMessage cùng origin/source. MainWindow chỉ nhận WebMessage từ trang localhost tin cậy; DesktopBrowserHost ràng buộc bounds vào client rectangle và target hợp lệ. Chat native không che thanh điều hướng; khi đổi tab, mở dialog hoặc chọn shop, khung native ẩn và phiên được giữ. Trang mạng xã hội tắt IsWebMessageEnabled, không được điều khiển host. Bộ chạy báo khả năng qua X-LDH-Inline; UI cũ/mới không tương thích sẽ yêu cầu nạp lại thay vì mở toàn màn hình.
