//go:build windows

package window

import (
	"log"
	"runtime"
	"sync"
	"syscall"
	"unsafe"

	"github.com/wailsapp/go-webview2/pkg/edge"
	"github.com/wailsapp/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
)

const (
	title     = "Exfil"
	className = "ExfilWindow"
	// Size at 100 % screen scale.
	width, height = 760, 880

	wmApp         = 0x8000
	wmNavigate    = wmApp + 1
	wmClose       = 0x0010
	wmDestroy     = 0x0002
	wmSize        = 0x0005
	wmMove        = 0x0003
	wmActivate    = 0x0006
	wmDpiChanged  = 0x02E0
	wsOverlapped  = 0x00CF0000 // WS_OVERLAPPEDWINDOW
	cwUseDefault  = ^uintptr(0x7fffffff)
	swShow        = 5
	swRestore     = 9
	swHide        = 0
	imageIcon     = 1
	smCxIcon      = 11
	smCxSmIcon    = 49
	swpNoZOrder   = 0x0004
	swpNoActivate = 0x0010
	swpNoMove     = 0x0002
)

var (
	user32               = windows.NewLazySystemDLL("user32.dll")
	pRegisterClassExW    = user32.NewProc("RegisterClassExW")
	pCreateWindowExW     = user32.NewProc("CreateWindowExW")
	pDefWindowProcW      = user32.NewProc("DefWindowProcW")
	pDestroyWindow       = user32.NewProc("DestroyWindow")
	pShowWindow          = user32.NewProc("ShowWindow")
	pUpdateWindow        = user32.NewProc("UpdateWindow")
	pSetForegroundWindow = user32.NewProc("SetForegroundWindow")
	pIsIconic            = user32.NewProc("IsIconic")
	pPostMessageW        = user32.NewProc("PostMessageW")
	pPostQuitMessage     = user32.NewProc("PostQuitMessage")
	pGetMessageW         = user32.NewProc("GetMessageW")
	pTranslateMessage    = user32.NewProc("TranslateMessage")
	pDispatchMessageW    = user32.NewProc("DispatchMessageW")
	pLoadImageW          = user32.NewProc("LoadImageW")
	pLoadCursorW         = user32.NewProc("LoadCursorW")
	pGetSystemMetrics    = user32.NewProc("GetSystemMetrics")
	pGetDpiForWindow     = user32.NewProc("GetDpiForWindow")
	pSetWindowPos        = user32.NewProc("SetWindowPos")
	kernel32             = windows.NewLazySystemDLL("kernel32.dll")
	pGetModuleHandleW    = kernel32.NewProc("GetModuleHandleW")
	wndProcCallback      = syscall.NewCallback(wndProc)
	registerOnce         sync.Once
	registerErr          error
)

// Available reports whether the Microsoft Edge WebView2 Runtime is installed.
func Available() bool {
	v, err := webviewloader.GetAvailableCoreWebView2BrowserVersionString("")
	return err == nil && v != ""
}

// Window is the one settings window. Open it from any goroutine.
type Window struct {
	// DataDir is the WebView2 data folder, for example %AppData%\Exfil\WebView2.
	DataDir string
	// Fallback opens a page in the default browser. Open calls it when the window cannot show.
	Fallback func(url string)

	mu       sync.Mutex
	hwnd     uintptr
	starting bool
	pending  string
	broken   bool
}

// The one window that is open now. Only its UI thread uses chromium.
var (
	current  *Window
	chromium *edge.Chromium
)

// Open shows the page in the window. It opens the window, or brings it to the front and goes to the page.
func (w *Window) Open(url string) {
	w.mu.Lock()
	if w.broken {
		w.mu.Unlock()
		w.Fallback(url)
		return
	}
	w.pending = url
	if w.starting {
		w.mu.Unlock() // the new window shows the pending page when it is ready
		return
	}
	if h := w.hwnd; h != 0 {
		w.mu.Unlock()
		pPostMessageW.Call(h, wmNavigate, 0, 0)
		if r, _, _ := pIsIconic.Call(h); r != 0 {
			pShowWindow.Call(h, swRestore)
		}
		pSetForegroundWindow.Call(h)
		return
	}
	w.starting = true
	w.mu.Unlock()
	go w.run()
}

// Broken reports that the window failed to start, so that the pages open in the browser.
func (w *Window) Broken() bool {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.broken
}

// HWND is the window handle, or 0 when the window is not open. Folder dialogs use it as their owner.
func (w *Window) HWND() uintptr {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.hwnd
}

func (w *Window) fail(err error) {
	log.Printf("settings window: %v; the pages open in the browser instead", err)
	w.mu.Lock()
	w.broken, w.hwnd, w.starting = true, 0, false
	current, chromium = nil, nil
	url := w.pending
	w.mu.Unlock()
	if url != "" {
		go w.Fallback(url)
	}
}

