# OmniCommerce AI · Quay video, dựng và đăng

OmniCommerce AI chạy trên máy tính Windows. Điện thoại gửi nhiều clip nguồn qua mã QR. Máy tính lấy mẫu khung hình và lời thoại, dùng ChatGPT hoặc Claude lên kế hoạch dựng, xuất MP4, rồi soạn tiêu đề, caption, hashtag và ảnh bìa. Bản AI dựng từ điện thoại xuất hiện trong danh sách chờ duyệt. Khi bạn duyệt đủ video, ảnh bìa và caption trên điện thoại, máy tính mới đưa bài vào hàng đăng của các kênh đã chọn.

| Bạn muốn làm gì? | Thao tác |
| --- | --- |
| Dựng chung nhiều clip | Trên điện thoại chọn **Đăng video → AI dựng chung thành một video** |
| Dựng từng clip thành từng bài | Chọn **AI dựng từng video riêng** |
| Viết bài cho video đã tự dựng | Chọn **Video đã dựng · chuyển thẳng sang viết bài** |
| Chuyển file gốc từ điện thoại sang PC | Chọn **Chỉ chuyển sang máy**. Tệp nằm trong **Downloads** của Windows |
| Chuyển ảnh hoặc video từ PC sang điện thoại | Trên PC vào **Cài đặt → Điện thoại đã kết nối**. Trên điện thoại mở **Nhận file** |

## 1. Tải và cài

**Yêu cầu:** Windows 10 hoặc 11 x64, .NET Framework 4.7.2 trở lên, kết nối Internet để cài. [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) dùng cho cửa sổ Windows và các tính năng nhúng. Dành đủ dung lượng cho công cụ, clip gốc và bản xuất.

**Tải ZIP:** vào trang GitHub, chọn **Code → Download ZIP** rồi giải nén toàn bộ, ví dụ vào `C:\Apps\OmniCommerce-AI`.

**Hoặc dùng Git:**

```powershell
git clone https://github.com/luudhung/OmniCommerce-AI.git
cd OmniCommerce-AI
```

Trong thư mục vừa tải:

1. Mở `setup.cmd`. Chờ tải Node.js, FFmpeg, các gói dựng video và biên dịch ứng dụng Windows.
2. Khi thấy **Setup complete**, mở `start.cmd`.
3. Mở **Tổng quan** và kiểm tra mã QR. Giao diện PC mặc định ở `http://localhost:7899`. Điện thoại dùng địa chỉ LAN hiện trên mã QR.
4. Muốn kiểm thử chương trình dưới dạng web, chạy `.\start.cmd -Source`. Một số chức năng cần cửa sổ Windows, như cửa sổ chat nhúng, dùng `start.cmd` thông thường.

Chi tiết về thư mục tải, phụ thuộc, cấu hình thử và cập nhật có trong [hướng dẫn cài đặt](docs/INSTALL.md).

## 2. Kết nối AI và kênh đăng

Ứng dụng có hai bước cài đặt AI. Cấu hình một bước không tự cấu hình bước kia.

| Bước | Nơi cài | Chọn gì |
| --- | --- | --- |
| Dựng và xuất MP4 | Tab **Dựng video**. Chọn nhà cung cấp **ChatGPT** hoặc **Claude**, rồi mở **Cài đặt** trong Studio | ChatGPT dùng Codex CLI đã đăng nhập hoặc API key OpenAI. Claude dùng Claude Code đã đăng nhập hoặc API key Anthropic. Dùng tài khoản của bạn |
| Viết bài và tạo ảnh bìa | Ứng dụng chính → **Cài đặt → AI** | Chọn và thử một nhà cung cấp. Dùng **Không AI / nội dung mẫu** để thử phần đăng bài và giao diện khi chưa cấu hình AI viết nội dung |

Trong **Cài đặt → Hồ sơ và kênh**, tạo hồ sơ shop, thêm kênh của bạn và hoàn tất đăng nhập trên máy tính. Chọn các kênh đang kết nối trong lần gửi. Các chế độ đăng, ghim sản phẩm và tải ảnh bìa phụ thuộc vào kênh, quyền tài khoản và giao diện của nền tảng. Hãy xem lại bài đầu tiên sau khi đăng thử trên kênh riêng của bạn.

Studio phân tích **khung hình lấy mẫu và lời thoại khi có công cụ chép lời phù hợp**. Vì vậy nên quay cả toàn cảnh lẫn cận cảnh rõ bộ phận muốn giới thiệu. Có thể ghi thêm yêu cầu như `Câu nói về phuộc trước dùng clip cận phuộc`. Khi mẫu khung hình không đủ chắc, trình dựng ưu tiên cảnh nguồn phù hợp hoặc cảnh tổng thể và giữ mạch lời.

