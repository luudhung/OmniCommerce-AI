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

internal static class Shortcuts
{
	public static void Tao(string fileLnk, string dich, string thamSo, string thuMucLam, string moTa)
	{
		if (Thread.CurrentThread.GetApartmentState() == ApartmentState.STA)
		{
			TaoNgay(fileLnk, dich, thamSo, thuMucLam, moTa);
			return;
		}
		Exception loi = null;
		Thread thread = new Thread((ThreadStart)delegate
		{
			try
			{
				TaoNgay(fileLnk, dich, thamSo, thuMucLam, moTa);
			}
			catch (Exception ex)
			{
				loi = ex;
			}
		});
		thread.SetApartmentState(ApartmentState.STA);
		thread.Start();
		thread.Join();
		if (loi == null)
		{
			return;
		}
		throw new InvalidOperationException(loi.Message, loi);
	}

	private static void TaoNgay(string fileLnk, string dich, string thamSo, string thuMucLam, string moTa)
	{
		IShellLinkW shellLinkW = (IShellLinkW)new ShortcutProperties();
		try
		{
			shellLinkW.SetPath(dich);
			shellLinkW.SetArguments(thamSo ?? "");
			shellLinkW.SetWorkingDirectory(thuMucLam);
			shellLinkW.SetIconLocation(dich, 0);
			shellLinkW.SetDescription(moTa ?? "");
			Directory.CreateDirectory(Path.GetDirectoryName(fileLnk));
			((IPersistFile)shellLinkW).Save(fileLnk, fRemember: true);
		}
		finally
		{
			Marshal.FinalReleaseComObject(shellLinkW);
		}
	}

	public static void Xoa(string fileLnk)
	{
		try
		{
			if (File.Exists(fileLnk))
			{
				File.Delete(fileLnk);
			}
		}
		catch
		{
		}
	}
}
