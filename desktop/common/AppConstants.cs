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

internal static class AppConstants
{
	public const string TEN = "LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO";

	public const string PHIEN_BAN = "";

	public const string HANG = "LUU DINH HUNG";

	public const string TEN_EXE = "LuuDinhHungVideo.exe";

	public const string TEN_GO = "Uninstall.exe";

	public const string TEN_LOI_TAT = "LUU DINH HUNG TRANFER - AUTO UPLOAD VIDEO.lnk";

	public const string TEN_LOI_TAT_CU = "LUU DINH HUNG.lnk";

	public const string LUAT_TUONG_LUA = "LuuDinhHungVideo";

	public const string KHOA_GO = "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\LuuDinhHungVideo";

	public const string MUTEX = "Local\\LuuDinhHungVideo.LauncherContext";

	public const string SK_MO = "Local\\LuuDinhHungVideo.Mo";

	public const string SK_THOAT = "Local\\LuuDinhHungVideo.Thoat";

	public const int CONG_MAC_DINH = 7799;

	private static string Local => Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);

	public static string ThuMucCai => Path.Combine(Local, "Programs", "LuuDinhHungVideo");

	public static string ThuMucDuLieu
	{
		get
		{
			string environmentVariable = Environment.GetEnvironmentVariable("LDH_DATA_DIR");
			if (!string.IsNullOrEmpty(environmentVariable))
			{
				return environmentVariable;
			}
			return Path.Combine(Local, "LuuDinhHungVideo", "data");
		}
	}

	public static string LoiTatManHinh => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "LUU DINH HUNG TRANFER - AUTO UPLOAD VIDEO.lnk");

	public static string LoiTatMenu => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "LUU DINH HUNG TRANFER - AUTO UPLOAD VIDEO.lnk");

	public static string LoiTatKhoiDong => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup), "LUU DINH HUNG TRANFER - AUTO UPLOAD VIDEO.lnk");
}
