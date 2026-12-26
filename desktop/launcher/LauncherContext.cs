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

internal class LauncherContext : ApplicationContext
{
	private readonly string goc;

	private readonly string nodeExe;

	private readonly string thuMucApp;

	private readonly string duLieu;

	private readonly string fileNhatKy;

	private readonly bool khongMo;

	private readonly NotifyIcon khay = new NotifyIcon();

	private readonly Control dieuPhoi = new Control();

	private readonly ToolStripMenuItem mucTrangThai = new ToolStripMenuItem();

	private readonly ToolStripMenuItem mucKhoiDong = new ToolStripMenuItem(AppLanguage.T("Chạy cùng Windows"));

	private readonly System.Windows.Forms.Timer henChay = new System.Windows.Forms.Timer();

	private readonly System.Windows.Forms.Timer henCanh = new System.Windows.Forms.Timer();

	private readonly object khoaNhatKy = new object();

	private readonly EventWaitHandle skMo;

	private readonly EventWaitHandle skThoat;

	private IntPtr nhom;

	private Process mayChu;

	private volatile int cong;

	private volatile bool dangThoat;

	private bool daDon;

	private bool daMoLanDau;

	private bool banKhacDangChay;

	private int lanHong;

	private DateTime lucChay = DateTime.Now;

	private DateTime lucMoCuoi = DateTime.MinValue;

	public LauncherContext(string goc, string nodeExe, string thuMucApp, bool khongMo)
	{
		this.goc = goc;
		this.nodeExe = nodeExe;
		this.thuMucApp = thuMucApp;
		this.khongMo = khongMo;
		MainWindow.ExitRequested = ThoatHan;
		duLieu = AppConstants.ThuMucDuLieu;
		try
		{
			Directory.CreateDirectory(duLieu);
		}
		catch
		{
		}
		fileNhatKy = Path.Combine(duLieu, "nhat-ky.txt");
		XoayNhatKy();
		cong = DocCong(duLieu);
		_ = dieuPhoi.Handle;
		ContextMenuStrip contextMenuStrip = new ContextMenuStrip();
		ToolStripMenuItem toolStripMenuItem = new ToolStripMenuItem(AppLanguage.T("Mở LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO"));
		toolStripMenuItem.Font = new Font(toolStripMenuItem.Font, FontStyle.Bold);
		toolStripMenuItem.Click += delegate
		{
			MoGiaoDien();
		};
		mucTrangThai.Enabled = false;
		mucKhoiDong.Click += delegate
		{
			DoiChayCungWindows();
		};
		ToolStripMenuItem toolStripMenuItem2 = new ToolStripMenuItem(AppLanguage.T("Cho phép điện thoại kết nối (tường lửa)"));
		toolStripMenuItem2.Click += delegate
		{
			ChoPhepTuongLua();
		};
		ToolStripMenuItem toolStripMenuItem3 = new ToolStripMenuItem(AppLanguage.T("Mở thư mục dữ liệu"));
		toolStripMenuItem3.Click += delegate
		{
			MoThuMuc(duLieu);
		};
		ToolStripMenuItem toolStripMenuItem4 = new ToolStripMenuItem(AppLanguage.T("Thoát"));
		toolStripMenuItem4.Click += delegate
		{
			HoiThoat();
		};
		contextMenuStrip.Items.Add(toolStripMenuItem);
		contextMenuStrip.Items.Add(mucTrangThai);
		contextMenuStrip.Items.Add(new ToolStripSeparator());
		contextMenuStrip.Items.Add(mucKhoiDong);
		contextMenuStrip.Items.Add(toolStripMenuItem2);
		contextMenuStrip.Items.Add(toolStripMenuItem3);
		contextMenuStrip.Items.Add(new ToolStripSeparator());
		contextMenuStrip.Items.Add(toolStripMenuItem4);
		contextMenuStrip.Opening += delegate
		{
			toolStripMenuItem.Text = AppLanguage.T("Mở LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO");
			toolStripMenuItem2.Text = AppLanguage.T("Cho phép điện thoại kết nối (tường lửa)");
			toolStripMenuItem3.Text = AppLanguage.T("Mở thư mục dữ liệu");
			toolStripMenuItem4.Text = AppLanguage.T("Thoát");
			mucKhoiDong.Text = AppLanguage.T("Chạy cùng Windows");
			CapNhatMenu();
		};
		CapNhatMenu();
		khay.Icon = LayBieuTuong();
		khay.Text = "LUU DINH HUNG";
		khay.ContextMenuStrip = contextMenuStrip;
		khay.MouseClick += delegate(object s, MouseEventArgs e)
		{
			if (e.Button == MouseButtons.Left)
			{
				MoGiaoDien();
			}
		};
		khay.Visible = true;
		henChay.Tick += delegate
		{
			henChay.Stop();
			KhoiDongMayChu();
		};
		henCanh.Interval = 10000;
		henCanh.Tick += delegate
		{
			CanhBanKhac();
		};
		skMo = new EventWaitHandle(initialState: false, EventResetMode.AutoReset, AppConstants.SK_MO);
		skThoat = new EventWaitHandle(initialState: false, EventResetMode.AutoReset, AppConstants.SK_THOAT);
		Thread thread = new Thread(NgheSuKien);
		thread.IsBackground = true;
		thread.Start();
		nhom = Processes.TaoNhom();
		SystemEvents.SessionEnding += delegate
		{
			DonDep();
		};
		Application.ApplicationExit += delegate
		{
			DonDep();
		};
		GhiNhatKy("[bo chay] LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO , du lieu: " + duLieu + (khongMo ? ", chay ngam" : ""));
		KhoiDongMayChu();
	}

