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

internal static class Installation
{
	public delegate void BaoTienDo(int phanTram, string chu);

	public static void DongBanDangChay(string thuMuc)
	{
		Processes.BaoSuKien("Local\\LuuDinhHungVideo.Thoat");
		for (int i = 0; i < 40; i++)
		{
			if (!Processes.TonTaiMutex("Local\\LuuDinhHungVideo.LauncherContext"))
			{
				break;
			}
			Thread.Sleep(250);
		}
		foreach (Process item in Processes.ChayTuThuMuc(thuMuc))
		{
			try
			{
				item.Kill();
				item.WaitForExit(5000);
			}
			catch
			{
			}
			finally
			{
				item.Dispose();
			}
		}
		Thread.Sleep(300);
	}

	public static long GiaiNen(Stream goi, string dich, Action<int> tienDo)
	{
		long num = 0L;
		long num2 = 0L;
		string value = Path.GetFullPath(dich).TrimEnd('\\') + "\\";
		using ZipArchive zipArchive = new ZipArchive(goi, ZipArchiveMode.Read);
		foreach (ZipArchiveEntry entry in zipArchive.Entries)
		{
			num += entry.Length;
		}
		byte[] array = new byte[1048576];
		int num3 = -1;
		foreach (ZipArchiveEntry entry2 in zipArchive.Entries)
		{
			string text = entry2.FullName.Replace('/', '\\');
			int num4 = text.IndexOf('\\');
			if (num4 < 0)
			{
				continue;
			}
			text = text.Substring(num4 + 1);
			if (text.Length == 0)
			{
				continue;
			}
			string fullPath = Path.GetFullPath(Path.Combine(dich, text));
			if (!fullPath.StartsWith(value, StringComparison.OrdinalIgnoreCase))
			{
				throw new InvalidDataException("Gói cài sai đường dẫn: " + entry2.FullName);
			}
			if (text.EndsWith("\\"))
			{
				Directory.CreateDirectory(fullPath);
				continue;
			}
			Directory.CreateDirectory(Path.GetDirectoryName(fullPath));
			using (Stream stream = entry2.Open())
			{
				using FileStream fileStream = new FileStream(fullPath, FileMode.Create, FileAccess.Write, FileShare.None, 65536);
				int num5;
				while ((num5 = stream.Read(array, 0, array.Length)) > 0)
				{
					fileStream.Write(array, 0, num5);
					num2 += num5;
					int num6 = (int)((num > 0) ? (num2 * 100 / num) : 100);
					if (num6 != num3 && tienDo != null)
					{
						num3 = num6;
						tienDo(num6);
					}
				}
			}
			try
			{
				File.SetLastWriteTime(fullPath, entry2.LastWriteTime.LocalDateTime);
			}
			catch
			{
			}
		}
		return num;
	}

	public static void XoaThuMuc(string thuMuc)
	{
		string fullPath = Path.GetFullPath(thuMuc);
		if (!fullPath.StartsWith(AppConstants.ThuMucCai, StringComparison.OrdinalIgnoreCase) || AppConstants.ThuMucCai.Length < 12)
		{
			throw new InvalidOperationException("Không xóa thư mục ngoài nơi cài: " + fullPath);
		}
		if (!Directory.Exists(fullPath))
		{
			return;
		}
		for (int i = 0; i < 8; i++)
		{
			try
			{
				string[] files = Directory.GetFiles(fullPath, "*", SearchOption.AllDirectories);
				foreach (string path in files)
				{
					try
					{
						File.SetAttributes(path, FileAttributes.Normal);
					}
					catch
					{
					}
				}
				Directory.Delete(fullPath, recursive: true);
				break;
			}
			catch (DirectoryNotFoundException)
			{
				break;
			}
			catch
			{
				Thread.Sleep(400);
			}
		}
	}

