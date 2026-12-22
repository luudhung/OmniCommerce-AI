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

internal class InstallerWindow : Form
{
	private readonly CheckBox oManHinh = new CheckBox();

	private readonly CheckBox oKhoiDong = new CheckBox();

	private readonly CheckBox oTuongLua = new CheckBox();

	private readonly ProgressBar thanh = new ProgressBar();

	private readonly Label nhanTrangThai = new Label();

	private readonly Button nutCai = new Button();

	private readonly Button nutDong = new Button();

	private readonly BackgroundWorker tho = new BackgroundWorker();

	private bool daXong;

	public InstallerWindow()
	{
		Text = "Cài đặt LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO ";
		base.FormBorderStyle = FormBorderStyle.FixedDialog;
		base.MaximizeBox = false;
		base.StartPosition = FormStartPosition.CenterScreen;
		base.ClientSize = new Size(540, 392);
		Font = new Font("Segoe UI", 9.75f);
		BackColor = Color.White;
		Icon icon = null;
		try
		{
			icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
		}
		catch
		{
		}
		if (icon != null)
		{
			base.Icon = icon;
		}
		PictureBox pictureBox = new PictureBox();
		pictureBox.SetBounds(24, 20, 48, 48);
		pictureBox.SizeMode = PictureBoxSizeMode.StretchImage;
		if (icon != null)
		{
			pictureBox.Image = icon.ToBitmap();
		}
		Label label = new Label();
		label.Text = "LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO";
		label.Font = new Font("Segoe UI", 16f, FontStyle.Bold);
		label.SetBounds(84, 14, 430, 34);
		Label label2 = new Label();
		label2.Text = "Phiên bản   ·  LUU DINH HUNG";
		label2.ForeColor = Color.Gray;
		label2.SetBounds(86, 48, 430, 22);
		Label label3 = new Label();
		label3.Text = "Quét mã QR bằng điện thoại để gửi video vào máy tính. AI xem video, viết tiêu đề, nội dung, hashtag rồi đăng TikTok, Facebook, YouTube.";
		label3.SetBounds(24, 86, 492, 44);
		Label label4 = new Label();
		label4.Text = "Cài vào: " + AppConstants.ThuMucCai + "\nKhông cần quyền quản trị. Cài đè lên bản cũ không mất dữ liệu.";
		label4.ForeColor = Color.Gray;
		label4.AutoEllipsis = true;
		label4.SetBounds(24, 134, 492, 42);
		oManHinh.Text = "Tạo biểu tượng ngoài màn hình";
		oManHinh.Checked = true;
		oManHinh.SetBounds(24, 184, 492, 24);
		oKhoiDong.Text = "Tự chạy khi mở máy (để lúc nào điện thoại cũng gửi được video)";
		oKhoiDong.Checked = true;
		oKhoiDong.SetBounds(24, 212, 492, 24);
		oTuongLua.Text = "Cho phép điện thoại cùng Wi-Fi kết nối (thêm luật tường lửa, Windows sẽ hỏi quyền quản trị 1 lần)";
		oTuongLua.Checked = true;
		oTuongLua.CheckAlign = ContentAlignment.TopLeft;
		oTuongLua.TextAlign = ContentAlignment.TopLeft;
		oTuongLua.SetBounds(24, 240, 492, 42);
		thanh.SetBounds(24, 292, 492, 14);
		thanh.Visible = false;
		nhanTrangThai.SetBounds(24, 312, 492, 22);
		nhanTrangThai.AutoEllipsis = true;
		nutCai.Text = "Cài đặt";
		nutCai.SetBounds(292, 346, 136, 32);
		nutCai.Click += delegate
		{
			BamCai();
		};
		nutDong.Text = "Đóng";
		nutDong.SetBounds(436, 346, 80, 32);
		nutDong.Click += delegate
		{
			Close();
		};
		base.Controls.AddRange(new Control[12]
		{
			pictureBox, label, label2, label3, label4, oManHinh, oKhoiDong, oTuongLua, thanh, nhanTrangThai,
			nutCai, nutDong
		});
		base.AcceptButton = nutCai;
		tho.WorkerReportsProgress = true;
		tho.DoWork += delegate(object s, DoWorkEventArgs e)
		{
			bool[] array = (bool[])e.Argument;
			Installation.Cai(array[0], array[1], array[2], delegate(int pt, string chu)
			{
				tho.ReportProgress(pt, chu);
			}, out var ghiChu);
			e.Result = ghiChu;
		};
		tho.ProgressChanged += delegate(object s, ProgressChangedEventArgs e)
		{
			thanh.Value = Math.Max(0, Math.Min(100, e.ProgressPercentage));
			nhanTrangThai.Text = e.UserState as string;
		};
		tho.RunWorkerCompleted += delegate(object s, RunWorkerCompletedEventArgs e)
		{
			CaiXong(e);
		};
		base.FormClosing += delegate(object s, FormClosingEventArgs e)
		{
			if (tho.IsBusy)
			{
				e.Cancel = true;
			}
		};
	}

	private void BamCai()
	{
		if (daXong)
		{
			MoPhanMem();
			Close();
		}
		else if (!tho.IsBusy)
		{
			nutCai.Enabled = false;
			nutDong.Enabled = false;
			oManHinh.Enabled = false;
			oKhoiDong.Enabled = false;
			oTuongLua.Enabled = false;
			thanh.Value = 0;
			thanh.Visible = true;
			nhanTrangThai.ForeColor = Color.Black;
			nhanTrangThai.Text = "Đang chuẩn bị…";
			tho.RunWorkerAsync(new bool[3] { oManHinh.Checked, oKhoiDong.Checked, oTuongLua.Checked });
		}
	}

	private void CaiXong(RunWorkerCompletedEventArgs e)
	{
		nutDong.Enabled = true;
		if (e.Error != null)
		{
			thanh.Visible = false;
			nhanTrangThai.ForeColor = Color.Firebrick;
			nhanTrangThai.Text = "Chưa cài được.";
			nutCai.Enabled = true;
			oManHinh.Enabled = true;
			oKhoiDong.Enabled = true;
			oTuongLua.Enabled = true;
			MessageBox.Show(this, "Chưa cài được:\n\n" + e.Error.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Hand);
			return;
		}
		daXong = true;
		thanh.Value = 100;
		nhanTrangThai.ForeColor = Color.SeaGreen;
		nhanTrangThai.Text = "Đã cài xong.";
		nutCai.Text = "Mở LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO";
		nutCai.Enabled = true;
		string text = e.Result as string;
		if (!string.IsNullOrEmpty(text))
		{
			MessageBox.Show(this, "Đã cài xong, còn lưu ý:\n\n" + text.Trim(), Text, MessageBoxButtons.OK, MessageBoxIcon.Asterisk);
		}
	}

	private void MoPhanMem()
	{
		try
		{
			ProcessStartInfo processStartInfo = new ProcessStartInfo(Path.Combine(AppConstants.ThuMucCai, "LuuDinhHungVideo.exe"));
			processStartInfo.WorkingDirectory = AppConstants.ThuMucCai;
			processStartInfo.UseShellExecute = true;
			Process.Start(processStartInfo);
		}
		catch (Exception ex)
		{
			MessageBox.Show(this, "Không mở được phần mềm: " + ex.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Exclamation);
		}
	}
}