	private void KhoiDongMayChu()
	{
		if (dangThoat || mayChu != null)
		{
			return;
		}
		banKhacDangChay = false;
		henCanh.Stop();
		cong = DocCong(duLieu);
		try
		{
			ProcessStartInfo processStartInfo = new ProcessStartInfo(nodeExe, "server.mjs --no-open");
			processStartInfo.WorkingDirectory = thuMucApp;
			processStartInfo.UseShellExecute = false;
			processStartInfo.CreateNoWindow = true;
			processStartInfo.RedirectStandardOutput = true;
			processStartInfo.RedirectStandardError = true;
			processStartInfo.StandardOutputEncoding = Encoding.UTF8;
			processStartInfo.StandardErrorEncoding = Encoding.UTF8;
			processStartInfo.EnvironmentVariables["LDH_DATA_DIR"] = duLieu;
			processStartInfo.EnvironmentVariables["LDH_DESKTOP_TOKEN"] = DesktopSession.Token;
			processStartInfo.EnvironmentVariables["LDH_VIDEO_DIR"] = Environment.GetEnvironmentVariable("LDH_VIDEO_DIR") ?? Path.Combine(goc, "videos");
			processStartInfo.EnvironmentVariables.Remove("NODE_OPTIONS");
			Process p = new Process();
			p.StartInfo = processStartInfo;
			p.EnableRaisingEvents = true;
			p.OutputDataReceived += delegate(object s, DataReceivedEventArgs e)
			{
				NhanDong(e.Data, laLoi: false);
			};
			p.ErrorDataReceived += delegate(object s, DataReceivedEventArgs e)
			{
				NhanDong(e.Data, laLoi: true);
			};
			p.Exited += delegate
			{
				try
				{
					dieuPhoi.BeginInvoke((MethodInvoker)delegate
					{
						MayChuDaTat(p);
					});
				}
				catch
				{
				}
			};
			p.Start();
			mayChu = p;
			lucChay = DateTime.Now;
			bool flag = Processes.ChoVaoNhom(nhom, p);
			p.BeginOutputReadLine();
			p.BeginErrorReadLine();
			GhiNhatKy("[bo chay] Chay may chu, ma tien trinh " + p.Id + ", cong " + cong + (flag ? "" : " (khong cho duoc vao nhom viec)"));
			if (!daMoLanDau)
			{
				daMoLanDau = true;
				ThreadPool.QueueUserWorkItem(delegate
				{
					ChoRoiMo();
				});
			}
		}
		catch (Exception ex)
		{
			GhiNhatKy("[bo chay] Khong chay duoc may chu: " + ex.Message);
			mayChu = null;
			lanHong++;
			if (lanHong == 3)
			{
				Bao(AppLanguage.T("Không chạy được máy chủ: ") + ex.Message, ToolTipIcon.Error);
			}
			HenChayLai();
		}
	}

