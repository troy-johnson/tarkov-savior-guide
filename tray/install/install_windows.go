//go:build windows

package install

import (
	"errors"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"

	"github.com/troy-johnson/tarkov-savior-guide/tray/com"
	"github.com/troy-johnson/tarkov-savior-guide/tray/config"
)

var (
	clsidShellLink = windows.GUID{Data1: 0x00021401, Data4: [8]byte{0xC0, 0, 0, 0, 0, 0, 0, 0x46}}
	iidShellLinkW  = windows.GUID{Data1: 0x000214F9, Data4: [8]byte{0xC0, 0, 0, 0, 0, 0, 0, 0x46}}
	iidPersistFile = windows.GUID{Data1: 0x0000010B, Data4: [8]byte{0xC0, 0, 0, 0, 0, 0, 0, 0x46}}
	user32         = windows.NewLazySystemDLL("user32.dll")
	pAllowSetFgWnd = user32.NewProc("AllowSetForegroundWindow")
)

// Method numbers of IShellLinkW and IPersistFile.
const (
	mSetDescription      = 7
	mSetWorkingDirectory = 9
	mSetIconLocation     = 17
	mSetPath             = 20
	mPersistSave         = 6
	asfwAny              = 0xFFFFFFFF
)

// DefaultPaths are the paths for the current user.
func DefaultPaths() (Paths, error) {
	local := os.Getenv("LOCALAPPDATA")
	if local == "" {
		return Paths{}, errors.New("LOCALAPPDATA is not set")
	}
	programs, err := windows.KnownFolderPath(windows.FOLDERID_Programs, 0)
	if err != nil {
		return Paths{}, err
	}
	settings, err := config.Dir()
	if err != nil {
		return Paths{}, err
	}
	return NewPaths(local, programs, settings), nil
}

// CreateShortcut writes the Start Menu shortcut to the installed exe, with the exe's icon.
func CreateShortcut(p Paths) error {
	return com.OnThread(func() error {
		link, err := com.Create(&clsidShellLink, &iidShellLinkW)
		if err != nil {
			return err
		}
		defer link.Release()
		for _, c := range []struct {
			method int
			args   []uintptr
		}{
			{mSetPath, []uintptr{uintptr(unsafe.Pointer(com.String(p.Exe)))}},
			{mSetWorkingDirectory, []uintptr{uintptr(unsafe.Pointer(com.String(p.Dir)))}},
			{mSetDescription, []uintptr{uintptr(unsafe.Pointer(com.String(Description)))}},
			{mSetIconLocation, []uintptr{uintptr(unsafe.Pointer(com.String(p.Exe))), 0}},
		} {
			if hr := link.Call(c.method, c.args...); com.Failed(hr) {
				return com.Error(hr)
			}
		}
		file, err := link.Query(&iidPersistFile)
		if err != nil {
			return err
		}
		defer file.Release()
		if err := os.MkdirAll(filepath.Dir(p.Shortcut), 0o755); err != nil {
			return err
		}
		if hr := file.Call(mPersistSave, uintptr(unsafe.Pointer(com.String(p.Shortcut))), 1); com.Failed(hr) {
			return com.Error(hr)
		}
		return nil
	})
}

// EnsureShortcut writes the shortcut when it is missing.
func EnsureShortcut(p Paths) error {
	if _, err := os.Stat(p.Shortcut); err == nil {
		return nil
	}
	return CreateShortcut(p)
}

// WriteEntry writes the "Apps & features" entry for the current user.
func WriteEntry(p Paths, version string) error {
	k, _, err := registry.CreateKey(registry.CURRENT_USER, UninstallKey, registry.SET_VALUE)
	if err != nil {
		return err
	}
	defer k.Close()
	e := UninstallEntry(p, version, folderKB(p.Dir), time.Now())
	for name, v := range e.Strings {
		if err := k.SetStringValue(name, v); err != nil {
			return err
		}
	}
	for name, v := range e.DWords {
		if err := k.SetDWordValue(name, v); err != nil {
			return err
		}
	}
	return nil
}

func folderKB(dir string) uint32 {
	var n int64
	filepath.WalkDir(dir, func(_ string, d fs.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			if fi, err := d.Info(); err == nil {
				n += fi.Size()
			}
		}
		return nil
	})
	return uint32(n / 1024)
}

// Signal sets a named event of the running copy. It returns false when there is no such event.
func Signal(name string) bool {
	h, err := windows.OpenEvent(windows.EVENT_MODIFY_STATE, false, com.String(name))
	if err != nil {
		return false
	}
	defer windows.CloseHandle(h)
	// Let the running copy bring its window to the front: this process has the user's click.
	pAllowSetFgWnd.Call(asfwAny)
	return windows.SetEvent(h) == nil
}