### Hồ sơ xe đạp và học phong cách

Trong Studio, chọn **Xe đạp** ở ngành hàng hoặc ghi `xe đạp` trong hồ sơ shop hay ghi chú dựng. Sổ tay xe đạp có quy tắc phân biệt phuộc trước, giảm xóc sau, yên, cọc yên, bộ truyền động, phanh và cảnh toàn xe. Studio lưu các lựa chọn dựng và lần xuất theo hồ sơ shop trên máy để tham khảo cho những lượt tiếp theo. Bạn cũng có thể đưa video mẫu và chỉ dẫn vào công cụ học phong cách trong Studio. Đây là bộ nhớ của ứng dụng, không cần huấn luyện lại mô hình của nhà cung cấp.

[Xem sổ tay xe đạp](studio/ma-nguon/app/so-tay/xe-dap-nhan-dien-va-dung.md).

## 3. Gửi clip và duyệt trên điện thoại

1. Mở ứng dụng trên PC. Cho điện thoại và PC vào cùng Wi-Fi, rồi quét mã QR ở **Tổng quan**. Nếu mạng chặn các thiết bị nhìn thấy nhau, thử mạng riêng. Tính năng truy cập từ xa trong ứng dụng có thể dùng khi cần truy cập qua Internet.
2. Trên điện thoại mở **Gửi video**, chọn hai hoặc nhiều clip. Chọn **Đăng video**, chọn shop và kênh, rồi chọn **AI dựng chung thành một video** hoặc **AI dựng từng video riêng**. Giữ trang mở đến khi tải lên xong.
3. Máy tính nhận đủ clip, dựng video, xuất MP4, tạo ảnh bìa và chuẩn bị nội dung. Tiến độ hiện ở **Video gần đây**. Bạn có thể quay lại trang để kiểm tra sau, miễn là máy tính vẫn chạy ứng dụng.
4. Khi thấy **Xem video và duyệt bài**, mở bản MP4 và phát thử. Xem tiêu đề, mô tả, hashtag theo từng nền tảng và chọn ảnh bìa phù hợp. Bạn có thể chỉnh lời trước khi duyệt.
5. Xác nhận đủ ba mục **Đã xem video**, **Đồng ý ảnh bìa** và **Đồng ý caption**, rồi bấm **Duyệt và đăng**. Máy tính đưa bài vào hàng đăng. Điện thoại hiện kết quả theo kênh khi máy tính xử lý xong.

Nếu bản dựng hoặc nội dung thay đổi trước lúc duyệt, mở lại bài và kiểm tra phiên bản mới. Bản dựng chưa được duyệt sẽ nằm ở danh sách chờ. Luồng **Video đã dựng** vẫn có các lựa chọn chờ duyệt, đăng ngay hoặc hẹn giờ của phần đăng bài.

## 4. Chuyển file gốc hai chiều

### Điện thoại → máy tính

Chọn ảnh hoặc video rồi chọn **Chỉ chuyển sang máy**. Ứng dụng lưu đúng tệp nhận được vào thư mục **Downloads** của tài khoản Windows. Nếu trùng tên, ứng dụng thêm số vào tên bản mới. Giới hạn mỗi tệp là 2 GB. Có thể mở thư mục trực tiếp từ thông báo nhận file trên máy tính.

### Máy tính → điện thoại

1. Trong ứng dụng PC, mở **Cài đặt → Điện thoại đã kết nối**, chọn điện thoại đích, rồi bấm **Gửi ảnh, video sang điện thoại**.
2. Chọn một hoặc nhiều ảnh hoặc video. Sau khi gửi xong, trên điện thoại mở **Nhận file** để xem và tải bản gốc.
3. Trên trình duyệt HTTPS hỗ trợ chia sẻ file, chọn **Lưu vào ảnh / video**, mở menu lưu rồi chọn tác vụ lưu của thiết bị. Với Wi-Fi LAN dùng HTTP, file lớn hoặc định dạng không có trong menu chia sẻ, bấm **Tải xuống**. Sau đó mở tệp trong **Tệp/Downloads** và dùng chức năng chia sẻ hoặc lưu vào thư viện. JPG, PNG và MP4 thường dễ mở hơn HEIC, MKV hoặc AVI trên nhiều máy.

