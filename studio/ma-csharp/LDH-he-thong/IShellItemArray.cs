using System;
using System.Runtime.InteropServices;

[ComImport]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
[Guid("b63ea76d-1f85-456f-a19c-48159efa858b")]
internal interface IShellItemArray
{
	void BindToHandler(IntPtr pbc, [In] ref Guid bhid, [In] ref Guid riid, out IntPtr ppv);

	void GetPropertyStore(int flags, [In] ref Guid riid, out IntPtr ppv);

	void GetPropertyDescriptionList(IntPtr keyType, [In] ref Guid riid, out IntPtr ppv);

	void GetAttributes(int flags, uint mask, out uint attr);

	void GetCount(out uint so);

	void GetItemAt(uint i, out IShellItem it);

	void EnumItems(out IntPtr ppenum);
}
