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
	public const string TEN = "QUAY VIDEO · DỰNG & ĐĂNG";

	public const string PHIEN_BAN = "";

	public const string HANG = "LUU DINH HUNG";

	public const string TEN_EXE = "LuuDinhHungVideo.exe";

	public const string TEN_GO = "Uninstall.exe";

	public const string TEN_LOI_TAT = "LUU DINH HUNG QUAY VIDEO - DUNG VA DANG.lnk";

	public const string TEN_LOI_TAT_CU = "LUU DINH HUNG.lnk";

	public const string LUAT_TUONG_LUA = "LuuDinhHungVideoStudio";

	public const string KHOA_GO = "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\LuuDinhHungVideoStudio";

	public const string MUTEX = "Local\\LuuDinhHungVideoStudio.LauncherContext";

	public const string SK_MO = "Local\\LuuDinhHungVideoStudio.Mo";

	public const string SK_THOAT = "Local\\LuuDinhHungVideoStudio.Thoat";

	public const int CONG_MAC_DINH = 7899;

	private static string Local => Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);

	public static string ThuMucCai => Path.Combine(Local, "Programs", "LuuDinhHungVideoStudio");

	public static string ThuMucDuLieu
	{
		get
		{
			string environmentVariable = Environment.GetEnvironmentVariable("LDH_DATA_DIR");
			if (!string.IsNullOrEmpty(environmentVariable))
			{
				return environmentVariable;
			}
			return Path.Combine(Local, "LuuDinhHungVideoStudio", "data");
		}
	}

	public static string LoiTatManHinh => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "LUU DINH HUNG QUAY VIDEO - DUNG VA DANG.lnk");

	public static string LoiTatMenu => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "LUU DINH HUNG QUAY VIDEO - DUNG VA DANG.lnk");

	public static string LoiTatKhoiDong => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup), "LUU DINH HUNG QUAY VIDEO - DUNG VA DANG.lnk");
}