	private static void DoiTen(string tu, string den)
	{
		Exception ex = null;
		for (int i = 0; i < 12; i++)
		{
			try
			{
				Directory.Move(tu, den);
				return;
			}
			catch (Exception ex2)
			{
				ex = ex2;
				Thread.Sleep(500);
			}
		}
		throw new IOException("Không ghi được vào thư mục cài (" + tu + "). Đóng LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO và các cửa sổ đang mở thư mục đó rồi bấm Cài đặt lại.\n\n" + ((ex == null) ? "" : ex.Message));
	}

	public static void XoaLoiTatCu()
	{
		Environment.SpecialFolder[] array = new Environment.SpecialFolder[3]
		{
			Environment.SpecialFolder.DesktopDirectory,
			Environment.SpecialFolder.Programs,
			Environment.SpecialFolder.Startup
		};
		foreach (Environment.SpecialFolder folder in array)
		{
			try
			{
				Shortcuts.Xoa(Path.Combine(Environment.GetFolderPath(folder), "LUU DINH HUNG.lnk"));
			}
			catch
			{
			}
		}
	}

	public static void Cai(bool loiTatManHinh, bool chayCungWindows, bool tuongLua, BaoTienDo bao, out string ghiChu)
	{
		ghiChu = "";
		Assembly executingAssembly = Assembly.GetExecutingAssembly();
		string thuMucCai = AppConstants.ThuMucCai;
		string text = thuMucCai + ".moi";
		string text2 = thuMucCai + ".cu";
		string text3 = Path.Combine(thuMucCai, "LuuDinhHungVideo.exe");
		bao(1, "Đang đóng bản đang chạy (nếu có)…");
		DongBanDangChay(thuMucCai);
		bao(3, "Đang chép file…");
		XoaThuMuc(text);
		Directory.CreateDirectory(text);
		long num;
		using (Stream stream = executingAssembly.GetManifestResourceStream("goi.zip"))
		{
			if (stream == null)
			{
				throw new InvalidOperationException("Bộ cài thiếu gói phần mềm");
			}
			num = GiaiNen(stream, text, delegate(int pt)
			{
				bao(3 + pt * 85 / 100, "Đang chép file… " + pt + "%");
			});
		}
		if (!File.Exists(Path.Combine(text, "LuuDinhHungVideo.exe")) || !File.Exists(Path.Combine(text, "app", "server.mjs")) || !File.Exists(Path.Combine(text, "node", "node.exe")))
		{
			throw new InvalidDataException("Gói phần mềm trong bộ cài không đủ file. Tải lại bộ cài.");
		}
		using (Stream stream2 = executingAssembly.GetManifestResourceStream("go-cai-dat.exe"))
		{
			if (stream2 != null)
			{
				using FileStream destination = File.Create(Path.Combine(text, "Uninstall.exe"));
				stream2.CopyTo(destination);
			}
		}
		bao(90, "Đang thay bản cũ…");
		string text4 = Path.Combine(text2, "app", "videos");
		string text5 = Path.Combine(text, "app", "videos");
		bool flag = Directory.Exists(thuMucCai);
		if (flag)
		{
			XoaThuMuc(text2);
			DoiTen(thuMucCai, text2);
		}
		bool flag2 = false;
		try
		{
			if (flag && Directory.Exists(text4) && !Directory.Exists(text5))
			{
				Directory.Move(text4, text5);
				flag2 = true;
			}
			DoiTen(text, thuMucCai);
		}
		catch
		{
			try
			{
				if (flag2 && Directory.Exists(text5))
				{
					Directory.Move(text5, text4);
				}
				if (flag && !Directory.Exists(thuMucCai) && Directory.Exists(text2))
				{
					Directory.Move(text2, thuMucCai);
				}
			}
			catch
			{
			}
			throw;
		}
		XoaThuMuc(text2);
		bao(93, "Đang tạo lối tắt…");
		string moTa = "Quét QR gửi video vào máy tính, AI viết nội dung, đăng TikTok / Facebook / YouTube";
		try
		{
			XoaLoiTatCu();
			Shortcuts.Tao(AppConstants.LoiTatMenu, text3, "", thuMucCai, moTa);
			if (loiTatManHinh)
			{
				Shortcuts.Tao(AppConstants.LoiTatManHinh, text3, "", thuMucCai, moTa);
			}
			if (chayCungWindows)
			{
				Shortcuts.Tao(AppConstants.LoiTatKhoiDong, text3, "--no-open", thuMucCai, "LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO (chạy ngầm khi mở máy)");
			}
			else
			{
				Shortcuts.Xoa(AppConstants.LoiTatKhoiDong);
			}
		}
		catch (Exception ex)
		{
			string text6 = ghiChu;
			ghiChu = text6 + "Chưa tạo được lối tắt (" + ex.Message + "). Mở phần mềm bằng file: " + text3 + "\n";
		}
		bao(95, "Đang ghi thông tin gỡ cài…");
		try
		{
			using RegistryKey registryKey = Registry.CurrentUser.CreateSubKey("Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\LuuDinhHungVideo");
			registryKey.SetValue("DisplayName", "LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO");
			registryKey.SetValue("DisplayVersion", "");
			registryKey.SetValue("Publisher", "LUU DINH HUNG");
			registryKey.SetValue("InstallLocation", thuMucCai);
			registryKey.SetValue("DisplayIcon", text3);
			registryKey.SetValue("UninstallString", "\"" + Path.Combine(thuMucCai, "Uninstall.exe") + "\" /go");
			registryKey.SetValue("InstallDate", DateTime.Now.ToString("yyyyMMdd"));
			registryKey.SetValue("NoModify", 1, RegistryValueKind.DWord);
			registryKey.SetValue("NoRepair", 1, RegistryValueKind.DWord);
			registryKey.SetValue("EstimatedSize", (int)Math.Min(2147483647L, num / 1024), RegistryValueKind.DWord);
		}
		catch (Exception ex2)
		{
			ghiChu = ghiChu + "Chưa ghi được mục gỡ cài (" + ex2.Message + ").\n";
		}
		if (tuongLua)
		{
			bao(97, "Đang thêm luật tường lửa: bấm Yes (Có) ở hộp Windows hỏi…");
			if (!Firewall.ThemLuat(Path.Combine(thuMucCai, "node", "node.exe"), out var loi))
			{
				ghiChu = ghiChu + "Chưa cho phép điện thoại kết nối (" + loi + "). Làm sau cũng được: bấm chuột phải vào biểu tượng LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO ở góc phải thanh tác vụ > Cho phép điện thoại kết nối.\n";
			}
		}
		bao(100, "Đã cài xong.");
	}

