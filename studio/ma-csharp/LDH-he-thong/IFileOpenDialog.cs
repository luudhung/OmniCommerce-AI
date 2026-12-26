using System;
using System.Runtime.InteropServices;

[ComImport]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
[Guid("d57c7288-d4ad-4768-be02-9d969532d960")]
internal interface IFileOpenDialog
{
	[PreserveSig]
	int Show(IntPtr chu);

	void SetFileTypes(uint so, [MarshalAs(UnmanagedType.LPArray)] LocFile[] loc);

	void SetFileTypeIndex(uint i);

	void GetFileTypeIndex(out uint i);

	void Advise(IFileDialogEvents ev, out uint moc);

	void Unadvise(uint moc);

	void SetOptions(uint fos);

	void GetOptions(out uint fos);

	void SetDefaultFolder(IShellItem it);

	void SetFolder(IShellItem it);

	void GetFolder(out IShellItem it);

	void GetCurrentSelection(out IShellItem it);

	void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string ten);

	void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string ten);

	void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string ten);

	void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string ten);

	void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string ten);

	void GetResult(out IShellItem it);

	void AddPlace(IShellItem it, int cho);

	void SetDefaultExtension([MarshalAs(UnmanagedType.LPWStr)] string duoi);

	void Close(int hr);

	void SetClientGuid([In] ref Guid ma);

	void ClearClientData();

	void SetFilter(IntPtr loc);

	void GetResults(out IShellItemArray mang);

	void GetSelectedItems(out IShellItemArray mang);
}