	private void NhanDong(string dong, bool laLoi)
	{
		if (dong == null)
		{
			return;
		}
		if (!laLoi)
		{
			Match match = Regex.Match(dong, "http://localhost:(\\d{2,5})/");
			if (match.Success && int.TryParse(match.Groups[1].Value, out var result) && result > 0 && result < 65536)
			{
				cong = result;
			}
		}
		GhiNhatKy(dong);
	}

	private void MayChuDaTat(Process p)
	{
		if (p != mayChu)
		{
			return;
		}
		int num = -1;
		try
		{
			num = p.ExitCode;
		}
		catch
		{
		}
		double totalSeconds = (DateTime.Now - lucChay).TotalSeconds;
		mayChu = null;
		try
		{
			p.Dispose();
		}
		catch
		{
		}
		if (dangThoat)
		{
			return;
		}
		GhiNhatKy("[bo chay] May chu dung, ma thoat " + num + ", chay duoc " + (int)totalSeconds + " giay");
		if (num == 0 && Ping(cong))
		{
			banKhacDangChay = true;
			GhiNhatKy("[bo chay] Da co ban khac dang chay o cong " + cong + ": chi canh, ban do tat thi tu chay");
			henCanh.Start();
			return;
		}
		if (totalSeconds >= 60.0)
		{
			lanHong = 0;
		}
		else
		{
			lanHong++;
		}
		if (lanHong == 3)
		{
			Bao(AppLanguage.T("Máy chủ gặp lỗi và đang tự chạy lại.\nNếu vẫn không dùng được: bấm chuột phải vào biểu tượng này > Mở thư mục dữ liệu, gửi file nhat-ky.txt cho người bán."), ToolTipIcon.Warning);
		}
		HenChayLai();
	}

	private void HenChayLai()
	{
		if (!dangThoat)
		{
			henChay.Interval = ((lanHong <= 0) ? 1000 : Math.Min(60000, 1000 << Math.Min(lanHong, 6)));
			henChay.Start();
		}
	}

	private void CanhBanKhac()
	{
		if (dangThoat || mayChu != null)
		{
			henCanh.Stop();
		}
		else if (!Ping(cong))
		{
			henCanh.Stop();
			banKhacDangChay = false;
			GhiNhatKy("[bo chay] Ban khac da tat, tu chay may chu");
			KhoiDongMayChu();
		}
	}

	private void ChoRoiMo()
	{
		bool flag = false;
		for (int i = 0; i < 100; i++)
		{
			if (dangThoat)
			{
				break;
			}
			if (flag)
			{
				break;
			}
			flag = Ping(cong);
			if (!flag)
			{
				Thread.Sleep(250);
			}
		}
		if (dangThoat)
		{
			return;
		}
		try
		{
			if (flag)
			{
				dieuPhoi.BeginInvoke((MethodInvoker)delegate {
					MainWindow.Prepare("http://localhost:" + cong + "/");
					if (!khongMo) MoGiaoDien();
				});
				return;
			}
			dieuPhoi.BeginInvoke((MethodInvoker)delegate
			{
				Bao(AppLanguage.T("Máy chủ chưa chạy được.\nBấm chuột phải vào biểu tượng này > Mở thư mục dữ liệu, gửi file nhat-ky.txt cho người bán."), ToolTipIcon.Error);
			});
		}
		catch
		{
		}
	}