	public static string XoaPhanMem(string dich)
	{
		if (!Directory.Exists(dich))
		{
			return "";
		}
		string text = Path.Combine(dich, "app");
		string text2 = Path.Combine(text, "videos");
		bool flag = false;
		try
		{
			flag = Directory.Exists(text2) && Directory.GetFileSystemEntries(text2).Length > 0;
		}
		catch
		{
		}
		if (!flag)
		{
			XoaThuMuc(dich);
			return "";
		}
		string[] directories = Directory.GetDirectories(dich);
		foreach (string text3 in directories)
		{
			if (!string.Equals(text3.TrimEnd('\\'), text, StringComparison.OrdinalIgnoreCase))
			{
				XoaThuMuc(text3);
			}
		}
		string[] files = Directory.GetFiles(dich);
		foreach (string path in files)
		{
			try
			{
				File.SetAttributes(path, FileAttributes.Normal);
				File.Delete(path);
			}
			catch
			{
			}
		}
		string[] directories2 = Directory.GetDirectories(text);
		foreach (string text4 in directories2)
		{
			if (!string.Equals(text4.TrimEnd('\\'), text2, StringComparison.OrdinalIgnoreCase))
			{
				XoaThuMuc(text4);
			}
		}
		string[] files2 = Directory.GetFiles(text);
		foreach (string path2 in files2)
		{
			try
			{
				File.SetAttributes(path2, FileAttributes.Normal);
				File.Delete(path2);
			}
			catch
			{
			}
		}
		return text2;
	}
}
