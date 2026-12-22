# LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO

Chuyển video từ điện thoại về máy tính, hoàn thiện nội dung bằng AI, làm ảnh bìa và đăng lên TikTok, Facebook, YouTube, Shopee.

Hộp thư trực tiếp nằm ngay trong cửa sổ Windows: Facebook, Shopee, TikTok và Zalo hiển thị ngay trong vùng Hộp thư, giữ thanh điều hướng Video / Lịch đăng / Cài đặt bên cạnh. Kênh gần nhất tự mở lại; chuyển phần khác rồi quay về vẫn giữ cuộc trò chuyện. Facebook, Shopee và TikTok dùng chung phiên đăng nhập với đăng video, tách riêng theo kênh/shop. Không khởi động Inbox Local hoặc trình duyệt ngoài. Ghi chú, danh bạ, mẫu trả lời và sao lưu được giữ riêng trên máy.

Mọi tính năng đều mở: nhiều hồ sơ, nhiều kênh, AI, ghim sản phẩm, hẹn lịch, gửi video từ xa và Khám kênh. Không có tài khoản ứng dụng, gói trả phí, hạn dùng thử hoặc hạn mức video của phần mềm.
Chủ kênh kết nối tài khoản mạng xã hội để cho phép đăng video. Dịch vụ AI được cấu hình bằng khóa của người dùng hoặc chạy cục bộ với Ollama; điều kiện của nhà cung cấp AI áp dụng riêng.

## Chạy và phát triển

| Công việc | Lệnh |
| --- | --- |
| Chạy ứng dụng | `start.cmd` |
| Chạy trực tiếp từ mã nguồn (dữ liệu dự án riêng) | `start.cmd -Source` |
| Chạy nền, ẩn cửa sổ | `start.cmd -NoOpen` |
| Kiểm tra mã nguồn | `check.cmd` |
| Kiểm thử HTTP, video và QR | `check.cmd -SmokeTest` |
| Định dạng mã nguồn | `format.cmd` |
| Kiểm tra định dạng | `format.cmd -Check` |
| Build bộ chạy Windows | `build-desktop.cmd` |

Ứng dụng Windows tự hiển thị giao diện. Địa chỉ web cho phát triển là http://localhost:7799. Nếu một chương trình khác đang chiếm cổng này, ứng dụng tìm cổng kế tiếp.
Nếu đã có bản cài Windows, `start.cmd` ưu tiên mở bản cài để giữ đúng hồ sơ và phiên đăng nhập đang dùng. Nếu tiến trình đang chạy chưa nạp cập nhật Hộp thư, lệnh báo cách thoát hẳn ứng dụng trước khi mở lại. Tùy chọn `-Source` dành cho phát triển; dữ liệu mặc định trong `data/` của dự án.
Node.js, FFmpeg/FFprobe và các thư viện cần thiết được giữ để chạy offline. Nếu cần cài lại thư viện JavaScript, chạy `npm ci` trong `app/`.

## Cấu trúc

```text
app/          Máy chủ, nghiệp vụ, giao diện và kiểm thử
  src/        Các mô-đun chức năng
  web/        Desktop, điện thoại, trung tâm chỉ huy, font và ảnh
  scripts/    Kiểm tra cú pháp và kiểm thử HTTP
  tools/      FFmpeg và FFprobe
desktop/      Mã nguồn C# cho bộ chạy Windows
tooling/      Roslyn, WebView2 và Prettier
scripts/      Lệnh chạy, build, kiểm tra và định dạng
data/         Dữ liệu cá nhân (không đưa lên Git)
videos/       Video của người dùng (không đưa lên Git)
node/         Node.js đi kèm
docs/         Hướng dẫn sử dụng và phát triển
```

Giao diện dùng FZ Poppins từ bộ font do chủ dự án cung cấp, với bảng màu trắng, ngà và xanh đen. Tự điều chỉnh cho điện thoại, tablet và desktop.
Không tự kết nối máy chủ tài khoản, thanh toán hay cập nhật của nhà cung cấp cũ. Góp ý được lưu cục bộ nếu chưa cấu hình địa chỉ nhận. Thông báo dùng Telegram hoặc webhook email do người dùng cấu hình.

Giấy phép mã nguồn mở: chủ dự án sẽ chọn sau; chưa thêm LICENSE cho mã ứng dụng. Các thành phần bên thứ ba giữ thông báo giấy phép riêng. Kiểm tra quyền phân phối FZ Poppins trước khi đưa bộ font lên kho công khai.

Xem [hướng dẫn sử dụng](docs/USER-GUIDE.md), [phát triển](docs/DEVELOPMENT.md) và [thiết kế](docs/DESIGN.md).
