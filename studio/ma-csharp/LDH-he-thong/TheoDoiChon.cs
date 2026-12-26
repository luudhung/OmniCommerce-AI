using System;
using System.Collections.Generic;
using System.Linq;

internal sealed class TheoDoiChon : IFileDialogEvents
{
	public IFileOpenDialog Hop;

	public readonly List<string> ThuTu = new List<string>();

	public bool LanLuot = true;

	public int OnSelectionChange(IntPtr pfd)
	{
		try
		{
			IShellItemArray mang = null;
			try
			{
				Hop.GetSelectedItems(out mang);
			}
			catch
			{
			}
			List<string> dang = HeThong.DuongDan(mang);
			ThuTu.RemoveAll((string x) => !dang.Contains(x, StringComparer.OrdinalIgnoreCase));
			List<string> list = dang.Where((string x) => !ThuTu.Contains(x, StringComparer.OrdinalIgnoreCase)).ToList();
			if (list.Count > 1)
			{
				LanLuot = false;
			}
			ThuTu.AddRange(list);
		}
		catch
		{
		}
		return 0;
	}

	public int OnFileOk(IntPtr pfd)
	{
		return 0;
	}

	public int OnFolderChanging(IntPtr pfd, IntPtr psiFolder)
	{
		return 0;
	}

	public int OnFolderChange(IntPtr pfd)
	{
		return 0;
	}

	public int OnShareViolation(IntPtr pfd, IntPtr psi, out int tl)
	{
		tl = 0;
		return 0;
	}

	public int OnTypeChange(IntPtr pfd)
	{
		return 0;
	}

	public int OnOverwrite(IntPtr pfd, IntPtr psi, out int tl)
	{
		tl = 0;
		return 0;
	}
}
