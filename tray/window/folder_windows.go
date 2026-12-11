//go:build windows

package window

import (
	"errors"
	"sync"
	"unsafe"

	"golang.org/x/sys/windows"

	"github.com/troy-johnson/tarkov-savior-guide/tray/com"
)

var (
	shell32                      = windows.NewLazySystemDLL("shell32.dll")
	pSHCreateItemFromParsingName = shell32.NewProc("SHCreateItemFromParsingName")
	clsidFileOpenDialog          = windows.GUID{Data1: 0xDC1C5A9C, Data2: 0xE88A, Data3: 0x4DDE, Data4: [8]byte{0xA5, 0xA1, 0x60, 0xF8, 0x2A, 0x20, 0xAE, 0xF7}}
	iidFileOpenDialog            = windows.GUID{Data1: 0xD57C7288, Data2: 0xD4AD, Data3: 0x4768, Data4: [8]byte{0xBE, 0x02, 0x9D, 0x96, 0x95, 0x32, 0xD9, 0x60}}
	iidShellItem                 = windows.GUID{Data1: 0x43826D1E, Data2: 0xE718, Data3: 0x42EE, Data4: [8]byte{0xBC, 0x55, 0xA1, 0xE2, 0x61, 0xC3, 0x7B, 0xFE}}
	dialogBusy                   sync.Mutex
	errDialogOpen                = errors.New("a folder dialog is already open")
)

const (
	errorCancelled     = 0x800704C7 // HRESULT_FROM_WIN32(ERROR_CANCELLED)
	fosNoChangeDir     = 0x8
	fosPickFolders     = 0x20
	fosForceFileSystem = 0x40
	fosPathMustExist   = 0x800
	sigdnFileSysPath   = 0x80058000

	// Method numbers in the COM method tables.
	mShow           = 3
	mSetOptions     = 9
	mGetOptions     = 10
	mSetFolder      = 12
	mSetTitle       = 17
	mGetResult      = 20
	mGetDisplayName = 5 // IShellItem
)

// PickFolder shows the Windows folder dialog (IFileOpenDialog) in front of the settings window. It
// returns "" when the user cancels.
func (w *Window) PickFolder(title, start string) (string, error) {
	if !dialogBusy.TryLock() {
		return "", errDialogOpen
	}
	defer dialogBusy.Unlock()
	owner := w.HWND()
	var dir string
	err := com.OnThread(func() (err error) {
		dir, err = pickFolder(owner, title, start)
		return err
	})
	return dir, err
}

func pickFolder(owner uintptr, title, start string) (string, error) {
	dlg, err := com.Create(&clsidFileOpenDialog, &iidFileOpenDialog)
	if err != nil {
		return "", err
	}
	defer dlg.Release()
	var opts uint32
	dlg.Call(mGetOptions, uintptr(unsafe.Pointer(&opts)))
	dlg.Call(mSetOptions, uintptr(opts|fosPickFolders|fosForceFileSystem|fosPathMustExist|fosNoChangeDir))
	if t := com.String(title); t != nil {
		dlg.Call(mSetTitle, uintptr(unsafe.Pointer(t)))
	}
	if p := com.String(start); p != nil && start != "" {
		var item *com.Object
		hr, _, _ := pSHCreateItemFromParsingName.Call(uintptr(unsafe.Pointer(p)), 0, uintptr(unsafe.Pointer(&iidShellItem)), uintptr(unsafe.Pointer(&item)))
		if !com.Failed(hr) && item != nil {
			dlg.Call(mSetFolder, uintptr(unsafe.Pointer(item)))
			item.Release()
		}
	}
	hr := dlg.Call(mShow, owner)
	if uint32(hr) == errorCancelled {
		return "", nil
	}
	if com.Failed(hr) {
		return "", com.Error(hr)
	}
	var item *com.Object
	if hr := dlg.Call(mGetResult, uintptr(unsafe.Pointer(&item))); com.Failed(hr) || item == nil {
		return "", com.Error(hr)
	}
	defer item.Release()
	var name *uint16
	if hr := item.Call(mGetDisplayName, sigdnFileSysPath, uintptr(unsafe.Pointer(&name))); com.Failed(hr) || name == nil {
		return "", com.Error(hr)
	}
	defer windows.CoTaskMemFree(unsafe.Pointer(name))
	return windows.UTF16PtrToString(name), nil
}
