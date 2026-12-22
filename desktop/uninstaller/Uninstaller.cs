using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace LdhVideo;

internal static class Uninstaller
{
	private const string TIEN_TO_TAM = "LuuDinhHungVideo-go-";

	public static int BatDau()
	{
		string executablePath = Application.ExecutablePath;
		string value = AppConstants.ThuMucCai.TrimEnd('\\') + "\\";
		if (executablePath.StartsWith(value, StringComparison.OrdinalIgnoreCase))
		{
			string text = Path.Combine(Path.GetTempPath(), "LuuDinhHungVideo-go-" + Guid.NewGuid().ToString("N").Substring(0, 8) + ".exe");
			File.Copy(executablePath, text, overwrite: true);
			ProcessStartInfo processStartInfo = new ProcessStartInfo(text, "/go-tam");
			processStartInfo.UseShellExecute = false;
			processStartInfo.WorkingDirectory = Path.GetTempPath();
			Process.Start(processStartInfo);
			return 0;
		}
		return Chay();
	}

	public static int Chay()
	{
		string thuMucCai = AppConstants.ThuMucCai;
		string caption = "Gỡ cài LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO";
		string text = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "LuuDinhHungVideo");
		if (!Directory.Exists(thuMucCai) && !File.Exists(AppConstants.LoiTatMenu))
		{
			MessageBox.Show("Máy này chưa cài LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO.", caption, MessageBoxButtons.OK, MessageBoxIcon.Asterisk);
			TuXoa();
			return 0;
		}
		DialogResult dialogResult = MessageBox.Show("Gỡ LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO khỏi máy này?\n\nCài đặt, tài khoản đã kết nối và danh sách video được GIỮ LẠI ở:\n" + text, caption, MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2);
		if (dialogResult != DialogResult.Yes)
		{
			TuXoa();
			return 0;
		}
		Installation.DongBanDangChay(thuMucCai);
		Shortcuts.Xoa(AppConstants.LoiTatManHinh);
		Shortcuts.Xoa(AppConstants.LoiTatMenu);
		Shortcuts.Xoa(AppConstants.LoiTatKhoiDong);
		Installation.XoaLoiTatCu();
		try
		{
			Registry.CurrentUser.DeleteSubKeyTree("Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\LuuDinhHungVideo", throwOnMissingSubKey: false);
		}
		catch
		{
		}
		if (Firewall.DaCoLuat(null))
		{
			DialogResult dialogResult2 = MessageBox.Show("Xóa luôn luật tường lửa đã thêm cho LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO?\n\nWindows sẽ hỏi quyền quản trị, bấm Yes (Có) ở hộp đó.", caption, MessageBoxButtons.YesNo, MessageBoxIcon.Question);
			if (dialogResult2 == DialogResult.Yes && !Firewall.XoaLuat(out var loi))
			{
				MessageBox.Show("Chưa xóa được luật tường lửa: " + loi, caption, MessageBoxButtons.OK, MessageBoxIcon.Exclamation);
			}
		}
		string text2 = "";
		string text3 = "";
		try
		{
			text2 = Installation.XoaPhanMem(thuMucCai);
		}
		catch (Exception ex)
		{
			text3 = ex.Message;
		}
		string text4 = "Đã gỡ LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO.";
		if (text3 != "" || (text2 == "" && Directory.Exists(thuMucCai)))
		{
			text4 = text4 + "\n\nCòn vài file chưa xóa được, có thể tự xóa thư mục:\n" + thuMucCai;
		}
		if (text2 != "")
		{
			text4 = text4 + "\n\nVideo đã nhận vẫn còn nguyên ở:\n" + text2;
		}
		text4 = text4 + "\n\nCài đặt và tài khoản đã kết nối vẫn còn ở:\n" + text + "\n(muốn xóa hẳn thì tự xóa thư mục đó)";
		MessageBox.Show(text4, caption, MessageBoxButtons.OK, MessageBoxIcon.Asterisk);
		TuXoa();
		return 0;
	}

	private static void TuXoa()
	{
		try
		{
			string executablePath = Application.ExecutablePath;
			if (Path.GetFileName(executablePath).StartsWith("LuuDinhHungVideo-go-", StringComparison.OrdinalIgnoreCase) && executablePath.IndexOf('"') < 0)
			{
				ProcessStartInfo processStartInfo = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "cmd.exe"), "/d /s /c \"ping -n 4 127.0.0.1 >nul & del /f /q \"" + executablePath + "\"\"");
				processStartInfo.UseShellExecute = false;
				processStartInfo.CreateNoWindow = true;
				Process.Start(processStartInfo);
			}
		}
		catch
		{
		}
	}
}
