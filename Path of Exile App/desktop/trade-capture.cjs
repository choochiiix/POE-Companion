const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
const path = require('node:path');

function parseHotkey(value) {
  if (typeof value !== 'string' || value === 'Ctrl+C') throw new TypeError('Invalid trade hotkey');
  const parts = value.split('+');
  const key = parts.pop();
  const modifiers = ['Ctrl', 'Alt', 'Shift'];
  if (!/^[A-Z0-9]$/.test(key ?? '') || !parts.length ||
      parts.some((part, i) => !modifiers.includes(part) ||
        (i > 0 && modifiers.indexOf(part) <= modifiers.indexOf(parts[i - 1]))))
    throw new TypeError('Invalid trade hotkey');
  return { modifiers: parts.reduce((bits, part) => bits | ({ Ctrl: 2, Alt: 1, Shift: 4 })[part], 0),
    key: key.charCodeAt(0) };
}

// Windows PowerShell supplies the .NET compiler and Win32 interop without a native dependency.
// Some clients leave the clipboard owner unset. Reject any other owner and stale sequences.
function helperScript({ modifiers, key }) {
  return String.raw`$ErrorActionPreference = 'Stop'
try {
Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class CompanionCapture {
  delegate void WinEvent(IntPtr hook, uint ev, IntPtr hwnd, int obj, int child, uint thread, uint time);
  static WinEvent watcher;
  static IntPtr hook;
  static uint loopThread, mods, vk;
  static bool registered;
  static int hotPid;
  static volatile int hotTick;
  static readonly object outputLock = new object();
  const int WM_HOTKEY = 0x0312, WM_QUIT = 0x0012;
  [StructLayout(LayoutKind.Sequential)] struct POINT { public int x, y; }
  [StructLayout(LayoutKind.Sequential)] struct MSG {
    public IntPtr hwnd; public uint message; public UIntPtr wParam; public IntPtr lParam;
    public uint time; public POINT pt; public uint extra;
  }
  [StructLayout(LayoutKind.Sequential)] struct KEY {
    public ushort vk, scan; public uint flags, time; public UIntPtr extra;
  }
  [StructLayout(LayoutKind.Sequential)] struct MOUSE {
    public int x, y; public uint data, flags, time; public UIntPtr extra;
  }
  [StructLayout(LayoutKind.Sequential)] struct HARD { public uint msg; public ushort lo, hi; }
  [StructLayout(LayoutKind.Explicit)] struct UNION {
    [FieldOffset(0)] public KEY key; [FieldOffset(0)] public MOUSE mouse; [FieldOffset(0)] public HARD hard;
  }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public UNION data; }
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd, StringBuilder text, int max);
  [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint min, uint max, IntPtr module, WinEvent cb, uint pid, uint thread, uint flags);
  [DllImport("user32.dll")] static extern bool UnhookWinEvent(IntPtr hook);
  [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr hwnd, int id, uint modifiers, uint key);
  [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr hwnd, int id);
  [DllImport("user32.dll")] static extern int GetMessage(out MSG msg, IntPtr hwnd, uint min, uint max);
  [DllImport("user32.dll")] static extern bool PeekMessage(out MSG msg, IntPtr hwnd, uint min, uint max, uint remove);
  [DllImport("user32.dll")] static extern bool PostThreadMessage(uint thread, uint msg, UIntPtr w, IntPtr l);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  [DllImport("user32.dll")] static extern uint SendInput(uint count, INPUT[] input, int size);
  [DllImport("user32.dll")] static extern uint GetClipboardSequenceNumber();
  [DllImport("user32.dll")] static extern IntPtr GetClipboardOwner();
  [DllImport("user32.dll")] static extern bool OpenClipboard(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool CloseClipboard();
  [DllImport("user32.dll")] static extern IntPtr GetClipboardData(uint format);
  [DllImport("kernel32.dll")] static extern IntPtr GlobalLock(IntPtr mem);
  [DllImport("kernel32.dll")] static extern bool GlobalUnlock(IntPtr mem);
  [DllImport("kernel32.dll")] static extern UIntPtr GlobalSize(IntPtr mem);

  static void Emit(string line) { lock(outputLock) { Console.WriteLine(line); Console.Out.Flush(); } }
  static int WindowPid(IntPtr hwnd) {
    uint pid; if (hwnd == IntPtr.Zero || GetWindowThreadProcessId(hwnd, out pid) == 0) return 0;
    return unchecked((int)pid);
  }
  static int GamePid() {
    try {
      IntPtr hwnd = GetForegroundWindow();
      StringBuilder title = new StringBuilder(512);
      if (GetWindowText(hwnd, title, title.Capacity) == 0 ||
          !title.ToString().StartsWith("Path of Exile 2", StringComparison.OrdinalIgnoreCase)) return 0;
      int pid = WindowPid(hwnd); if (pid <= 0) return 0;
      using (Process p = Process.GetProcessById(pid)) {
        switch (p.ProcessName.ToLowerInvariant()) {
          case "pathofexile": case "pathofexile_x64": case "pathofexile_x64steam":
          case "pathofexilesteam": case "pathofexile2": case "pathofexile2_x64":
          case "pathofexile2steam": case "pathofexile2_x64steam": return pid;
          default: return 0;
        }
      }
    } catch { return 0; }
  }
  static void Update() {
    if (registered) { UnregisterHotKey(IntPtr.Zero, 1); registered = false; }
    if (GamePid() != 0) {
      registered = RegisterHotKey(IntPtr.Zero, 1, mods | 0x4000, vk);
      if (!registered) Emit("ERROR");
    }
  }
  static INPUT Key(ushort key, bool up) {
    INPUT input = new INPUT(); input.type = 1;
    input.data.key.vk = key; input.data.key.flags = up ? 2u : 0u; return input;
  }
  static bool KeysUp() {
    int[] keys = { 0x10, 0x11, 0x12, (int)vk, 0x5B, 0x5C };
    foreach (int key in keys) if ((GetAsyncKeyState(key) & 0x8000) != 0) return false;
    return true;
  }
  static string Capture() {
    int pid = Interlocked.Exchange(ref hotPid, 0);
    if (pid == 0 || unchecked((uint)(Environment.TickCount - hotTick)) > 5000 || GamePid() != pid) return "INACTIVE";
    Stopwatch timer = Stopwatch.StartNew();
    while (!KeysUp() && timer.ElapsedMilliseconds < 1000) {
      if (GamePid() != pid) return "INACTIVE";
      Thread.Sleep(10);
    }
    if (!KeysUp()) return "FAILED";
    uint before = GetClipboardSequenceNumber();
    if (before == 0 || GamePid() != pid) return "INACTIVE";
    INPUT[] keys = { Key(0x11, false), Key(0x43, false), Key(0x43, true), Key(0x11, true) };
    if (SendInput(4, keys, Marshal.SizeOf(typeof(INPUT))) != 4) {
      INPUT[] release = { Key(0x43, true), Key(0x11, true) };
      SendInput(2, release, Marshal.SizeOf(typeof(INPUT))); return "FAILED";
    }
    timer.Restart();
    while (timer.ElapsedMilliseconds < 1500) {
      if (GamePid() != pid) return "INACTIVE";
      uint seq = GetClipboardSequenceNumber();
      int owner = WindowPid(GetClipboardOwner());
      if (seq != 0 && seq != before && (owner == pid || owner == 0) && OpenClipboard(IntPtr.Zero)) {
        try {
          owner = WindowPid(GetClipboardOwner());
          if (GetClipboardSequenceNumber() != seq || (owner != pid && owner != 0)) continue;
          IntPtr data = GetClipboardData(13); if (data == IntPtr.Zero) return "FAILED";
          ulong size = GlobalSize(data).ToUInt64(); if (size < 2 || size > 128000) return "FAILED";
          IntPtr ptr = GlobalLock(data); if (ptr == IntPtr.Zero) return "FAILED";
          string text;
          try { text = Marshal.PtrToStringUni(ptr, (int)(size / 2)); }
          finally { GlobalUnlock(data); }
          int end = text.IndexOf('\0'); if (end < 0) return "FAILED";
          text = text.Substring(0, end);
          if (text.Length > 16000 || GamePid() != pid ||
              !(text.StartsWith("Item Class: ", StringComparison.Ordinal) || text.StartsWith("Rarity: ", StringComparison.Ordinal))) return "FAILED";
          return "OK " + Convert.ToBase64String(Encoding.UTF8.GetBytes(text));
        } finally { CloseClipboard(); }
      }
      Thread.Sleep(10);
    }
    return "FAILED";
  }
  static void Commands() {
    string line;
    while ((line = Console.ReadLine()) != null) {
      if (line == "STOP") break;
      string[] parts = line.Split(' ');
      if (parts.Length != 2 || parts[0] != "CAPTURE") continue;
      int id; if (!Int32.TryParse(parts[1], out id) || id <= 0) continue;
      string result; try { result = Capture(); } catch { result = "FAILED"; }
      Emit("RESULT " + id + " " + result);
    }
    PostThreadMessage(loopThread, WM_QUIT, UIntPtr.Zero, IntPtr.Zero);
  }
  public static void Run(uint modifiers, uint key) {
    mods = modifiers; vk = key; loopThread = GetCurrentThreadId();
    MSG msg; PeekMessage(out msg, IntPtr.Zero, 0, 0, 0);
    watcher = delegate(IntPtr h, uint e, IntPtr w, int o, int c, uint t, uint ms) { Update(); };
    hook = SetWinEventHook(3, 3, IntPtr.Zero, watcher, 0, 0, 0);
    if (hook == IntPtr.Zero) throw new Exception();
    try {
      Update();
      Thread reader = new Thread(Commands); reader.IsBackground = true; reader.Start();
      Emit("READY");
      while (GetMessage(out msg, IntPtr.Zero, 0, 0) > 0) {
        if (msg.message == WM_HOTKEY && msg.wParam.ToUInt64() == 1) {
          int pid = GamePid();
          if (registered && pid != 0) { hotTick = Environment.TickCount; Interlocked.Exchange(ref hotPid, pid); Emit("HOTKEY"); }
        }
      }
    } finally {
      if (registered) UnregisterHotKey(IntPtr.Zero, 1);
      UnhookWinEvent(hook); GC.KeepAlive(watcher);
    }
  }
}
'@
[CompanionCapture]::Run(${modifiers}, ${key})
} catch { [Console]::WriteLine('FATAL'); exit 1 }
`;
}

