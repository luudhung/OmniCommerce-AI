using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;

internal static class HeThong
{
	private struct RECT
	{
		public int L;

		public int T;

		public int R;

		public int B;
	}

	[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
	private struct SHFILEOPSTRUCT
	{
		public IntPtr hwnd;

		public uint wFunc;

		public string pFrom;

		public string pTo;

		public ushort fFlags;

		public bool fAnyOperationsAborted;

		public IntPtr hNameMappings;

		public string lpszProgressTitle;
	}

	private const string DUOI_VIDEO = "*.mp4;*.mov;*.webm;*.mkv;*.m4v";

	private const string DUOI_ANH = "*.jpg;*.jpeg;*.png;*.webp";

	[DllImport("user32.dll")]
	private static extern bool SetProcessDpiAwarenessContext(IntPtr v);

	[DllImport("user32.dll")]
	private static extern bool SetProcessDPIAware();

	[DllImport("user32.dll")]
	private static extern IntPtr GetForegroundWindow();

	[DllImport("user32.dll")]
	private static extern bool GetWindowRect(IntPtr h, out RECT r);

	[DllImport("user32.dll")]
	private static extern bool IsIconic(IntPtr h);

	[DllImport("user32.dll")]
	private static extern int GetSystemMetrics(int i);

	[DllImport("dwmapi.dll")]
	private static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int n);

	[DllImport("shell32.dll", CharSet = CharSet.Unicode)]
	private static extern int SHFileOperation(ref SHFILEOPSTRUCT op);

