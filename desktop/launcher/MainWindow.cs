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

internal class MainWindow : Form
{
	private static MainWindow dangMo;

	private static readonly Color NEN = Color.FromArgb(246, 246, 242);

	private readonly WebView2 web;

	private readonly string goc;

	private readonly string fileViTri;

	private readonly Panel manKhoi;

	private readonly System.Windows.Forms.Timer quay;

	private Bitmap logo;

	private int goc0;
	private bool initialized;
	private DesktopBrowserHost browserHost;
	private bool exitRequested, exitFinished, allowClose;
	internal static Action ExitRequested;
	internal static void CloseForExit()
	{
		var window=dangMo;
		if(window==null || window.IsDisposed)return;
		window.allowClose=true;
		window.quay.Stop();
		window.browserHost?.Dispose();window.browserHost=null;
		window.Close();window.Dispose();
	}
	private async Task RequestExit()
	{
		if(exitRequested)return;exitRequested=true;
		try {
			if(web.CoreWebView2!=null){
				var start=web.CoreWebView2.ExecuteScriptAsync("window.ldhRequestExit ? (window.ldhRequestExit(), true) : false");
				if(await Task.WhenAny(start,Task.Delay(1000))==start && await start=="false"){FinishExit();return;}
				await Task.Delay(3500);
			}
		}catch(Exception){}
		FinishExit();
	}
	private void FinishExit()
	{
		if(exitFinished)return;exitFinished=true;
		if(ExitRequested!=null)ExitRequested();else Application.Exit();
	}

	private static readonly HashSet<string> GIU = new HashSet<string> { "cut", "copy", "paste", "pasteAndMatchStyle", "selectAll", "undo", "redo", "emoji" };

	[DllImport("dwmapi.dll")]
	private static extern int DwmSetWindowAttribute(IntPtr h, int attr, ref int val, int size);

	public static bool CoWebView2()
	{
		try
		{
			return !string.IsNullOrEmpty(CoreWebView2Environment.GetAvailableBrowserVersionString());
		}
		catch
		{
			return false;
		}
	}

	public static void Mo(string dc)
	{
		Prepare(dc);
		dangMo.DuaLen();
	}
	internal static void Prepare(string dc)
	{
		if (dangMo == null || dangMo.IsDisposed) dangMo = new MainWindow(dc);
		_ = dangMo.Handle;
		_ = dangMo.BatDau(dc);
	}

	private MainWindow(string dc)
	{
		MainWindow cuaSoApp = this;
		goc = dc.TrimEnd('/');
		Text = "LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO";
		BackColor = NEN;
		base.StartPosition = FormStartPosition.CenterScreen;
		base.AutoScaleMode = AutoScaleMode.Dpi;
		try
		{
			base.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
		}
		catch
		{
		}
		MinimumSize = new Size(Px(340), Px(480));
		base.Size = new Size(Px(1320), Px(860));
		fileViTri = Path.Combine(AppConstants.ThuMucDuLieu, "cua-so-vi-tri.txt");
		NapViTri();
		web = new WebView2
		{
			Dock = DockStyle.Fill,
			DefaultBackgroundColor = NEN
		};
		base.Controls.Add(web);
		try
		{
			using Stream stream = typeof(MainWindow).Assembly.GetManifestResourceStream("app.ico");
			if (stream != null)
			{
				using Icon icon = new Icon(stream, 128, 128);
				logo = icon.ToBitmap();
			}
		}
		catch
		{
		}
		manKhoi = new Panel
		{
			Dock = DockStyle.Fill,
			BackColor = NEN
		};
		typeof(Panel).GetProperty("DoubleBuffered", BindingFlags.Instance | BindingFlags.NonPublic).SetValue(manKhoi, true, null);
		manKhoi.Paint += VeManKhoi;
		base.Controls.Add(manKhoi);
		manKhoi.BringToFront();
		quay = new System.Windows.Forms.Timer
		{
			Interval = 30
		};
		quay.Tick += delegate
		{
			goc0 = (goc0 + 9) % 360;
			manKhoi.Invalidate();
		};
		quay.Start();
		base.HandleCreated += delegate
		{
			TieuDeToi();
		};
		base.Shown += delegate
		{
			if (base.WindowState == FormWindowState.Minimized)
			{
				base.WindowState = FormWindowState.Normal;
			}
			Activate();
		};
		base.FormClosing += delegate
		{
			LuuViTri();
		};
		base.FormClosing += (s,e) => {
			if (!allowClose && e.CloseReason == CloseReason.UserClosing) { e.Cancel = true; _ = RequestExit(); }
		};
		base.FormClosed += delegate
		{
			browserHost?.Dispose();
			if (dangMo == this)
			{
				dangMo = null;
			}
		};
		base.Load += async delegate
		{
			await cuaSoApp.BatDau(dc);
		};
	}