	private static bool Ping(int cong)
	{
		try
		{
			HttpWebRequest httpWebRequest = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + cong + "/api/ping");
			httpWebRequest.Proxy = null;
			httpWebRequest.Timeout = 1500;
			httpWebRequest.ReadWriteTimeout = 1500;
			httpWebRequest.KeepAlive = false;
			using HttpWebResponse httpWebResponse = (HttpWebResponse)httpWebRequest.GetResponse();
			using StreamReader streamReader = new StreamReader(httpWebResponse.GetResponseStream(), Encoding.UTF8);
			string response = streamReader.ReadToEnd();
			return response.Contains("luu-dinh-hung-video") && response.Contains("\"tich_hop\":true");
		}
		catch
		{
			return false;
		}
	}

	public static int DocCong(string duLieu)
	{
		string environmentVariable = Environment.GetEnvironmentVariable("LDH_PORT");
		if (!string.IsNullOrEmpty(environmentVariable) && int.TryParse(environmentVariable, out var result) && result > 0 && result < 65536)
		{
			return result;
		}
		try
		{
			string input = File.ReadAllText(Path.Combine(duLieu, "cai-dat.json"), Encoding.UTF8);
			Match match = Regex.Match(input, "\"cong\"\\s*:\\s*(\\d{1,5})");
			if (match.Success && int.TryParse(match.Groups[1].Value, out result) && result > 0 && result < 65536)
			{
				return result;
			}
		}
		catch
		{
		}
		return AppConstants.CONG_MAC_DINH;
	}

	private void MoGiaoDien()
	{
		if (!((DateTime.Now - lucMoCuoi).TotalMilliseconds < 1500.0))
		{
			lucMoCuoi = DateTime.Now;
			MoTrinhDuyet(cong);
		}
	}

	private static string TimTrinhDuyetApp()
	{
		string[] array = new string[2] { "msedge.exe", "chrome.exe" };
		string[] array2 = array;
		foreach (string text in array2)
		{
			RegistryKey[] array3 = new RegistryKey[2]
			{
				Registry.CurrentUser,
				Registry.LocalMachine
			};
			foreach (RegistryKey registryKey in array3)
			{
				try
				{
					using RegistryKey registryKey2 = registryKey.OpenSubKey("SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\" + text);
					string text2 = ((registryKey2 == null) ? null : (registryKey2.GetValue("") as string));
					if (!string.IsNullOrEmpty(text2))
					{
						text2 = text2.Trim('"');
						if (File.Exists(text2))
						{
							return text2;
						}
					}
				}
				catch
				{
				}
			}
		}
		string[] array4 = new string[5]
		{
			Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft\\Edge\\Application\\msedge.exe"),
			Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Microsoft\\Edge\\Application\\msedge.exe"),
			Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Google\\Chrome\\Application\\chrome.exe"),
			Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Google\\Chrome\\Application\\chrome.exe"),
			Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Google\\Chrome\\Application\\chrome.exe")
		};
		string[] array5 = array4;
		foreach (string text3 in array5)
		{
			if (File.Exists(text3))
			{
				return text3;
			}
		}
		return null;
	}

	public static void MoTrinhDuyet(int cong)
	{
		string dc = "http://localhost:" + cong + "/";
		if (Application.MessageLoop && Environment.GetEnvironmentVariable("LDH_KHONG_WEBVIEW2") != "1")
		{
			try
			{
				if (MoBangWebView2(dc))
				{
					return;
				}
			}
			catch (Exception ex)
			{
				try
				{
					File.AppendAllText(Path.Combine(AppConstants.ThuMucDuLieu, "nhat-ky.txt"), DateTime.Now.ToString("s") + " Khong mo duoc WebView2: " + ex.Message + "\r\n");
				}
				catch
				{
				}
			}
		}
		MessageBox.Show("Không mở được giao diện tích hợp. Cần Microsoft Edge WebView2 Runtime để xem và trả lời chat trong ứng dụng.", AppConstants.TEN);
	}

	[MethodImpl(MethodImplOptions.NoInlining)]
	private static bool MoBangWebView2(string dc)
	{
		if (!MainWindow.CoWebView2())
		{
			return false;
		}
		MainWindow.Mo(dc);
		return true;
	}

	public static void MoBangEdge(string dc)
	{
		try
		{
			string text = TimTrinhDuyetApp();
			if (text != null)
			{
				string text2 = Path.Combine(AppConstants.ThuMucDuLieu, "cua-so");
				Directory.CreateDirectory(text2);
				ProcessStartInfo processStartInfo = new ProcessStartInfo(text, "--app=\"" + dc + "\" --user-data-dir=\"" + text2 + "\" --no-first-run --no-default-browser-check --disable-features=msEdgeSidebarV2,msHubApps,Translate,msEdgeTranslate --disable-translate --window-size=1280,860");
				processStartInfo.UseShellExecute = false;
				Process.Start(processStartInfo);
				return;
			}
		}
		catch
		{
		}
		try
		{
			Process.Start(dc);
		}
		catch (Exception ex)
		{
			MessageBox.Show(AppLanguage.T("Không mở được trình duyệt: ") + ex.Message + AppLanguage.T("\n\nHãy tự mở trình duyệt và vào địa chỉ:\n") + dc, "LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO", MessageBoxButtons.OK, MessageBoxIcon.Exclamation);
		}
	}

	private void CapNhatMenu()
	{
		try
		{
			mucKhoiDong.Checked = File.Exists(AppConstants.LoiTatKhoiDong);
		}
		catch
		{
		}
		bool flag = false;
		try
		{
			flag = mayChu != null && !mayChu.HasExited;
		}
		catch
		{
		}
		mucTrangThai.Text = (flag ? (AppLanguage.T("đang chạy ở cổng ") + cong) : (banKhacDangChay ? (AppLanguage.T("bản khác đang chạy ở cổng ") + cong) : AppLanguage.T("máy chủ đang dừng, sẽ tự chạy lại")));
	}

	private void DoiChayCungWindows()
	{
		try
		{
			if (File.Exists(AppConstants.LoiTatKhoiDong))
			{
				Shortcuts.Xoa(AppConstants.LoiTatKhoiDong);
			}
			else
			{
				Shortcuts.Tao(AppConstants.LoiTatKhoiDong, Application.ExecutablePath, "--no-open", goc, AppLanguage.T("LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO (chạy ngầm khi mở máy)"));
			}
		}
		catch (Exception ex)
		{
			MessageBox.Show(AppLanguage.T("Không đổi được: ") + ex.Message, "LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO", MessageBoxButtons.OK, MessageBoxIcon.Exclamation);
		}
	}

	private void ChoPhepTuongLua()
	{
		bool flag = Firewall.DaCoLuat(nodeExe);
		string text = (flag ? AppLanguage.T("Máy này đã có luật tường lửa cho phép điện thoại kết nối.\n\nNếu điện thoại vẫn không vào được: bấm Yes (Có) để đặt lại luật. Windows sẽ hỏi quyền quản trị.") : AppLanguage.T("Thêm luật tường lửa của Windows để điện thoại cùng Wi-Fi gửi được video vào máy tính này?\n\nWindows sẽ hỏi quyền quản trị, bấm Yes (Có) ở hộp đó."));
		DialogResult dialogResult = MessageBox.Show(text, "LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO", MessageBoxButtons.YesNo, flag ? MessageBoxIcon.Asterisk : MessageBoxIcon.Question, flag ? MessageBoxDefaultButton.Button2 : MessageBoxDefaultButton.Button1);
		if (dialogResult == DialogResult.Yes)
		{
			if (Firewall.ThemLuat(nodeExe, out var loi))
			{
				MessageBox.Show(AppLanguage.T("Đã cho phép.\n\nĐiện thoại bắt cùng Wi-Fi với máy tính, quét mã QR là kết nối được."), "LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO", MessageBoxButtons.OK, MessageBoxIcon.Asterisk);
			}
			else
			{
				MessageBox.Show(AppLanguage.T("Chưa thêm được luật tường lửa: ") + loi + AppLanguage.T("\n\nCách làm tay: mở Windows Security > Firewall & network protection > Allow an app through firewall > Allow another app, chọn file:\n") + nodeExe, "LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO", MessageBoxButtons.OK, MessageBoxIcon.Exclamation);
			}
		}
	}

	private static void MoThuMuc(string thuMuc)
	{
		try
		{
			Process.Start("explorer.exe", "\"" + thuMuc + "\"");
		}
		catch
		{
		}
	}

	private void Bao(string noiDung, ToolTipIcon loai)
	{
		try
		{
			khay.ShowBalloonTip(10000, "LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO", noiDung, loai);
		}
		catch
		{
		}
	}

	private static Icon LayBieuTuong()
	{
		try
		{
			using Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.ico");
			if (stream != null)
			{
				return new Icon(stream, SystemInformation.SmallIconSize);
			}
		}
		catch
		{
		}
		try
		{
			return Icon.ExtractAssociatedIcon(Application.ExecutablePath);
		}
		catch
		{
		}
		return SystemIcons.Application;
	}

	private void XoayNhatKy()
	{
		try
		{
			FileInfo fileInfo = new FileInfo(fileNhatKy);
			if (fileInfo.Exists && fileInfo.Length > 1048576)
			{
				string text = Path.Combine(duLieu, "nhat-ky.cu.txt");
				if (File.Exists(text))
				{
					File.Delete(text);
				}
				File.Move(fileNhatKy, text);
			}
		}
		catch
		{
		}
	}

	private void GhiNhatKy(string dong)
	{
		try
		{
			lock (khoaNhatKy)
			{
				File.AppendAllText(fileNhatKy, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "  " + dong + "\r\n", Encoding.UTF8);
			}
		}
		catch
		{
		}
	}

	private void NgheSuKien()
	{
		WaitHandle[] waitHandles = new WaitHandle[2] { skMo, skThoat };
		while (!dangThoat)
		{
			int num;
			try
			{
				num = WaitHandle.WaitAny(waitHandles);
			}
			catch
			{
				break;
			}
			if (dangThoat)
			{
				break;
			}
			try
			{
				if (num == 0)
				{
					dieuPhoi.BeginInvoke(new MethodInvoker(MoGiaoDien));
					continue;
				}
				dieuPhoi.BeginInvoke(new MethodInvoker(ThoatHan));
				break;
			}
			catch
			{
				break;
			}
		}
	}

	private void HoiThoat()
	{
		DialogResult dialogResult = MessageBox.Show(AppLanguage.T("Thoát LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO?\n\nKhi thoát, điện thoại không gửi được video vào máy tính và bài đang đăng dở sẽ dừng lại."), "LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO", MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2);
		if (dialogResult == DialogResult.Yes)
		{
			ThoatHan();
		}
	}

	private void ThoatHan()
	{
		if(dangThoat)return;
		// A stuck renderer or child process must not leave the tray app alive.
		var watchdog=new Thread(()=>{Thread.Sleep(12000);try{Process.GetCurrentProcess().Kill();}catch{}}){IsBackground=true};
		watchdog.Start();
		DonDep();
		ExitThread();
	}
	private bool YeuCauMayChuThoat()
	{
		try {
			var request=(HttpWebRequest)WebRequest.Create("http://127.0.0.1:"+cong+"/api/desktop/shutdown");
			request.Proxy=null;request.Timeout=1500;request.Method="POST";request.ContentLength=0;
			request.Headers["X-LDH-Desktop"]=DesktopSession.Token;
			using(var response=(HttpWebResponse)request.GetResponse())return response.StatusCode==HttpStatusCode.OK;
		}catch{return false;}
	}

	private void DonDep()
	{
		if (daDon)
		{
			return;
		}
		daDon = true;
		dangThoat = true;
		try{MainWindow.CloseForExit();}catch{}
		try
		{
			henChay.Stop();
			henCanh.Stop();
		}
		catch
		{
		}
		try
		{
			khay.Visible = false;
		}
		catch
		{
		}
		Process process = mayChu;
		mayChu = null;
		if (process != null)
		{
			try
			{
				if (!process.HasExited)
				{
					bool flag = YeuCauMayChuThoat() && process.WaitForExit(2500);
					if(!flag)flag=Processes.GuiCtrlC(process,1000);
					if (!flag)
					{
						try
						{
							process.Kill();
						}
						catch
						{
						}
					process.WaitForExit(1500);
					}
					GhiNhatKy("[bo chay] Dung may chu: " + (flag ? "may chu tu luu roi thoat" : "phai tat ngang"));
				}
			}
			catch
			{
			}
			try
			{
				process.Dispose();
			}
			catch
			{
			}
		}
		if (nhom != IntPtr.Zero)
		{
			Win32.CloseHandle(nhom);
			nhom = IntPtr.Zero;
		}
		GhiNhatKy("[bo chay] Thoat");
		try
		{
			khay.Dispose();
			MainWindow.ExitRequested=null;
		}
		catch
		{
		}
	}

	protected override void Dispose(bool disposing)
	{
		if (disposing)
		{
			DonDep();
		}
		base.Dispose(disposing);
	}
}
