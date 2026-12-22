using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace LdhVideo;

internal static class DesktopSession
{
    internal static readonly string Token = MakeToken();
    private static string MakeToken() { var bytes = new byte[32]; using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(bytes); return Convert.ToBase64String(bytes); }
}

// All service pages are child controls of MainWindow, never independent browser windows.
internal sealed class DesktopBrowserHost : IDisposable
{
    private sealed class Entry
    {
        public string Kid, Target, Purpose, Title;
        public WebView2 View;
        public Button Tab;
    }
    private readonly Form owner;
    private readonly Action returnToApp;
    private readonly Dictionary<string, Entry> entries = new Dictionary<string, Entry>();
    private readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 32 * 1024 * 1024, RecursionLimit = 100 };
    private readonly HttpClient http;
    private readonly CancellationTokenSource cancel = new CancellationTokenSource();
    private readonly System.Drawing.Text.PrivateFontCollection fonts = new System.Drawing.Text.PrivateFontCollection();
    private readonly Panel canvas = new Panel { Dock = DockStyle.Fill, BackColor = Color.FromArgb(246,246,242) };
    private readonly FlowLayoutPanel tabs = new FlowLayoutPanel { Dock = DockStyle.Top, Height = 44, AutoScroll = true, WrapContents = false, BackColor = Color.White };
    private readonly Label status = new Label { Dock = DockStyle.Bottom, Height = 28, Padding = new Padding(14,4,10,0), ForeColor = Color.FromArgb(111,118,107), BackColor = Color.White, AutoEllipsis = true };
    private CoreWebView2Environment environment;
    private string current = "", origin;
    private readonly Panel inlinePanel = new Panel { Visible=false, BackColor=Color.White };
    private string inlineTarget="", viewportTarget="";
    private bool viewportVisible;
    private bool disposed;
    internal Panel Surface { get; } = new Panel { Dock = DockStyle.Fill, BackColor = Color.White, Visible = false };
    internal bool HasChat { get { return entries.Values.Any(e => e.Purpose == "chat"); } }

    internal DesktopBrowserHost(Form owner, Action returnToApp)
    {
        this.owner = owner; this.returnToApp = returnToApp;
        var handler = new HttpClientHandler { UseProxy = false };
        http = new HttpClient(handler) { Timeout = TimeSpan.FromSeconds(70) };
        http.DefaultRequestHeaders.Add("X-LDH-Desktop", DesktopSession.Token);
        Surface.Font = new Font("Segoe UI", 9f);
        try {
            var fontFile=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"app","web","fonts","FZPoppins-Regular.ttf");
            if(!File.Exists(fontFile))fontFile=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"..","..","app","web","fonts","FZPoppins-Regular.ttf"));
            if(File.Exists(fontFile)){fonts.AddFontFile(fontFile);Surface.Font=new Font(fonts.Families[0],9f);}
        } catch(Exception) { }
        var bar = new FlowLayoutPanel { Dock = DockStyle.Top, Height = 58, Padding = new Padding(8,6,8,4), BackColor = Color.White, WrapContents = false, AutoScroll = true };
        var home = MakeButton("←  Không gian làm việc", 185); home.Click += (s,e) => { Surface.Visible = false; returnToApp(); };
        var back = MakeButton("←", 40); back.Click += (s,e) => { var v = Active(); if (v != null && v.View.CanGoBack) v.View.GoBack(); };
        var reload = MakeButton("Tải lại", 75); reload.Click += (s,e) => Active()?.View.Reload();
        var close = MakeButton("Đóng tab", 85); close.Click += (s,e) => { if (current != "") CloseEntry(current); };
        bar.Controls.AddRange(new Control[] { home, back, reload, close, new Label { Text = "CHAT TRỰC TIẾP · cùng phiên đăng video", AutoSize = true, ForeColor = Color.FromArgb(111,118,107), Margin = new Padding(16,9,0,0) } });
        Surface.Controls.Add(canvas); Surface.Controls.Add(status); Surface.Controls.Add(tabs); Surface.Controls.Add(bar);
        owner.Controls.Add(Surface);
        owner.Controls.Add(inlinePanel);
        http.DefaultRequestHeaders.Add("X-LDH-Inline", "1");
    }
    private static Button MakeButton(string text, int width)
    {
        var b = new Button { Text = text, Width = width, Height = 34, FlatStyle = FlatStyle.Flat, BackColor = Color.White, ForeColor = Color.FromArgb(52,79,43), Margin = new Padding(3), Cursor = Cursors.Hand };
        b.FlatAppearance.BorderColor = Color.FromArgb(220,225,213); return b;
    }
    private Entry Active() { Entry e; return entries.TryGetValue(current, out e) ? e : null; }
    private static string S(Dictionary<string,object> d, string key, string fallback = "") { object v; return d.TryGetValue(key,out v) ? Convert.ToString(v) : fallback; }
    private static bool B(Dictionary<string,object> d, string key) { object v; return d.TryGetValue(key,out v) && v is bool && (bool)v; }
    private static bool ValidKid(string kid) { return System.Text.RegularExpressions.Regex.IsMatch(kid, @"^(facebook|tiktok|youtube|shopee|zalo)(-[0-9a-f]{8})?$"); }
    private static bool SafeUrl(string value)
    {
        Uri u;
        if (value == "about:blank") return true;
        if (!Uri.TryCreate(value, UriKind.Absolute,out u)) return false;
        return u.Scheme == "https" || (Environment.GetEnvironmentVariable("LDH_DESKTOP_TEST") == "1" && u.Host == "127.0.0.1" && u.Scheme == "http");
    }
    internal async Task Start(string address)
    {
        origin = new Uri(address).GetLeftPart(UriPartial.Authority).Replace("//localhost:", "//127.0.0.1:");
        var folder = Path.Combine(AppConstants.ThuMucDuLieu, "channel-browser");
        Directory.CreateDirectory(folder);
        environment = await CoreWebView2Environment.CreateAsync(null, folder, new CoreWebView2EnvironmentOptions(null, "vi"));
        _ = Poll();
    }
    private async Task Poll()
    {
        while (!cancel.IsCancellationRequested)
        {
            try
            {
                var raw = await http.GetStringAsync(origin + "/api/desktop/next");
                var body = json.Deserialize<Dictionary<string,object>>(raw);
                object value;
                if (!body.TryGetValue("command",out value) || value == null) continue;
                var command = (Dictionary<string,object>)value;
                _ = Handle(command);
            }
            catch (Exception) { if (!cancel.IsCancellationRequested) await Task.Delay(1000); }
        }
    }
    private async Task Handle(Dictionary<string,object> command)
    {
        var id=S(command,"id");object result=null;string error=null;
        try { result=await Execute(command); } catch(Exception ex) { error=ex.Message; }
        try {
            var payload=json.Serialize(new { id,ok=error==null,result,error });
            using(var response=await http.PostAsync(origin+"/api/desktop/result",new StringContent(payload,System.Text.Encoding.UTF8,"application/json")))response.EnsureSuccessStatusCode();
        } catch(Exception) { }
    }
    private async Task<Entry> Create(string kid, string target, string purpose, string title)
    {
        if (!ValidKid(kid) || target.Length > 180) throw new InvalidOperationException("Kênh không hợp lệ.");
        Entry existing; if (entries.TryGetValue(target,out existing)) return existing;
        var view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.White };
        var entry = new Entry { Kid=kid, Target=target, Purpose=purpose, Title=title, View=view };
        canvas.Controls.Add(view);
        try
        {
            var options = environment.CreateCoreWebView2ControllerOptions();
            options.ProfileName = "channel-" + kid;
            await view.EnsureCoreWebView2Async(environment, options);
            var core = view.CoreWebView2;
            core.Settings.IsWebMessageEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsPasswordAutosaveEnabled = false;
            core.Settings.AreDevToolsEnabled = Environment.GetEnvironmentVariable("LDH_DEVTOOLS") == "1";
            core.NavigationStarting += (s,e) => { if (!SafeUrl(e.Uri)) { e.Cancel=true; status.Text="Địa chỉ này không được mở trong kênh."; } };
            core.SourceChanged += (s,e) => { if (current == target) UpdateStatus(entry); };
            core.NavigationCompleted += (s,e) => { if (current == target) status.Text=e.IsSuccess ? "Phiên đăng nhập dùng chung cho chat và đăng video · " + entry.Kid : "Không tải được trang: " + e.WebErrorStatus + ". Thử Tải lại hoặc kiểm tra kết nối."; };
            core.WindowCloseRequested += (s,e) => CloseEntry(target);
            core.NewWindowRequested += async(s,e) => {
                var deferral=e.GetDeferral();
                try {
                    e.Handled=true; if (!SafeUrl(e.Uri)) return;
                    var popup=await Create(kid,target+"-popup-"+Guid.NewGuid().ToString("N"),purpose,title+" · xác nhận");
                    e.NewWindow=popup.View.CoreWebView2; Select(popup);
                } catch(Exception ex){status.Text=ex.Message;} finally{deferral.Complete();}
            };
            entry.Tab = MakeButton(title.Length == 0 ? kid : title, 210);
            entry.Tab.AutoEllipsis=true;entry.Tab.AccessibleName=title+" · "+purpose;
            entry.Tab.Click += (s,e)=>Select(entry);
            tabs.Controls.Add(entry.Tab); entries.Add(target,entry);
            return entry;
        } catch { view.Dispose(); throw; }
    }
    private async Task Navigate(Entry entry,string url)
    {
        var ready=new TaskCompletionSource<bool>();
        EventHandler<CoreWebView2NavigationCompletedEventArgs> completed=(s,e)=>ready.TrySetResult(e.IsSuccess);
        entry.View.CoreWebView2.NavigationCompleted+=completed;
        try {
            entry.View.CoreWebView2.Navigate(url);
            await Task.WhenAny(ready.Task,Task.Delay(15000));
        } finally { if(!entry.View.IsDisposed)entry.View.CoreWebView2.NavigationCompleted-=completed; }
    }
    private void Select(Entry entry)
    {
        if(entry.Purpose=="chat") {
            if(entry.Target!=viewportTarget && !entry.Target.StartsWith(viewportTarget+"-popup-",StringComparison.Ordinal))return;
            inlineTarget=entry.Target;
            entry.View.Parent=inlinePanel;entry.View.Dock=DockStyle.Fill;entry.View.BringToFront();
            Surface.Visible=false;
            inlinePanel.Visible=viewportVisible && (entry.Target==viewportTarget || entry.Target.StartsWith(viewportTarget+"-popup-",StringComparison.Ordinal));
            if(inlinePanel.Visible){inlinePanel.BringToFront();entry.View.Focus();}
            return;
        }
        inlinePanel.Visible=false;
        current=entry.Target;
        foreach (var item in entries.Values) item.Tab.BackColor=item==entry ? Color.FromArgb(236,238,229) : Color.White;
        entry.View.BringToFront(); Surface.Visible=true; Surface.BringToFront();
        owner.Show(); if(owner.WindowState==FormWindowState.Minimized)owner.WindowState=FormWindowState.Normal;
        owner.Activate();entry.View.Focus();UpdateStatus(entry);
    }
    private void UpdateStatus(Entry entry) { status.Text=entry.Title+" · cùng phiên đăng video · "+(entry.View.Source?.Host ?? "đang tải"); }
    private void CloseEntry(string target)
    {
        Entry entry;if(!entries.TryGetValue(target,out entry))return;
        entries.Remove(target);tabs.Controls.Remove(entry.Tab);entry.Tab.Dispose();entry.View.Parent?.Controls.Remove(entry.View);entry.View.Dispose();
        if(inlineTarget==target){inlineTarget=viewportTarget;Entry parent;if(entries.TryGetValue(viewportTarget,out parent))Select(parent);else inlinePanel.Visible=false;}
        if(current==target){current="";var next=entries.Values.FirstOrDefault(e=>e.Purpose=="chat")??entries.Values.FirstOrDefault();if(next!=null)Select(next);else{Surface.Visible=false;returnToApp();}}
    }
    // Called only by the trusted local main document, never by a platform page.
    internal void UpdateViewport(Dictionary<string,object> message, WebView2 main)
    {
        object value;
        viewportVisible=message.TryGetValue("visible",out value) && value is bool && (bool)value;
        string requested=S(message,"target");
        if(requested!=viewportTarget){viewportTarget=requested;inlineTarget=requested;}
        if(!viewportVisible || requested.Length>100 || !System.Text.RegularExpressions.Regex.IsMatch(requested,@"^(facebook|tiktok|shopee|zalo)(-[0-9a-f]{8})?:chat(-(personal|shop))?$")) {inlinePanel.Visible=false;return;}
        try {
            double vw=Convert.ToDouble(message["viewportWidth"]),vh=Convert.ToDouble(message["viewportHeight"]);
            double x=Convert.ToDouble(message["x"]),y=Convert.ToDouble(message["y"]),w=Convert.ToDouble(message["width"]),h=Convert.ToDouble(message["height"]);
            if(new[]{vw,vh,x,y,w,h}.Any(n=>double.IsNaN(n)||double.IsInfinity(n)) || vw<1 || vh<1 || x<0 || y<0 || w<40 || h<40 || x+w>vw+2 || y+h>vh+2) {inlinePanel.Visible=false;return;}
            double scaleX=main.ClientSize.Width/vw,scaleY=main.ClientSize.Height/vh;
            var point=owner.PointToClient(main.PointToScreen(Point.Empty));
            inlinePanel.Bounds=Rectangle.Intersect(owner.ClientRectangle,new Rectangle(point.X+(int)Math.Round(x*scaleX),point.Y+(int)Math.Round(y*scaleY),(int)Math.Round(w*scaleX),(int)Math.Round(h*scaleY)));
            Entry entry;
            if(!entries.TryGetValue(inlineTarget,out entry) || entry.Purpose!="chat"){inlinePanel.Visible=false;return;}
            entry.View.Parent=inlinePanel;entry.View.Dock=DockStyle.Fill;entry.View.BringToFront();
            inlinePanel.Visible=true;inlinePanel.BringToFront();
        }catch(Exception){inlinePanel.Visible=false;}
    }
    private async Task<object> Execute(Dictionary<string,object> command)
    {
        string op=S(command,"op"),kid=S(command,"kid"),target=S(command,"target");
        if(op=="show-app")
        {
            Surface.Visible=false;returnToApp();owner.Show();owner.Activate();
            var main=owner.Controls.OfType<WebView2>().FirstOrDefault();
            if(S(command,"tab")=="video" && main?.CoreWebView2!=null)await main.CoreWebView2.ExecuteScriptAsync("location.hash='#video';");
            return new { ok=true };
        }
        if(op=="workspace")
        {
            Surface.Visible=true;Surface.BringToFront();owner.Show();owner.Activate();
            var choose=new FlowLayoutPanel{Dock=DockStyle.Fill,AutoScroll=true,Padding=new Padding(28),BackColor=Color.FromArgb(246,246,242)};
            choose.Controls.Add(new Label{Text="Chọn kênh để xem và trả lời trực tiếp",AutoSize=true,Margin=new Padding(10,10,30,20),Font=new Font(Surface.Font.FontFamily,16,FontStyle.Bold)});
            object accounts;
            if(command.TryGetValue("accounts",out accounts))foreach(var value in (object[])accounts)
            {
                var account=(Dictionary<string,object>)value;string channel=S(account,"kid"),url=S(account,"url"),title=S(account,"title");
                if(!ValidKid(channel)||!SafeUrl(url))continue;
                var button=MakeButton(title,280);button.Height=70;
                button.Click+=async(s,e)=>{button.Enabled=false;try{var view=await Create(channel,channel+":chat","chat",title);if(view.View.Source==null || view.View.Source.ToString()=="about:blank")view.View.CoreWebView2.Navigate(url);Select(view);}catch(Exception ex){status.Text=ex.Message;}finally{button.Enabled=true;}};
                choose.Controls.Add(button);
            }
            var old=canvas.Controls.OfType<FlowLayoutPanel>().ToArray();foreach(var panel in old){canvas.Controls.Remove(panel);panel.Dispose();}
            canvas.Controls.Add(choose);choose.BringToFront();status.Text="Tin nhắn và tệp được gửi trực tiếp trên nền tảng; mỗi kênh có phiên riêng theo shop.";
            return new { ok=true };
        }
        if(op=="open")
        {
            string url=S(command,"url"),purpose=S(command,"purpose","automation");
            if(!SafeUrl(url))throw new InvalidOperationException("Địa chỉ không hợp lệ.");
            var entry=await Create(kid,target,purpose,S(command,"title",kid));
            if(B(command,"show") && purpose!="automation")Select(entry);
            if(purpose!="chat" || entry.View.Source==null || entry.View.Source.ToString()=="about:blank")await Navigate(entry,url);
            return new { ok=true };
        }
        if(op=="close-automation")
        {
            foreach(var entry in entries.Values.Where(e=>e.Kid==kid && e.Purpose=="automation").ToArray())CloseEntry(entry.Target);
            return new { ok=true };
        }
        if(op=="close-target") { CloseEntry(target); return new { ok=true }; }
        if(op=="show-channel")
        {
            var entry=entries.Values.LastOrDefault(e=>e.Kid==kid);if(entry!=null)Select(entry);return new { ok=true };
        }
        if(op=="clear-channel")
        {
            if(!ValidKid(kid))throw new InvalidOperationException("Kênh không hợp lệ.");
            var entry=entries.Values.FirstOrDefault(e=>e.Kid==kid)??await Create(kid,kid+":automation","automation",kid);
            await entry.View.CoreWebView2.Profile.ClearBrowsingDataAsync(CoreWebView2BrowsingDataKinds.AllProfile);
            foreach(var item in entries.Values.Where(e=>e.Kid==kid).ToArray())CloseEntry(item.Target);
            return new { ok=true };
        }
        if(op=="cdp")
        {
            Entry entry;if(!entries.TryGetValue(target,out entry))throw new InvalidOperationException("Tab không còn mở.");
            object parameters;command.TryGetValue("params",out parameters);
            string method=S(command,"method");
            if(method=="Browser.close"){CloseEntry(target);return new { };}
            var raw=await entry.View.CoreWebView2.CallDevToolsProtocolMethodAsync(method,json.Serialize(parameters??new object()));
            return string.IsNullOrEmpty(raw)?new Dictionary<string,object>():json.DeserializeObject(raw);
        }
        throw new InvalidOperationException("Thao tác không được hỗ trợ.");
    }
    public void Dispose()
    {
        if(disposed)return;disposed=true;cancel.Cancel();http.Dispose();foreach(var entry in entries.Values.ToArray())entry.View.Dispose();entries.Clear();Surface.Dispose();inlinePanel.Dispose();fonts.Dispose();cancel.Dispose();
    }
}
