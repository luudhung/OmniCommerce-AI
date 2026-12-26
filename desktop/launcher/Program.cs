using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

namespace LdhVideo;

internal static class Program
{
	[STAThread]
	private static int Main(string[] args)
	{
		bool flag = false;
		bool exit = false;
		foreach (string a in args)
		{
			if(string.Equals(a,"--exit",StringComparison.OrdinalIgnoreCase))exit=true;
			if (string.Equals(a, "--no-open", StringComparison.OrdinalIgnoreCase))
			{
				flag = true;
			}
		}
		string directoryName = Path.GetDirectoryName(Application.ExecutablePath);
		// A source checkout keeps generated executables under desktop/build.
		if (!Directory.Exists(Path.Combine(directoryName, "app"))) {
			var candidate=Path.GetFullPath(Path.Combine(directoryName,"..",".."));
			if(File.Exists(Path.Combine(candidate,"app","server.mjs")) && File.Exists(Path.Combine(candidate,"node","node.exe"))) directoryName=candidate;
		}
		if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("LDH_DATA_DIR")))
			Environment.SetEnvironmentVariable("LDH_DATA_DIR", Path.Combine(directoryName, "data"));
		if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("LDH_VIDEO_DIR")))
			Environment.SetEnvironmentVariable("LDH_VIDEO_DIR", Path.Combine(directoryName, "videos"));
		if(exit)return Processes.BaoSuKien(AppConstants.SK_THOAT) ? 0 : 2;
		bool createdNew;
		using Mutex mutex = new Mutex(initiallyOwned: true, AppConstants.MUTEX, out createdNew);
		if (!createdNew)
		{
			if (!flag && !Processes.BaoSuKien(AppConstants.SK_MO))
			{
				LauncherContext.MoTrinhDuyet(LauncherContext.DocCong(AppConstants.ThuMucDuLieu));
			}
			return 0;
		}
		try
		{
			Application.EnableVisualStyles();
			Application.SetCompatibleTextRenderingDefault(defaultValue: false);
			string text = Path.Combine(directoryName, "node", "node.exe");
			string text2 = Path.Combine(directoryName, "app");
			if (!File.Exists(text) || !File.Exists(Path.Combine(text2, "server.mjs")))
			{
				MessageBox.Show(AppLanguage.T("Thiếu file của phần mềm (node\\node.exe hoặc app\\server.mjs).\n\nHãy cài lại LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO."), "LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO", MessageBoxButtons.OK, MessageBoxIcon.Hand);
				return 1;
			}
			Application.Run(new LauncherContext(directoryName, text, text2, flag));
			return 0;
		}
		finally
		{
			try
			{
				mutex.ReleaseMutex();
			}
			catch
			{
			}
		}
	}
}