function createTradeCapture({ hotkey = 'Ctrl+D', onHotkey, onError } = {},
  { platform = process.platform, spawnImpl = spawn } = {}) {
  const parsed = parseHotkey(hotkey);
  let child;
  let disposed = false;
  let settled = false;
  let readyResolve;
  let pending;
  let counter = 0;
  let startupTimer;
  const readyPromise = new Promise((resolve) => { readyResolve = resolve; });
  const report = (message) => { try { onError?.(message); } catch {} };
  function finishReady(value) {
    if (settled) return;
    settled = true;
    clearTimeout(startupTimer);
    readyResolve(value);
  }
  function finishCapture(result) {
    if (!pending) return;
    const current = pending;
    pending = undefined;
    clearTimeout(current.timer);
    current.resolve(result);
  }
  function stop() {
    if (disposed) return;
    disposed = true;
    finishReady(false);
    finishCapture({ status: 'failed' });
    if (child && !child.killed) {
      try { child.stdin.end('STOP\n'); } catch {}
      const timer = setTimeout(() => { try { child.kill(); } catch {} }, 500);
      timer.unref?.();
    }
  }
  function failed() {
    if (disposed) return;
    report('The Windows trade capture helper is unavailable.');
    stop();
  }

  if (platform !== 'win32') {
    finishReady(false);
  } else {
    try {
      const exe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      const encoded = Buffer.from(helperScript(parsed), 'utf16le').toString('base64');
      child = spawnImpl(exe, ['-NoLogo', '-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded],
        { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
      startupTimer = setTimeout(failed, 15000);
      startupTimer.unref?.();
      child.once('error', failed);
      child.once('exit', failed);
      child.stdin.on('error', failed);
      child.stderr.resume();
      const lines = createInterface({ input: child.stdout });
      lines.on('line', (line) => {
        if (disposed) return;
        if (line === 'READY') { finishReady(true); return; }
        if (line === 'FATAL') { failed(); return; }
        if (line === 'ERROR') { report('The trade hotkey is unavailable in the game.'); return; }
        if (line === 'HOTKEY') {
          try { Promise.resolve(onHotkey?.()).catch(() => report('Trade capture could not be started.')); }
          catch { report('Trade capture could not be started.'); }
          return;
        }
        const match = /^RESULT (\d+) (INACTIVE|FAILED|OK(?: ([A-Za-z0-9+/=]*))?)$/.exec(line);
        if (!match || !pending || Number(match[1]) !== pending.id) return;
        if (match[2] === 'INACTIVE') finishCapture({ status: 'inactive' });
        else if (match[2] === 'FAILED') finishCapture({ status: 'failed' });
        else {
          const text = Buffer.from(match[3] ?? '', 'base64').toString('utf8');
          finishCapture(text.length <= 16000 ? { status: 'ok', text } : { status: 'failed' });
        }
      });
    } catch { failed(); }
  }

  async function capture() {
    if (!(await readyPromise) || disposed || pending) return { status: 'failed' };
    return new Promise((resolve) => {
      const id = ++counter;
      const timer = setTimeout(() => { finishCapture({ status: 'failed' }); failed(); }, 5000);
      timer.unref?.();
      pending = { id, resolve, timer };
      try { child.stdin.write(`CAPTURE ${id}\n`); } catch { failed(); }
    });
  }
  return { ready: () => readyPromise, capture, dispose: stop };
}

module.exports = { createTradeCapture, parseHotkey, helperScript };
