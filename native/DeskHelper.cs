// Juno's hands and eyes: screen capture plus mouse/keyboard input.
// Reads one JSON request per line on stdin, writes one JSON reply per line on stdout.
// Written for the C# 5 compiler that ships with Windows, so nothing extra has to be installed.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

static class DeskHelper
{
    [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Explicit)] struct UNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
    [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public UNION u; }
    delegate bool EnumProc(IntPtr h, IntPtr l);

    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] i, int size);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int size);

    static readonly Dictionary<string, ushort> Keys = new Dictionary<string, ushort>(StringComparer.OrdinalIgnoreCase) {
        {"ctrl",0x11},{"control",0x11},{"alt",0x12},{"shift",0x10},{"win",0x5B},{"enter",0x0D},{"return",0x0D},
        {"tab",0x09},{"esc",0x1B},{"escape",0x1B},{"space",0x20},{"backspace",0x08},{"delete",0x2E},{"del",0x2E},
        {"insert",0x2D},{"home",0x24},{"end",0x23},{"pageup",0x21},{"pagedown",0x22},{"up",0x26},{"down",0x28},
        {"left",0x25},{"right",0x27},{"menu",0x5D},{"plus",0xBB},{"minus",0xBD},{"comma",0xBC},{"period",0xBE},
        {"slash",0xBF},{"semicolon",0xBA},{"quote",0xDE},{"backslash",0xDC},{"[",0xDB},{"]",0xDD},{"`",0xC0},
        {"=",0xBB},{"-",0xBD},{",",0xBC},{".",0xBE},{"/",0xBF},{";",0xBA},{"'",0xDE},{"\\",0xDC}
    };

    static int glide = 18; // Pointer steps of about 10 ms each.

    static void Main()
    {
        try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { }
        Console.InputEncoding = new UTF8Encoding(false);
        var output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false));
        output.AutoFlush = true;
        var json = new JavaScriptSerializer();
        json.MaxJsonLength = int.MaxValue;
        string line;
        while ((line = Console.In.ReadLine()) != null)
        {
            if (line.Trim().Length == 0) continue;
            var reply = new Dictionary<string, object>();
            try
            {
                var q = json.Deserialize<Dictionary<string, object>>(line);
                reply["id"] = q["id"];
                Run((string)q["op"], q, reply);
                reply["ok"] = true;
            }
            catch (Exception e) { reply["ok"] = false; reply["error"] = e.Message; }
            output.WriteLine(json.Serialize(reply));
        }
    }

    static int I(Dictionary<string, object> q, string k) { return Convert.ToInt32(q[k]); }
    static int I(Dictionary<string, object> q, string k, int d) { return q.ContainsKey(k) && q[k] != null ? Convert.ToInt32(q[k]) : d; }
    static string S(Dictionary<string, object> q, string k, string d) { return q.ContainsKey(k) && q[k] != null ? Convert.ToString(q[k]) : d; }

    static void Run(string op, Dictionary<string, object> q, Dictionary<string, object> r)
    {
        switch (op)
        {
            case "info":
                POINT c; GetCursorPos(out c); r["cx"] = c.X; r["cy"] = c.Y;
                r["width"] = GetSystemMetrics(0); r["height"] = GetSystemMetrics(1);
                Describe(GetForegroundWindow(), r);
                break;
            case "speed": glide = Math.Max(1, Math.Min(60, I(q, "steps"))); break;
            case "at":
                POINT p; p.X = I(q, "x"); p.Y = I(q, "y");
                Describe(GetAncestor(WindowFromPoint(p), 2), r);
                break;
            case "shot": Shot(q, r); break;
            case "yield": Yield((uint)I(q, "pid"), r); break;
            case "click": Glide(I(q, "x"), I(q, "y")); Click(S(q, "button", "left"), I(q, "count", 1)); break;
            case "move": Glide(I(q, "x"), I(q, "y")); break;
            case "drag":
                Glide(I(q, "x"), I(q, "y"));
                Mouse(0x0002, 0); Thread.Sleep(90);
                Glide(I(q, "x2"), I(q, "y2")); Thread.Sleep(90);
                Mouse(0x0004, 0);
                break;
            case "scroll":
                Glide(I(q, "x"), I(q, "y"));
                int n = I(q, "amount", 3); string dir = S(q, "direction", "down");
                bool horizontal = dir == "left" || dir == "right";
                int step = (dir == "up" || dir == "right") ? 120 : -120;
                for (int i = 0; i < n; i++) { Mouse(horizontal ? 0x1000u : 0x0800u, step); Thread.Sleep(25); }
                break;
            case "type": TypeText(S(q, "text", "")); break;
            case "keys": Press(S(q, "keys", "")); break;
            default: throw new Exception("Unknown operation " + op);
        }
    }

    static void Describe(IntPtr h, Dictionary<string, object> r)
    {
        uint pid; GetWindowThreadProcessId(h, out pid);
        var t = new StringBuilder(300); GetWindowText(h, t, 300);
        string name = "";
        try { name = Process.GetProcessById((int)pid).ProcessName; } catch { }
        r["pid"] = (long)pid; r["title"] = t.ToString(); r["process"] = name;
    }

    // If Juno's own window has the keyboard, hand it back to the app behind it.
    static void Yield(uint pid, Dictionary<string, object> r)
    {
        uint current; GetWindowThreadProcessId(GetForegroundWindow(), out current);
        if (current == pid)
        {
            IntPtr target = IntPtr.Zero;
            EnumWindows(delegate(IntPtr h, IntPtr l)
            {
                uint owner; GetWindowThreadProcessId(h, out owner);
                int cloaked; DwmGetWindowAttribute(h, 14, out cloaked, 4);
                var t = new StringBuilder(8); GetWindowText(h, t, 8);
                if (owner == pid || !IsWindowVisible(h) || IsIconic(h) || cloaked != 0 || t.Length == 0) return true;
                target = h; return false;
            }, IntPtr.Zero);
            if (target != IntPtr.Zero) { SetForegroundWindow(target); Thread.Sleep(120); }
        }
        Describe(GetForegroundWindow(), r);
    }

    static void Shot(Dictionary<string, object> q, Dictionary<string, object> r)
    {
        int sw = GetSystemMetrics(0), sh = GetSystemMetrics(1);
        int x = Math.Max(0, I(q, "x", 0)), y = Math.Max(0, I(q, "y", 0));
        int w = Math.Min(sw - x, I(q, "w", sw)), h = Math.Min(sh - y, I(q, "h", sh));
        if (w < 1 || h < 1) throw new Exception("That region is off screen.");
        double k = Math.Min(1.0, I(q, "max", 1280) / (double)Math.Max(w, h));
        int ow = Math.Max(1, (int)Math.Round(w * k)), oh = Math.Max(1, (int)Math.Round(h * k));
        using (var full = new Bitmap(w, h, PixelFormat.Format24bppRgb))
        {
            using (var g = Graphics.FromImage(full)) g.CopyFromScreen(x, y, 0, 0, new Size(w, h));
            using (var small = new Bitmap(ow, oh, PixelFormat.Format24bppRgb))
            {
                using (var g = Graphics.FromImage(small))
                {
                    g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    g.DrawImage(full, 0, 0, ow, oh);
                }
                using (var m = new MemoryStream())
                {
                    ImageCodecInfo jpeg = null;
                    foreach (var c in ImageCodecInfo.GetImageEncoders()) if (c.MimeType == "image/jpeg") jpeg = c;
                    var ep = new EncoderParameters(1);
                    ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 82L);
                    small.Save(m, jpeg, ep);
                    r["data"] = Convert.ToBase64String(m.ToArray());
                }
            }
        }
        r["width"] = ow; r["height"] = oh;
    }

    static void Send(INPUT i)
    {
        if (SendInput(1, new[] { i }, Marshal.SizeOf(typeof(INPUT))) != 1)
            throw new Exception("Windows blocked the input. The window in front may be running as administrator.");
    }

    static void Mouse(uint flags, int data)
    {
        var i = new INPUT(); i.type = 0; i.u.mi.dwFlags = flags; i.u.mi.mouseData = unchecked((uint)data);
        Send(i);
    }

    // Visible, short pointer travel so the person can follow what is happening.
    static void Glide(int x, int y)
    {
        POINT a; GetCursorPos(out a);
        int steps = glide;
        for (int i = 1; i <= steps; i++)
        {
            double t = i / (double)steps, e = t * t * (3 - 2 * t);
            SetCursorPos((int)Math.Round(a.X + (x - a.X) * e), (int)Math.Round(a.Y + (y - a.Y) * e));
            Thread.Sleep(10);
        }
        SetCursorPos(x, y);
        Mouse(0x0001, 0);
        Thread.Sleep(40);
    }

    static void Click(string button, int count)
    {
        uint down = button == "right" ? 0x0008u : button == "middle" ? 0x0020u : 0x0002u;
        for (int i = 0; i < Math.Max(1, Math.Min(3, count)); i++)
        {
            Mouse(down, 0); Thread.Sleep(25); Mouse(down << 1, 0); Thread.Sleep(45);
        }
    }

    static void Key(ushort vk, ushort scan, uint flags)
    {
        var i = new INPUT(); i.type = 1; i.u.ki.wVk = vk; i.u.ki.wScan = scan; i.u.ki.dwFlags = flags;
        Send(i);
    }

    static void TypeText(string text)
    {
        foreach (char c in text.Replace("\r\n", "\n"))
        {
            if (c == '\n') { Key(0x0D, 0, 0); Key(0x0D, 0, 2); }
            else if (c == '\t') { Key(0x09, 0, 0); Key(0x09, 0, 2); }
            else { Key(0, c, 4); Key(0, c, 4 | 2); }
            Thread.Sleep(6);
        }
    }

    static bool Extended(ushort v) { return (v >= 0x21 && v <= 0x28) || v == 0x2D || v == 0x2E || v == 0x5B || v == 0x5D; }

    static void Press(string combo)
    {
        var codes = new List<ushort>();
        foreach (var raw in combo.Split('+'))
        {
            string k = raw.Trim(); ushort v; int f;
            if (Keys.TryGetValue(k, out v)) codes.Add(v);
            else if (k.Length == 1 && char.IsLetterOrDigit(k[0]) && k[0] < 128) codes.Add((ushort)char.ToUpperInvariant(k[0]));
            else if (k.Length > 1 && (k[0] == 'f' || k[0] == 'F') && int.TryParse(k.Substring(1), out f) && f >= 1 && f <= 24) codes.Add((ushort)(0x6F + f));
            else throw new Exception("Unknown key: " + k);
        }
        int pressed = 0;
        try
        {
            foreach (var v in codes) { Key(v, 0, Extended(v) ? 1u : 0u); pressed++; Thread.Sleep(20); }
        }
        finally
        {
            for (int i = pressed - 1; i >= 0; i--) Key(codes[i], 0, 2u | (Extended(codes[i]) ? 1u : 0u));
        }
    }
}
