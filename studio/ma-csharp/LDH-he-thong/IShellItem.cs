using System;
using System.Runtime.InteropServices;

[ComImport]
[Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IShellItem
{
	void BindToHandler(IntPtr pbc, [In] ref Guid bhid, [In] ref Guid riid, out IntPtr ppv);

	void GetParent(out IShellItem it);

	void GetDisplayName(uint sigdn, out IntPtr ten);

	void GetAttributes(uint mask, out uint attr);

	void Compare(IShellItem it, uint hint, out int thu);
}
