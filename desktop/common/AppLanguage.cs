using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;

namespace LdhVideo;

internal static class AppLanguage
{
    private static string code = Load();
    private static string FileName => Path.Combine(AppConstants.ThuMucDuLieu, "ui-language.txt");
    public static bool English => code == "en";
    private static string Load()
    {
        try { var saved = File.ReadAllText(FileName).Trim(); if (saved == "en" || saved == "vi") return saved; } catch { }
        return CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "vi" ? "vi" : "en";
    }
    public static void Set(string value)
    {
        if (value != "en" && value != "vi") return;
        if (code == value) return;
        code = value;
        try { Directory.CreateDirectory(AppConstants.ThuMucDuLieu); File.WriteAllText(FileName, value); } catch { }
    }
    public static string T(string value) => English && EnglishText.TryGetValue(value, out var translated) ? translated : value;
    private static readonly Dictionary<string, string> EnglishText = new Dictionary<string, string>
    {
        ["Chạy cùng Windows"] = "Start with Windows",
        ["Mở LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO"] = "Open LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO",
        ["Cho phép điện thoại kết nối (tường lửa)"] = "Allow phone connections (firewall)",
        ["Mở thư mục dữ liệu"] = "Open data folder",
        ["Thoát"] = "Exit",
        ["Đang khởi động..."] = "Starting...",
        ["Không chạy được máy chủ: "] = "Could not start the server: ",
        ["Không đổi được: "] = "Could not change this setting: ",
        ["đang chạy ở cổng "] = "running on port ",
        ["bản khác đang chạy ở cổng "] = "another instance is running on port ",
        ["máy chủ đang dừng, sẽ tự chạy lại"] = "server stopped; restarting automatically",
        ["Không khởi tạo được giao diện tích hợp. Hãy kiểm tra Microsoft Edge WebView2 Runtime.\n\n"] = "Could not initialize the workspace. Check Microsoft Edge WebView2 Runtime.\n\n",
        ["Không mở được giao diện tích hợp. Cần Microsoft Edge WebView2 Runtime để xem và trả lời chat trong ứng dụng."] = "Could not open the workspace. Microsoft Edge WebView2 Runtime is required for embedded chat.",
        ["Không mở được trình duyệt: "] = "Could not open the browser: ",
        ["\n\nHãy tự mở trình duyệt và vào địa chỉ:\n"] = "\n\nOpen this address in your browser:\n",
        ["Máy chủ gặp lỗi và đang tự chạy lại.\nNếu vẫn không dùng được: bấm chuột phải vào biểu tượng này > Mở thư mục dữ liệu, gửi file nhat-ky.txt cho người bán."] = "The server encountered an error and is restarting.\nIf it persists, use Open data folder and review nhat-ky.txt. Remove private details before sharing a log.",
        ["Máy chủ chưa chạy được.\nBấm chuột phải vào biểu tượng này > Mở thư mục dữ liệu, gửi file nhat-ky.txt cho người bán."] = "The server could not start.\nUse Open data folder to review nhat-ky.txt. Remove private details before sharing a log.",
        ["Thoát LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO?\n\nKhi thoát, điện thoại không gửi được video vào máy tính và bài đang đăng dở sẽ dừng lại."] = "Exit LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO?\n\nPhone transfers and active publishing jobs will stop.",
        ["Thiếu file của phần mềm (node\\node.exe hoặc app\\server.mjs).\n\nHãy cài lại LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO."] = "Required files are missing (node\\node.exe or app\\server.mjs).\n\nRun setup.cmd in the complete project folder.",
        ["Máy này đã có luật tường lửa cho phép điện thoại kết nối.\n\nNếu điện thoại vẫn không vào được: bấm Yes (Có) để đặt lại luật. Windows sẽ hỏi quyền quản trị."] = "A phone connection firewall rule already exists.\n\nChoose Yes to reset it if your phone still cannot connect. Windows will ask for administrator permission.",
        ["Thêm luật tường lửa của Windows để điện thoại cùng Wi-Fi gửi được video vào máy tính này?\n\nWindows sẽ hỏi quyền quản trị, bấm Yes (Có) ở hộp đó."] = "Add a Windows firewall rule for phone transfers on the same Wi-Fi?\n\nWindows will ask for administrator permission.",
        ["Đã cho phép.\n\nĐiện thoại bắt cùng Wi-Fi với máy tính, quét mã QR là kết nối được."] = "Connection allowed.\n\nUse the same Wi-Fi on your phone and PC, then scan the QR code.",
        ["Chưa thêm được luật tường lửa: "] = "Could not add the firewall rule: ",
        ["\n\nCách làm tay: mở Windows Security > Firewall & network protection > Allow an app through firewall > Allow another app, chọn file:\n"] = "\n\nTo configure it manually, open Windows Security > Firewall & network protection > Allow an app through firewall > Allow another app, then choose:\n",
        ["LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO (chạy ngầm khi mở máy)"] = "LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO (start in background)",
    };
}