	[STAThread]
	private static int Main(string[] a)
	{
		try
		{
			SetProcessDpiAwarenessContext(new IntPtr(-4));
		}
		catch
		{
			try
			{
				SetProcessDPIAware();
			}
			catch
			{
			}
		}
		StreamWriter streamWriter = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(encoderShouldEmitUTF8Identifier: false));
		streamWriter.AutoFlush = true;
		StreamWriter ra = streamWriter;
		try
		{
			string text = ((a.Length > 0) ? a[0] : "");
			switch (text)
			{
			case "ung-dung":
				return UngDung(ra);
			case "thung-rac":
				return ThungRac(ra);
			case "chup":
				if (a.Length > 1)
				{
					return Chup(ra, a[1]);
				}
				break;
			}
			switch (text)
			{
			case "chon-thu-muc":
				return ChonThuMuc(ra, (a.Length > 1) ? a[1] : "", (a.Length > 2) ? a[2] : "Chọn thư mục");
			case "chon-file":
				return ChonFile(ra, (a.Length > 1) ? a[1] : "Chọn video / ảnh", (a.Length > 2) ? a[2] : "");
			case "mo-cua-so":
				if (a.Length > 1)
				{
					return MoCuaSo(ra, a[1]);
				}
				break;
			}
			if (text == "dong-cua-so" && a.Length > 2)
			{
				return DongCuaSo(ra, a[1], a[2]);
			}
			Console.Error.WriteLine("Việc lạ: " + text);
			return 2;
		}
		catch (Exception ex)
		{
			Console.Error.WriteLine(ex.Message);
			return 1;
		}
	}

	private static int UngDung(TextWriter ra)
	{
		dynamic val = Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application"));
		try
		{
			dynamic val2 = val.NameSpace("shell:::{4234d49b-0245-4df3-b780-3893943456e1}");
			if (val2 == null)
			{
				return 1;
			}
			foreach (dynamic item in val2.Items())
			{
				string text = item.Name;
				string text2 = item.Path;
				if (!string.IsNullOrEmpty(text) && !string.IsNullOrEmpty(text2))
				{
					ra.WriteLine(text.Replace('\t', ' ') + "\t" + text2);
				}
			}
		}
		finally
		{
			Marshal.ReleaseComObject(val);
		}
		return 0;
	}

	private static int ThungRac(TextWriter ra)
	{
		JavaScriptSerializer javaScriptSerializer = new JavaScriptSerializer();
		javaScriptSerializer.MaxJsonLength = int.MaxValue;
		string[] array = javaScriptSerializer.Deserialize<string[]>(Environment.GetEnvironmentVariable("ATD_THUNG_RAC") ?? "[]") ?? new string[0];
		for (int i = 0; i < array.Length; i++)
		{
			bool flag = false;
			try
			{
				SHFILEOPSTRUCT op = new SHFILEOPSTRUCT
				{
					wFunc = 3u,
					pFrom = array[i] + "\0\0",
					fFlags = 1108
				};
				flag = SHFileOperation(ref op) == 0 && !op.fAnyOperationsAborted;
			}
			catch
			{
			}
			ra.WriteLine((flag ? "OK " : "LOI ") + i);
		}
		return 0;
	}

	private static int Chup(TextWriter ra, string file)
	{
		IntPtr foregroundWindow = GetForegroundWindow();
		RECT r = default(RECT);
		if (foregroundWindow != IntPtr.Zero && !IsIconic(foregroundWindow) && DwmGetWindowAttribute(foregroundWindow, 9, out r, 16) != 0)
		{
			GetWindowRect(foregroundWindow, out r);
		}
		int num = r.R - r.L;
		int num2 = r.B - r.T;
		if (num < 200 || num2 < 150)
		{
			r.L = 0;
			r.T = 0;
			num = GetSystemMetrics(0);
			num2 = GetSystemMetrics(1);
		}
		using (Bitmap bitmap = new Bitmap(num, num2))
		{
			using (Graphics graphics = Graphics.FromImage(bitmap))
			{
				graphics.CopyFromScreen(r.L, r.T, 0, 0, new Size(num, num2));
			}
			bitmap.Save(file, ImageFormat.Png);
		}
		ra.WriteLine("OK " + num + " x " + num2);
		return 0;
	}

	private static int ChonThuMuc(TextWriter ra, string dau, string moTa)
	{
		Application.EnableVisualStyles();
		Form form = new Form();
		form.TopMost = true;
		form.ShowInTaskbar = false;
		form.FormBorderStyle = FormBorderStyle.None;
		form.StartPosition = FormStartPosition.CenterScreen;
		form.Size = new Size(1, 1);
		form.Opacity = 0.0;
		using (Form form2 = form)
		{
			FolderBrowserDialog folderBrowserDialog = new FolderBrowserDialog();
			folderBrowserDialog.Description = moTa;
			folderBrowserDialog.ShowNewFolderButton = true;
			using FolderBrowserDialog folderBrowserDialog2 = folderBrowserDialog;
			if (Directory.Exists(dau))
			{
				folderBrowserDialog2.SelectedPath = dau;
			}
			form2.Show();
			form2.Activate();
			if (folderBrowserDialog2.ShowDialog(form2) == DialogResult.OK && !string.IsNullOrEmpty(folderBrowserDialog2.SelectedPath))
			{
				ra.WriteLine(folderBrowserDialog2.SelectedPath);
			}
		}
		return 0;
	}

	private static int ChonFile(TextWriter ra, string moTa, string dau)
	{
		Application.EnableVisualStyles();
		IFileOpenDialog fileOpenDialog = (IFileOpenDialog)new HopChonFile();
		TheoDoiChon theo = new TheoDoiChon
		{
			Hop = fileOpenDialog
		};
		List<string> list = new List<string>();
		uint moc = 0u;
		Form form = new Form();
		form.TopMost = true;
		form.ShowInTaskbar = false;
		form.FormBorderStyle = FormBorderStyle.None;
		form.StartPosition = FormStartPosition.CenterScreen;
		form.Size = new Size(1, 1);
		form.Opacity = 0.0;
		using (Form form2 = form)
		{
			try
			{
				fileOpenDialog.GetOptions(out var fos);
				fileOpenDialog.SetOptions(fos | 0x200 | 0x1000 | 0x800 | 0x40 | 8);
				fileOpenDialog.SetTitle(moTa);
				fileOpenDialog.SetFileTypes(3u, new LocFile[3]
				{
					new LocFile
					{
						Ten = "Video / ảnh",
						Duoi = "*.mp4;*.mov;*.webm;*.mkv;*.m4v;*.jpg;*.jpeg;*.png;*.webp"
					},
					new LocFile
					{
						Ten = "Video",
						Duoi = "*.mp4;*.mov;*.webm;*.mkv;*.m4v"
					},
					new LocFile
					{
						Ten = "Ảnh",
						Duoi = "*.jpg;*.jpeg;*.png;*.webp"
					}
				});
				fileOpenDialog.SetFileTypeIndex(1u);
				bool flag = !string.IsNullOrEmpty(dau) && Directory.Exists(dau);
				Guid ma = new Guid(flag ? "5f0b8a3e-2c71-4d4a-9e1b-7c6d2a9f0e14" : "c8e2f6a1-3b5d-4e7f-8a9c-1d2e3f4a5b6c");
				fileOpenDialog.SetClientGuid(ref ma);
				if (flag)
				{
					try
					{
						fileOpenDialog.ClearClientData();
					}
					catch
					{
					}
				}
				try
				{
					fileOpenDialog.SetFileName("");
				}
				catch
				{
				}
				IShellItem shellItem = MucShell(flag ? dau : Environment.GetFolderPath(Environment.SpecialFolder.MyVideos));
				if (shellItem != null)
				{
					if (flag)
					{
						fileOpenDialog.SetFolder(shellItem);
					}
					else
					{
						fileOpenDialog.SetDefaultFolder(shellItem);
					}
				}
				fileOpenDialog.Advise(theo, out moc);
				form2.Show();
				form2.Activate();
				if (fileOpenDialog.Show(form2.Handle) == 0)
				{
					fileOpenDialog.GetResults(out var mang);
					list.AddRange(DuongDan(mang));
				}
			}
			finally
			{
				if (moc != 0)
				{
					try
					{
						fileOpenDialog.Unadvise(moc);
					}
					catch
					{
					}
				}
				Marshal.ReleaseComObject(fileOpenDialog);
			}
		}
		Func<string, int> luc = (string d) => theo.ThuTu.FindIndex((string x) => string.Equals(x, d, StringComparison.OrdinalIgnoreCase));
		List<string> list2 = (from x in list.Select((string d, int i) => new
			{
				d = d,
				i = i,
				k = luc(d)
			})
			orderby (x.k >= 0) ? x.k : int.MaxValue, x.i
			select x.d).ToList();
		bool flag2 = theo.LanLuot && list2.Count > 1 && list2.All((string d) => luc(d) >= 0);
		Dictionary<string, object> dictionary = new Dictionary<string, object>();
		dictionary.Add("ds", list2);
		dictionary.Add("lan_luot", flag2);
		Dictionary<string, object> dictionary2 = dictionary;
		if (!string.IsNullOrEmpty(dau) && Directory.Exists(dau))
		{
			dictionary2["goc"] = list;
		}
		ra.WriteLine(new JavaScriptSerializer().Serialize(dictionary2));
		return 0;
	}

	internal static List<string> DuongDan(IShellItemArray mang)
	{
		List<string> list = new List<string>();
		if (mang == null)
		{
			return list;
		}
		try
		{
			mang.GetCount(out var so);
			for (uint num = 0u; num < so; num++)
			{
				mang.GetItemAt(num, out var it);
				IntPtr ten = IntPtr.Zero;
				try
				{
					it.GetDisplayName(2147844096u, out ten);
					string text = Marshal.PtrToStringUni(ten);
					if (!string.IsNullOrEmpty(text))
					{
						list.Add(text);
					}
				}
				catch
				{
				}
				finally
				{
					if (ten != IntPtr.Zero)
					{
						Marshal.FreeCoTaskMem(ten);
					}
					Marshal.ReleaseComObject(it);
				}
			}
			return list;
		}
		finally
		{
			Marshal.ReleaseComObject(mang);
		}
	}

	[DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
	private static extern void SHCreateItemFromParsingName(string duong, IntPtr pbc, [In] ref Guid riid, [MarshalAs(UnmanagedType.Interface)] out IShellItem it);

	private static IShellItem MucShell(string duong)
	{
		try
		{
			Guid riid = typeof(IShellItem).GUID;
			SHCreateItemFromParsingName(duong, IntPtr.Zero, ref riid, out var it);
			return it;
		}
		catch
		{
			return null;
		}
	}

	private static int MoCuaSo(TextWriter ra, string bat)
	{
		ProcessStartInfo processStartInfo = new ProcessStartInfo(bat);
		processStartInfo.UseShellExecute = true;
		processStartInfo.WorkingDirectory = Path.GetDirectoryName(Path.GetFullPath(bat));
		using (Process process = Process.Start(processStartInfo))
		{
			if (process == null)
			{
				return 1;
			}
			ra.WriteLine(process.Id + " " + process.StartTime.ToUniversalTime().Ticks);
		}
		return 0;
	}

	private static int DongCuaSo(TextWriter ra, string pidChu, string mocChu)
	{
		if (!int.TryParse(pidChu, out var result) || !long.TryParse(mocChu, out var result2) || result <= 0)
		{
			return 2;
		}
		try
		{
			using Process process = Process.GetProcessById(result);
			if (Math.Abs(process.StartTime.ToUniversalTime().Ticks - result2) > 10000000)
			{
				ra.WriteLine("KHONG pid da thuoc tien trinh khac");
				return 0;
			}
		}
		catch
		{
			ra.WriteLine("KHONG cua so da dong");
			return 0;
		}
		ProcessStartInfo processStartInfo = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "taskkill.exe"), "/PID " + result + " /T /F");
		processStartInfo.UseShellExecute = false;
		processStartInfo.CreateNoWindow = true;
		using (Process process2 = Process.Start(processStartInfo))
		{
			process2.WaitForExit(10000);
		}
		ra.WriteLine("OK");
		return 0;
	}
}
