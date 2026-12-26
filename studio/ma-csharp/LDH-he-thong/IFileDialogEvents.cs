using System;
using System.Runtime.InteropServices;

[ComImport]
[Guid("973510db-7d7f-452b-8975-74a85828d354")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IFileDialogEvents
{
	[PreserveSig]
	int OnFileOk(IntPtr pfd);

	[PreserveSig]
	int OnFolderChanging(IntPtr pfd, IntPtr psiFolder);

	[PreserveSig]
	int OnFolderChange(IntPtr pfd);

	[PreserveSig]
	int OnSelectionChange(IntPtr pfd);

	[PreserveSig]
	int OnShareViolation(IntPtr pfd, IntPtr psi, out int tl);

	[PreserveSig]
	int OnTypeChange(IntPtr pfd);

	[PreserveSig]
	int OnOverwrite(IntPtr pfd, IntPtr psi, out int tl);
}