Quyền ghi vào thư viện ảnh nằm ở hệ điều hành điện thoại. Giao diện web cần người dùng xác nhận hành động lưu trong menu hệ thống. [Web Share API](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share) · [Tìm tệp tải xuống trên iPhone](https://support.apple.com/guide/iphone/find-your-downloaded-files-on-iphone-iphc9cd7266c/ios).

## 5. File, cập nhật và xử lý lỗi

| Mục | Vị trí mặc định |
| --- | --- |
| Dữ liệu ứng dụng chính và thiết bị ghép | `data/` |
| Clip nhận để dựng và video quản lý theo shop | `videos/<tên shop>/`, trong các mục **Đã nhận**, **Chờ đăng**, **Đã đăng**, **Lỗi** |
| Dự án có thể sửa lại và MP4 từ Studio | `studio/ma-nguon/app/du-an/` và `studio/ma-nguon/app/xuat/` |
| Bộ nhớ phong cách của Studio | `studio/ma-nguon/app/tro-ly/` |
| Tệp điện thoại gửi bằng chế độ chuyển gốc | **Downloads** của Windows |
| Tệp chờ nhận trên điện thoại | `data/gui-dien-thoai/`, lưu riêng theo thiết bị đã ghép |

Sao lưu dữ liệu và dự án trước khi cập nhật. Với Git, thoát ứng dụng rồi chạy `git pull --ff-only` và `.\setup.cmd`. Nếu dùng ZIP, giải nén phiên bản mới sang thư mục khác rồi chuyển dữ liệu cần giữ sang bản mới. Thông tin đăng nhập kênh và dữ liệu AI là dữ liệu riêng. Không đưa `data/`, clip, dự án, khóa API hoặc cấu hình có tài khoản lên Git. Khi dùng AI trực tuyến, khung hình, đoạn chép lời và ghi chú mà tính năng cần có thể được gửi đến nhà cung cấp đã chọn.

| Hiện tượng | Kiểm tra |
| --- | --- |
| Chạy `start.cmd` chưa lên | Chạy `setup.cmd` lại, kiểm tra WebView2 Runtime và xem thông báo lỗi trong cửa sổ cài |
| Điện thoại không mở được QR | Hai máy cùng mạng, ứng dụng PC còn mở, dùng mã QR mới. Cho phép ứng dụng qua Windows Firewall trên mạng riêng nếu Windows hỏi |
| Bản dựng chưa hiện | Kiểm tra đã gửi đủ clip, đăng nhập đúng nhà cung cấp và còn dung lượng trống. Sửa lỗi rồi bấm thử lại ở thẻ video |
| Video xem được nhưng không đăng | Kiểm tra các ô duyệt, kênh đang kết nối và lỗi trả về của từng kênh |
| Ảnh hoặc video chỉ nằm trong Downloads trên điện thoại | Mở tệp và dùng menu hệ thống để thêm vào thư viện nếu thiết bị hỗ trợ định dạng |
| Thiếu nhạc, hiệu ứng âm thanh hoặc giọng đọc | Bản GitHub dùng clip nguồn và âm thanh bạn thêm. Studio có các công cụ tùy chọn để cài thành phần giọng đọc, chép lời và hiệu ứng theo nhu cầu |

## Phát triển

```powershell
.\setup.cmd
.\check.cmd -SmokeTest
.\build-desktop.cmd
```

`app/` chứa máy chủ, giao diện PC, giao diện điện thoại và luồng xuất bản. `studio/ma-nguon/app/` chứa trình dựng, sổ tay và bộ nối AI. `desktop/` chứa cửa sổ Windows. Các bài kiểm thử dùng dữ liệu tạm và clip tổng hợp. [Hướng dẫn phát triển](docs/DEVELOPMENT.md) · [Đóng góp](CONTRIBUTING.md) · [Báo lỗi](https://github.com/luudhung/OmniCommerce-AI/issues).

Mã nguồn ứng dụng được công khai để tải và xem. Dự án chưa chọn giấy phép ứng dụng. Thư viện, phông chữ và công cụ bên thứ ba giữ giấy phép riêng. [Thông báo giấy phép của Studio](studio/ma-nguon/app/giay-phep).

### English quick start

Use Windows 10/11 x64. Extract the GitHub ZIP, run `setup.cmd`, then run `start.cmd`. Pair your phone with the QR code. Configure a Studio AI provider and connect your publishing channels on the PC. Upload source clips, review the resulting video, cover and caption on your phone, and approve the post. Transfer-only sends original files to Windows Downloads. To send originals to a phone, use the paired-device settings on the PC and open **Received files** on the phone. [Installation](docs/INSTALL.md) · [User guide](docs/USER-GUIDE.md).
