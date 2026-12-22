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

internal static class Processes
{
	private static readonly object khoaCtrlC = new object();

	public static int ChayAn(string file, string thamSo, int choMs, out string ra)
	{
		ra = "";
		try
		{
			ProcessStartInfo processStartInfo = new ProcessStartInfo(file, thamSo);
			processStartInfo.UseShellExecute = false;
			processStartInfo.CreateNoWindow = true;
			processStartInfo.RedirectStandardOutput = true;
			processStartInfo.RedirectStandardError = true;
			using Process process = Process.Start(processStartInfo);
			StringBuilder sb = new StringBuilder();
			process.OutputDataReceived += delegate(object s, DataReceivedEventArgs e)
			{
				if (e.Data != null)
				{
					lock (sb)
					{
						sb.AppendLine(e.Data);
					}
				}
			};
			process.ErrorDataReceived += delegate
			{
			};
			process.BeginOutputReadLine();
			process.BeginErrorReadLine();
			if (!process.WaitForExit(choMs))
			{
				try
				{
					process.Kill();
				}
				catch
				{
				}
				return -1;
			}
			process.WaitForExit();
			lock (sb)
			{
				ra = sb.ToString();
			}
			return process.ExitCode;
		}
		catch
		{
			return -1;
		}
	}

	public static IntPtr TaoNhom()
	{
		IntPtr intPtr = Win32.CreateJobObject(IntPtr.Zero, null);
		if (intPtr == IntPtr.Zero)
		{
			return IntPtr.Zero;
		}
		Win32.JOBOBJECT_EXTENDED_LIMIT_INFORMATION structure = default(Win32.JOBOBJECT_EXTENDED_LIMIT_INFORMATION);
		structure.BasicLimitInformation.LimitFlags = 12288u;
		int num = Marshal.SizeOf(typeof(Win32.JOBOBJECT_EXTENDED_LIMIT_INFORMATION));
		IntPtr intPtr2 = Marshal.AllocHGlobal(num);
		try
		{
			Marshal.StructureToPtr(structure, intPtr2, fDeleteOld: false);
			if (!Win32.SetInformationJobObject(intPtr, 9, intPtr2, (uint)num))
			{
				Win32.CloseHandle(intPtr);
				return IntPtr.Zero;
			}
			return intPtr;
		}
		finally
		{
			Marshal.FreeHGlobal(intPtr2);
		}
	}

	public static bool ChoVaoNhom(IntPtr nhom, Process p)
	{
		if (nhom == IntPtr.Zero)
		{
			return false;
		}
		try
		{
			return Win32.AssignProcessToJobObject(nhom, p.Handle);
		}
		catch
		{
			return false;
		}
	}

	public static bool GuiCtrlC(Process p, int choMs)
	{
		lock (khoaCtrlC)
		{
			int id;
			try
			{
				if (p.HasExited)
				{
					return true;
				}
				id = p.Id;
			}
			catch
			{
				return false;
			}
			if (!Win32.AttachConsole((uint)id))
			{
				return false;
			}
			Win32.SetConsoleCtrlHandler(IntPtr.Zero, add: true);
			try
			{
				if (!Win32.GenerateConsoleCtrlEvent(0u, 0u))
				{
					return false;
				}
				return p.WaitForExit(choMs);
			}
			finally
			{
				Win32.FreeConsole();
				Win32.SetConsoleCtrlHandler(IntPtr.Zero, add: false);
			}
		}
	}

	public static List<Process> ChayTuThuMuc(string thuMuc)
	{
		List<Process> list = new List<Process>();
		string value = thuMuc.TrimEnd('\\') + "\\";
		int id = Process.GetCurrentProcess().Id;
		Process[] processes = Process.GetProcesses();
		foreach (Process process in processes)
		{
			bool flag = false;
			try
			{
				if (process.Id != id && process.Id > 4)
				{
					string fileName = process.MainModule.FileName;
					flag = fileName.StartsWith(value, StringComparison.OrdinalIgnoreCase);
				}
			}
			catch
			{
			}
			if (flag)
			{
				list.Add(process);
			}
			else
			{
				process.Dispose();
			}
		}
		return list;
	}

	public static bool TonTaiMutex(string ten)
	{
		try
		{
			using (Mutex.OpenExisting(ten))
			{
			}
			return true;
		}
		catch (WaitHandleCannotBeOpenedException)
		{
			return false;
		}
		catch
		{
			return true;
		}
	}

	public static bool BaoSuKien(string ten)
	{
		try
		{
			using (EventWaitHandle eventWaitHandle = EventWaitHandle.OpenExisting(ten))
			{
				eventWaitHandle.Set();
			}
			return true;
		}
		catch
		{
			return false;
		}
	}
}
