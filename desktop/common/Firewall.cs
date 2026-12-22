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

internal static class Firewall
{
	private static string Netsh => Path.Combine(Environment.SystemDirectory, "netsh.exe");

	public static bool DaCoLuat(string nodeExe)
	{
		if (Processes.ChayAn(Netsh, "advfirewall firewall show rule name=\"LuuDinhHungVideo\" verbose", 10000, out var ra) != 0)
		{
			return false;
		}
		if (string.IsNullOrEmpty(nodeExe))
		{
			return true;
		}
		if (ra.IndexOf(nodeExe, StringComparison.OrdinalIgnoreCase) >= 0)
		{
			return true;
		}
		foreach (char c in nodeExe)
		{
			if (c > '\u007f')
			{
				return true;
			}
		}
		return false;
	}

	public static bool ThemLuat(string nodeExe, out string loi)
	{
		loi = "";
		if (nodeExe.IndexOf('"') >= 0)
		{
			loi = "Đường dẫn cài đặt không hợp lệ";
			return false;
		}
		string text = "netsh advfirewall firewall delete rule name=all dir=in program=\"" + nodeExe + "\" >nul 2>&1";
		string text2 = "netsh advfirewall firewall add rule name=\"LuuDinhHungVideo\" dir=in action=allow program=\"" + nodeExe + "\" enable=yes profile=any";
		string file = Path.Combine(Environment.SystemDirectory, "cmd.exe");
		if (!ChayQuanTri(file, "/d /s /c \"" + text + " & " + text2 + "\"", out loi))
		{
			return false;
		}
		if (DaCoLuat(nodeExe))
		{
			return true;
		}
		loi = "Windows không thêm được luật tường lửa";
		return false;
	}

	public static bool XoaLuat(out string loi)
	{
		return ChayQuanTri(Netsh, "advfirewall firewall delete rule name=\"LuuDinhHungVideo\"", out loi);
	}

	private static bool ChayQuanTri(string file, string thamSo, out string loi)
	{
		loi = "";
		try
		{
			ProcessStartInfo processStartInfo = new ProcessStartInfo(file, thamSo);
			processStartInfo.UseShellExecute = true;
			processStartInfo.Verb = "runas";
			processStartInfo.WindowStyle = ProcessWindowStyle.Hidden;
			using (Process process = Process.Start(processStartInfo))
			{
				if (process == null)
				{
					loi = "Không chạy được lệnh";
					return false;
				}
				if (!process.WaitForExit(60000))
				{
					loi = "Lệnh chạy quá lâu";
					return false;
				}
			}
			return true;
		}
		catch (Win32Exception ex)
		{
			loi = ((ex.NativeErrorCode == 1223) ? "Bạn đã bấm Không ở hộp hỏi quyền quản trị của Windows" : ex.Message);
			return false;
		}
		catch (Exception ex2)
		{
			loi = ex2.Message;
			return false;
		}
	}
}
