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

internal static class Program
{
	[STAThread]
	private static int Main(string[] args)
	{
		Application.EnableVisualStyles();
		Application.SetCompatibleTextRenderingDefault(defaultValue: false);
		bool flag = false;
		bool flag2 = false;
		foreach (string text in args)
		{
			string text2 = text.ToLowerInvariant();
			if (text2 == "/go" || text2 == "--go")
			{
				flag = true;
			}
			if (text2 == "/go-tam")
			{
				flag2 = true;
			}
		}
		bool flag3 = Assembly.GetExecutingAssembly().GetManifestResourceInfo("goi.zip") != null;
		try
		{
			if (flag2)
			{
				return Uninstaller.Chay();
			}
			if (flag || !flag3)
			{
				return Uninstaller.BatDau();
			}
			Application.Run(new InstallerWindow());
			return 0;
		}
		catch (Exception ex)
		{
			MessageBox.Show("Lỗi: " + ex.Message, "LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO", MessageBoxButtons.OK, MessageBoxIcon.Hand);
			return 1;
		}
	}
}
