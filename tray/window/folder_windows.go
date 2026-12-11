//go:build windows

package window

import (
	"errors"
	"fmt"
	"runtime"
	"sync"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	ole32                        = windows.NewLazySystemDLL("ole32.dll")
	pCoCreateInstance            = ole32.NewProc("CoCreateInstance")
	shell32                      = windows.NewLazySystemDLL("shell32.dll")
	pSHCreateItemFromParsingName = shell32.NewProc("SHCreateItemFromParsingName")
	clsidFileOpenDialog          = windows.GUID{Data1: 0xDC1C5A9C, Data2: 0xE88A, Data3: 0x4DDE, Data4: [8]byte{0xA5, 0xA1, 0x60, 0xF8, 0x2A, 0x20, 0xAE, 0xF7}}
	iidFileOpenDialog            = windows.GUID{Data1: 0xD57C7288, Data2: 0xD4AD, Data3: 0x4768, Data4: [8]byte{0xBE, 0x02, 0x9D, 0x96, 0x95, 0x32, 0xD9, 0x60}}
	iidShellItem                 = windows.GUID{Data1: 0x43826D1E, Data2: 0xE718, Data3: 0x42EE, Data4: [8]byte{0xBC, 0x55, 0xA1, 0xE2, 0x61, 0xC3, 0x7B, 0xFE}}
	dialogBusy                   sync.Mutex
	errDialogOpen                = errors.New("a folder dialog is already open")
)

const (
	clsctxInprocServer = 0x1
	errorCancelled     = 0x800704C7 // HRESULT_FROM_WIN32(ERROR_CANCELLED)
	fosNoChangeDir     = 0x8
	fosPickFolders     = 0x20
	fosForceFileSystem = 0x40
	fosPathMustExist   = 0x800
	sigdnFileSysPath   = 0x80058000

	// Method numbers in the COM method tables.
	mRelease        = 2
	mShow           = 3
	mSetOptions     = 9
	mGetOptions     = 10
	mSetFolder      = 12
	mSetTitle       = 17
	mGetResult      = 20
	mGetDisplayName = 5 // IShellItem
)

func (o *comObject) call(method int, args ...uintptr) uintptr {
	r, _, _ := syscall.SyscallN(o.vtbl[method], append([]uintptr{uintptr(unsafe.Pointer(o))}, args...)...)
	return r
}

func (o *comObject) release() { o.call(mRelease) }

func failed(hr uintptr) bool { return int32(hr) < 0 }

func hrError(hr uintptr) error { return fmt.Errorf("error 0x%08X", uint32(hr)) }

// PickFolder shows the Windows folder dialog (IFileOpenDialog) in front of the settings window. It
// returns "" when the user cancels.
func (w *Window) PickFolder(title, start string) (string, error) {
	if !dialogBusy.TryLock() {
		return "", errDialogOpen
	}
	defer dialogBusy.Unlock()
	owner := w.HWND()
	type result struct {
		dir string
		err error
	}
	done := make(chan result, 1)
	go func() {
		runtime.LockOSThread() // COM needs one thread for the whole dialog
		defer runtime.UnlockOSThread()
		dir, err := pickFolder(owner, title, start)
		done <- result{dir, err}
	}()
	r := <-done
	return r.dir, r.err
}

func pickFolder(owner uintptr, title, start string) (string, error) {
	if err := windows.CoInitializeEx(0, windows.COINIT_APARTMENTTHREADED); err != nil {
		return "", err
	}
	defer windows.CoUninitialize()
	var dlg *comObject
	hr, _, _ := pCoCreateInstance.Call(uintptr(unsafe.Pointer(&clsidFileOpenDialog)), 0, clsctxInprocServer,
		uintptr(unsafe.Pointer(&iidFileOpenDialog)), uintptr(unsafe.Pointer(&dlg)))
	if failed(hr) || dlg == nil {
		return "", hrError(hr)
	}
	defer dlg.release()
	var opts uint32
	dlg.call(mGetOptions, uintptr(unsafe.Pointer(&opts)))
	dlg.call(mSetOptions, uintptr(opts|fosPickFolders|fosForceFileSystem|fosPathMustExist|fosNoChangeDir))
	if t, err := windows.UTF16PtrFromString(title); err == nil {
		dlg.call(mSetTitle, uintptr(unsafe.Pointer(t)))
	}
	if p, err := windows.UTF16PtrFromString(start); err == nil && start != "" {
		var item *comObject
		hr, _, _ := pSHCreateItemFromParsingName.Call(uintptr(unsafe.Pointer(p)), 0, uintptr(unsafe.Pointer(&iidShellItem)), uintptr(unsafe.Pointer(&item)))
		if !failed(hr) && item != nil {
			dlg.call(mSetFolder, uintptr(unsafe.Pointer(item)))
			item.release()
		}
	}
	hr = dlg.call(mShow, owner)
	if uint32(hr) == errorCancelled {
		return "", nil
	}
	if failed(hr) {
		return "", hrError(hr)
	}
	var item *comObject
	if hr := dlg.call(mGetResult, uintptr(unsafe.Pointer(&item))); failed(hr) || item == nil {
		return "", hrError(hr)
	}
	defer item.release()
	var name *uint16
	if hr := item.call(mGetDisplayName, sigdnFileSysPath, uintptr(unsafe.Pointer(&name))); failed(hr) || name == nil {
		return "", hrError(hr)
	}
	defer windows.CoTaskMemFree(unsafe.Pointer(name))
	return windows.UTF16PtrToString(name), nil
}