	private void VeManKhoi(object s, PaintEventArgs e)
	{
		Graphics graphics = e.Graphics;
		graphics.SmoothingMode = SmoothingMode.AntiAlias;
		graphics.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
		int num = manKhoi.Width / 2;
		int num2 = manKhoi.Height / 2 - Px(30);
		int num3 = Px(64);
		int num4 = Px(84);
		if (logo != null)
		{
			graphics.DrawImage(logo, num - num4 / 2, num2 - num4 / 2, num4, num4);
		}
		using (Pen pen = new Pen(Color.FromArgb(40, 255, 255, 255), Px(4)))
		{
			graphics.DrawEllipse(pen, num - num3, num2 - num3, num3 * 2, num3 * 2);
		}
		Pen pen2 = new Pen(Color.FromArgb(72, 96, 59), Px(4));
		pen2.StartCap = LineCap.Round;
		pen2.EndCap = LineCap.Round;
		using (Pen pen3 = pen2)
		{
			graphics.DrawArc(pen3, num - num3, num2 - num3, num3 * 2, num3 * 2, goc0, 90);
		}
		using Font font = new Font("Segoe UI", 15f, FontStyle.Bold);
		using Font font2 = new Font("Segoe UI", 10f);
		using SolidBrush brush = new SolidBrush(Color.FromArgb(34, 40, 32));
		using SolidBrush brush2 = new SolidBrush(Color.FromArgb(126, 142, 111));
		StringFormat stringFormat = new StringFormat();
		stringFormat.Alignment = StringAlignment.Center;
		StringFormat format = stringFormat;
		graphics.DrawString("LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO", font, brush, num, num2 + num3 + Px(18), format);
		graphics.DrawString(AppLanguage.T("Đang khởi động..."), font2, brush2, num, num2 + num3 + Px(50), format);
	}

	private static void Ghi(string s)
	{
		try
		{
			File.AppendAllText(Path.Combine(AppConstants.ThuMucDuLieu, "nhat-ky.txt"), DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "  " + s + "\r\n");
		}
		catch
		{
		}
	}

	private void AnManKhoi()
	{
		// Visible is false while the parent form is hidden, even before this panel
		// has been dismissed. Always set its own visibility after loading.
		quay.Stop();
		manKhoi.Visible = false;
		if (Visible) web.Focus();
	}

	private static Task ChoMayChu(string dc)
	{
		return Task.Run(delegate
		{
			for (int i = 0; i < 120; i++)
			{
				try
				{
					HttpWebRequest httpWebRequest = (HttpWebRequest)WebRequest.Create(dc.Replace("//localhost:", "//127.0.0.1:"));
					httpWebRequest.Timeout = 1500;
					httpWebRequest.Proxy = null;
					using (httpWebRequest.GetResponse())
					{
						break;
					}
				}
				catch (WebException ex)
				{
					if (ex.Response != null)
					{
						ex.Response.Close();
						break;
					}
				}
				catch
				{
				}
				Thread.Sleep(250);
			}
		});
	}

	private int Px(int px)
	{
		return (int)Math.Round((double)(px * base.DeviceDpi) / 96.0);
	}

	private void DuaLen()
	{
		if (base.WindowState == FormWindowState.Minimized)
		{
			base.WindowState = FormWindowState.Normal;
		}
		Show();
		Activate();
		BringToFront();
	}

	private void TieuDeToi()
	{
		try
		{
			int val = 1;
			int val2 = 2101256;
			int val3 = 16777215;
			if (DwmSetWindowAttribute(base.Handle, 20, ref val, 4) != 0)
			{
				DwmSetWindowAttribute(base.Handle, 19, ref val, 4);
			}
			DwmSetWindowAttribute(base.Handle, 35, ref val2, 4);
			DwmSetWindowAttribute(base.Handle, 36, ref val3, 4);
		}
		catch
		{
		}
	}