// run owns the window: it creates it, shows the page and handles its messages until it closes.
func (w *Window) run() {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	if err := windows.CoInitializeEx(0, windows.COINIT_APARTMENTTHREADED); err != nil {
		w.fail(err)
		return
	}
	defer windows.CoUninitialize()
	registerOnce.Do(register)
	if registerErr != nil {
		w.fail(registerErr)
		return
	}
	cls, _ := windows.UTF16PtrFromString(className)
	ttl, _ := windows.UTF16PtrFromString(title)
	inst, _, _ := pGetModuleHandleW.Call(0)
	hwnd, _, err := pCreateWindowExW.Call(0, uintptr(unsafe.Pointer(cls)), uintptr(unsafe.Pointer(ttl)), wsOverlapped,
		cwUseDefault, cwUseDefault, width, height, 0, 0, inst, 0)
	if hwnd == 0 {
		w.fail(err)
		return
	}
	// The exe is DPI aware (see its manifest): scale the window to the screen.
	if dpi, _, _ := pGetDpiForWindow.Call(hwnd); dpi > 96 {
		pSetWindowPos.Call(hwnd, 0, 0, 0, width*dpi/96, height*dpi/96, swpNoZOrder|swpNoMove|swpNoActivate)
	}

	c := edge.NewChromium()
	c.DataPath = w.DataDir
	c.SetErrorCallback(func(err error) {
		// The library ends the process after this call. Hide the window, use the browser, and keep this
		// thread waiting so that the tray app keeps running.
		pShowWindow.Call(hwnd, swHide)
		w.fail(err)
		select {}
	})
	w.mu.Lock()
	current, chromium = w, c
	w.mu.Unlock()

	pShowWindow.Call(hwnd, swShow)
	pUpdateWindow.Call(hwnd)
	pSetForegroundWindow.Call(hwnd)
	c.Embed(hwnd)
	w.mu.Lock()
	w.hwnd, w.starting = hwnd, false
	w.mu.Unlock()
	if s, err := c.GetSettings(); err == nil {
		s.PutAreDevToolsEnabled(false)
		s.PutIsStatusBarEnabled(false)
		s.PutAreDefaultContextMenusEnabled(false)
		s.PutIsWebMessageEnabled(false)
		s.PutAreHostObjectsAllowed(false)
	}
	c.Resize()
	navigate()

	var msg struct {
		hwnd    uintptr
		message uint32
		wParam  uintptr
		lParam  uintptr
		time    uint32
		pt      [2]int32
		private uint32
	}
	for {
		r, _, _ := pGetMessageW.Call(uintptr(unsafe.Pointer(&msg)), 0, 0, 0)
		if int32(r) <= 0 {
			break
		}
		pTranslateMessage.Call(uintptr(unsafe.Pointer(&msg)))
		pDispatchMessageW.Call(uintptr(unsafe.Pointer(&msg)))
	}
	w.mu.Lock()
	w.hwnd, w.pending, w.starting = 0, "", false
	current, chromium = nil, nil
	w.mu.Unlock()
}

func register() {
	inst, _, _ := pGetModuleHandleW.Call(0)
	cls, _ := windows.UTF16PtrFromString(className)
	app, _ := windows.UTF16PtrFromString("APP") // the icon in the exe resources (see tray/icon/gen)
	big, _, _ := pGetSystemMetrics.Call(smCxIcon)
	small, _, _ := pGetSystemMetrics.Call(smCxSmIcon)
	iconBig, _, _ := pLoadImageW.Call(inst, uintptr(unsafe.Pointer(app)), imageIcon, big, big, 0)
	iconSmall, _, _ := pLoadImageW.Call(inst, uintptr(unsafe.Pointer(app)), imageIcon, small, small, 0)
	cursor, _, _ := pLoadCursorW.Call(0, 32512) // IDC_ARROW
	wc := struct {
		size       uint32
		style      uint32
		wndProc    uintptr
		clsExtra   int32
		wndExtra   int32
		instance   uintptr
		icon       uintptr
		cursor     uintptr
		background uintptr
		menuName   *uint16
		className  *uint16
		iconSm     uintptr
	}{wndProc: wndProcCallback, instance: inst, icon: iconBig, cursor: cursor, background: 5 + 1, className: cls, iconSm: iconSmall}
	wc.size = uint32(unsafe.Sizeof(wc))
	if r, _, err := pRegisterClassExW.Call(uintptr(unsafe.Pointer(&wc))); r == 0 {
		registerErr = err
	}
}

// navigate goes to the pending page. Call it on the UI thread.
func navigate() {
	w, c := current, chromium
	if w == nil || c == nil {
		return
	}
	w.mu.Lock()
	url := w.pending
	w.pending = ""
	w.mu.Unlock()
	if url != "" {
		c.Navigate(url)
	}
}

func wndProc(hwnd, msg, wParam, lParam uintptr) uintptr {
	c := chromium
	switch msg {
	case wmSize:
		if c != nil {
			c.Resize()
		}
	case wmMove:
		if c != nil {
			c.NotifyParentWindowPositionChanged()
		}
	case wmActivate:
		if c != nil && c.GetController() != nil && wParam&0xffff != 0 {
			c.Focus()
		}
	case wmDpiChanged:
		// The window moved to a screen with another scale. The low word of wParam is the new DPI.
		dpi := wParam & 0xffff
		pSetWindowPos.Call(hwnd, 0, 0, 0, width*dpi/96, height*dpi/96, swpNoZOrder|swpNoMove|swpNoActivate)
		return 0
	case wmNavigate:
		navigate()
		return 0
	case wmClose:
		if c != nil {
			chromium = nil // no more resizing while the window closes
			c.ShuttingDown()
			closeController(c)
		}
		pDestroyWindow.Call(hwnd)
		return 0
	case wmDestroy:
		pPostQuitMessage.Call(0)
		return 0
	}
	r, _, _ := pDefWindowProcW.Call(hwnd, msg, wParam, lParam)
	return r
}

// closeController calls ICoreWebView2Controller::Close, so that the WebView2 processes end when the
// window closes. The library does not wrap that method.
func closeController(c *edge.Chromium) {
	ctl := c.GetController()
	if ctl == nil {
		return
	}
	obj := (*comObject)(unsafe.Pointer(ctl))
	const closeSlot = 3 + 21 // IUnknown, then Close is the 22nd method of ICoreWebView2Controller
	syscall.SyscallN(obj.vtbl[closeSlot], uintptr(unsafe.Pointer(obj)))
}

// comObject is the memory layout of a COM object: a pointer to its method table.
type comObject struct {
	vtbl *[64]uintptr
}