// Listen makes the ShowEvent and QuitEvent of the running copy and calls the functions when another
// process sets them. Call it once, after the app has its mutex.
func Listen(onShow, onQuit func()) error {
	show, err := windows.CreateEvent(nil, 0, 0, com.String(ShowEvent))
	if err != nil {
		return err
	}
	quit, err := windows.CreateEvent(nil, 0, 0, com.String(QuitEvent))
	if err != nil {
		windows.CloseHandle(show)
		return err
	}
	go func() {
		for {
			i, err := windows.WaitForMultipleObjects([]windows.Handle{show, quit}, false, windows.INFINITE)
			switch {
			case err != nil:
				return
			case i == windows.WAIT_OBJECT_0:
				onShow()
			case i == windows.WAIT_OBJECT_0+1:
				onQuit()
				return
			}
		}
	}()
	return nil
}

// Running reports whether a copy of Exfil runs in this session.
func Running() bool {
	h, err := windows.OpenMutex(windows.SYNCHRONIZE, false, com.String(MutexName))
	if err != nil {
		return false
	}
	windows.CloseHandle(h)
	return true
}

func message(text string, flags uint32) int32 {
	r, _ := windows.MessageBox(0, com.String(text), com.String(AppName), flags)
	return r
}

const idYes = 6

// Uninstall asks the user, quits the running copy, and removes Exfil. It never touches the game's folders.
func Uninstall() {
	p, err := DefaultPaths()
	if err != nil {
		message("Exfil could not find its folders: "+err.Error(), windows.MB_ICONERROR)
		return
	}
	if message("Remove Exfil from this computer?\n\nThis removes the app, its Start Menu shortcut, and "+
		"\"Start with Windows\". It does not change the game or its files.", windows.MB_YESNO|windows.MB_ICONQUESTION) != idYes {
		return
	}
	if Running() {
		Signal(QuitEvent)
		for end := time.Now().Add(15 * time.Second); Running() && time.Now().Before(end); {
			time.Sleep(200 * time.Millisecond)
		}
		if Running() {
			message("Exfil is still running. Quit it from the tray icon (right-click, Quit), then remove it again.", windows.MB_ICONWARNING)
			return
		}
	}
	keep := message("Keep your Exfil settings (squad, player, and folders)?\n\nYes: keep them in "+p.Settings+
		" for a later install.\nNo: delete them.", windows.MB_YESNO|windows.MB_ICONQUESTION) == idYes
	self, _ := os.Executable()
	parent, _ := windows.KnownFolderPath(windows.FOLDERID_RoamingAppData, 0)
	plan, err := Plan(p, os.Getenv("LOCALAPPDATA"), parent, self, keep)
	if err != nil {
		message("Exfil did not remove anything: "+err.Error(), windows.MB_ICONERROR)
		return
	}
	var problems []string
	for _, a := range plan {
		if err := run(a); err != nil {
			problems = append(problems, a.Target+": "+err.Error())
		}
	}
	if len(problems) > 0 {
		text := "Exfil is removed, but some parts were not:\n"
		for _, s := range problems {
			text += "\n" + s
		}
		message(text+"\n\nYou can delete them by hand.", windows.MB_ICONWARNING)
		return
	}
	message("Exfil is removed.", windows.MB_ICONINFORMATION)
}

func run(a Action) error {
	switch a.Kind {
	case "run-value":
		k, err := registry.OpenKey(registry.CURRENT_USER, RunKey, registry.SET_VALUE)
		if err != nil {
			return nil // no Run key: nothing to remove
		}
		defer k.Close()
		if err := k.DeleteValue(AppName); err != nil && !errors.Is(err, registry.ErrNotExist) {
			return err
		}
	case "shortcut":
		if err := os.Remove(a.Target); err != nil && !errors.Is(err, fs.ErrNotExist) {
			return err
		}
	case "uninstall-key":
		if err := registry.DeleteKey(registry.CURRENT_USER, a.Target); err != nil && !errors.Is(err, registry.ErrNotExist) {
			return err
		}
	case "settings", "folder":
		return os.RemoveAll(a.Target)
	case "folder-after-exit":
		system, err := windows.GetSystemDirectory()
		if err != nil {
			return err
		}
		line, err := RemoveLaterCommand(filepath.Join(system, "cmd.exe"), a.Target)
		if err != nil {
			return err
		}
		cmd := exec.Command(filepath.Join(system, "cmd.exe"))
		cmd.Dir = system // not the folder that it deletes
		cmd.SysProcAttr = &syscall.SysProcAttr{CmdLine: line, HideWindow: true, CreationFlags: windows.CREATE_NO_WINDOW}
		return cmd.Start()
	}
	return nil
}