	private async Task BatDau(string dc)
	{
		if (initialized) return;
		initialized = true;
		try
		{
			string hoSo = Path.Combine(AppConstants.ThuMucDuLieu, "webview2");
			Directory.CreateDirectory(hoSo);
			CoreWebView2EnvironmentOptions opt = new CoreWebView2EnvironmentOptions("--disable-features=Translate,msEdgeTranslate", AppLanguage.English ? "en" : "vi");
			CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, hoSo, opt);
			await web.EnsureCoreWebView2Async(env);
			browserHost = new DesktopBrowserHost(this, () => { web.BringToFront(); web.Focus(); });
			await browserHost.Start(dc);
			CoreWebView2 core = web.CoreWebView2;
			core.WebMessageReceived += (s,e) => {
				if(!LaCuaMinh(e.Source))return;
				try {
					var message=new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<Dictionary<string,object>>(e.WebMessageAsJson);
					object type;
					if(message.TryGetValue("type",out type)) {
						if(Convert.ToString(type)=="ldh-chat-viewport")browserHost.UpdateViewport(message,web);
						else if(Convert.ToString(type)=="ldh-exit-ready")BeginInvoke((Action)FinishExit);
						else if(Convert.ToString(type)=="ldh-language" && message.TryGetValue("language",out var language))AppLanguage.Set(Convert.ToString(language));
					}
				}catch(Exception){}
			};
			CoreWebView2Settings st = core.Settings;
			st.AreDevToolsEnabled = Environment.GetEnvironmentVariable("LDH_DEVTOOLS") == "1";
			st.AreBrowserAcceleratorKeysEnabled = false;
			st.IsStatusBarEnabled = false;
			st.IsZoomControlEnabled = false;
			st.IsPasswordAutosaveEnabled = false;
			st.IsGeneralAutofillEnabled = true;
			core.ContextMenuRequested += MenuChuot;
			await core.AddScriptToExecuteOnDocumentCreatedAsync("(function(){\n  addEventListener('dragover', function(e){ e.preventDefault(); });\n  addEventListener('drop', function(e){ e.preventDefault(); });\n  addEventListener('dragstart', function(e){ var t = e.target; if (t && t.nodeType === 1 && (t.tagName === 'IMG' || t.tagName === 'A')) e.preventDefault(); }, true);\n  addEventListener('wheel', function(e){ if (e.ctrlKey) e.preventDefault(); }, { passive: false });\n  addEventListener('keydown', function(e){\n    var k = e.key, c = e.ctrlKey || e.metaKey, t = e.target, nhap = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));\n    if (k === 'F5' || k === 'F12' || k === 'F3' || k === 'F7' || (c && /^[rpufgjhosdn=+\\-0]$/i.test(k)) || (c && e.shiftKey && /^[ijc]$/i.test(k)) || (k === 'Backspace' && !nhap) || (e.altKey && (k === 'ArrowLeft' || k === 'ArrowRight'))) e.preventDefault();\n  }, true);\n})();");
			core.NavigationStarting += delegate(object s, CoreWebView2NavigationStartingEventArgs e)
			{
				if (!LaCuaMinh(e.Uri) && !e.Uri.StartsWith("about:", StringComparison.OrdinalIgnoreCase) && !e.Uri.StartsWith("data:", StringComparison.OrdinalIgnoreCase) && !e.Uri.StartsWith("blob:", StringComparison.OrdinalIgnoreCase))
				{
					e.Cancel = true;
					MoNgoai(e.Uri);
				}
			};
			core.NewWindowRequested += delegate(object s, CoreWebView2NewWindowRequestedEventArgs e)
			{
				e.Handled = true;
				MoNgoai(e.Uri);
			};
			core.DocumentTitleChanged += delegate
			{
			};
			core.ProcessFailed += delegate(object s, CoreWebView2ProcessFailedEventArgs e)
			{
				if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited || e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessUnresponsive)
				{
					BeginInvoke((Action)delegate
					{
						try
						{
							core.Reload();
						}
						catch
						{
						}
					});
				}
			};
			core.NavigationCompleted += delegate(object s, CoreWebView2NavigationCompletedEventArgs e)
			{
				Ghi("cua so: tai trang " + e.IsSuccess + " " + e.WebErrorStatus);
				if (e.IsSuccess)
				{
					AnManKhoi();
				}
				else if (!e.IsSuccess && e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled)
				{
					System.Windows.Forms.Timer t = new System.Windows.Forms.Timer
					{
						Interval = 1500
					};
					t.Tick += delegate
					{
						t.Stop();
						t.Dispose();
						try
						{
							core.Navigate(dc);
						}
						catch
						{
						}
					};
					t.Start();
				}
			};
			core.DOMContentLoaded += delegate
			{
				AnManKhoi();
			};
			System.Windows.Forms.Timer duPhong = new System.Windows.Forms.Timer
			{
				Interval = 15000
			};
			duPhong.Tick += delegate
			{
				duPhong.Stop();
				duPhong.Dispose();
				AnManKhoi();
			};
			duPhong.Start();
			Ghi("cua so: cho may chu");
			await ChoMayChu(dc);
			Ghi("cua so: mo trang");
			core.Navigate(dc);
		}
		catch (Exception ex)
		{
			try
			{
				File.AppendAllText(Path.Combine(AppConstants.ThuMucDuLieu, "nhat-ky.txt"), DateTime.Now.ToString("s") + " WebView2 loi: " + ex.Message + "\r\n");
			}
			catch
			{
			}
			Close();
			MessageBox.Show(AppLanguage.T("Không khởi tạo được giao diện tích hợp. Hãy kiểm tra Microsoft Edge WebView2 Runtime.\n\n") + ex.Message, AppConstants.TEN);
		}
	}

	private bool LaCuaMinh(string u)
	{
		if (!Uri.TryCreate(u, UriKind.Absolute, out var result) || !Uri.TryCreate(goc + "/", UriKind.Absolute, out var result2))
		{
			return false;
		}
		if (result.Scheme == result2.Scheme && result.Port == result2.Port)
		{
			if (!(result.Host == "localhost"))
			{
				return result.Host == "127.0.0.1";
			}
			return true;
		}
		return false;
	}

	private static void MoNgoai(string u)
	{
		if (!Uri.TryCreate(u, UriKind.Absolute, out var result) || (result.Scheme != "http" && result.Scheme != "https" && result.Scheme != "mailto" && result.Scheme != "tel" && result.Scheme != "zalo"))
		{
			return;
		}
		try
		{
			ProcessStartInfo processStartInfo = new ProcessStartInfo(u);
			processStartInfo.UseShellExecute = true;
			Process.Start(processStartInfo);
		}
		catch
		{
		}
	}

	private static void MenuChuot(object sender, CoreWebView2ContextMenuRequestedEventArgs e)
	{
		CoreWebView2ContextMenuTarget contextMenuTarget = e.ContextMenuTarget;
		IList<CoreWebView2ContextMenuItem> menuItems = e.MenuItems;
		for (int num = menuItems.Count - 1; num >= 0; num--)
		{
			if (!GIU.Contains(menuItems[num].Name))
			{
				menuItems.RemoveAt(num);
			}
		}
		if (menuItems.Count == 0 || (!contextMenuTarget.IsEditable && !contextMenuTarget.HasSelection))
		{
			e.Handled = true;
		}
	}

	private void NapViTri()
	{
		try
		{
			string[] array = File.ReadAllText(fileViTri).Trim().Split(',');
			if (array.Length < 5)
			{
				return;
			}
			Rectangle rectangle = new Rectangle(int.Parse(array[0]), int.Parse(array[1]), int.Parse(array[2]), int.Parse(array[3]));
			bool flag = false;
			Screen[] allScreens = Screen.AllScreens;
			foreach (Screen screen in allScreens)
			{
				if (screen.WorkingArea.IntersectsWith(rectangle) && rectangle.Width >= 400 && rectangle.Height >= 300)
				{
					flag = true;
				}
			}
			if (flag)
			{
				base.StartPosition = FormStartPosition.Manual;
				base.Bounds = rectangle;
				if (array[4] == "1")
				{
					base.WindowState = FormWindowState.Maximized;
				}
			}
		}
		catch
		{
		}
	}

	private void LuuViTri()
	{
		try
		{
			Rectangle rectangle = ((base.WindowState == FormWindowState.Normal) ? base.Bounds : base.RestoreBounds);
			File.WriteAllText(fileViTri, rectangle.X + "," + rectangle.Y + "," + rectangle.Width + "," + rectangle.Height + "," + ((base.WindowState == FormWindowState.Maximized) ? "1" : "0"));
		}
		catch
		{
		}
	}
}
