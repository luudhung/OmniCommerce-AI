using System.Runtime.InteropServices;

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
internal struct LocFile
{
	[MarshalAs(UnmanagedType.LPWStr)]
	public string Ten;

	[MarshalAs(UnmanagedType.LPWStr)]
	public string Duoi;
}
