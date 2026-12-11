//go:build windows

package main

import (
	"io"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"fyne.io/systray"
	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"

	"github.com/troy-johnson/tarkov-savior-guide/tray/app"
	"github.com/troy-johnson/tarkov-savior-guide/tray/icon"
)

const (
	title   = "Exfil"
	runKey  = `Software\Microsoft\Windows\CurrentVersion\Run`
	exeName = "exfil-tray.exe"
)

// prepare makes sure only one copy runs, and offers to install the app to %LocalAppData%\Programs\Exfil.
// It returns false when this process should stop.
func prepare() bool {
	name, _ := windows.UTF16PtrFromString(`Local\ExfilTray`)
	mutex, err := windows.CreateMutex(nil, false, name)
	if err == windows.ERROR_ALREADY_EXISTS {
		message("Exfil is already running. Find its icon in the tray (next to the clock).\n\nTo update Exfil, quit it from the tray icon first.", windows.MB_ICONINFORMATION)
		return false
	}
	self, err := os.Executable()
	if err != nil {
		return true
	}
	target := installPath()
	if target == "" || strings.EqualFold(filepath.Clean(self), filepath.Clean(target)) {
		return true
	}
	answer := message("Install Exfil to\n"+filepath.Dir(target)+"\nand start it from there?\n\nYes: install (or update) and start.\nNo: run from this folder this time.", windows.MB_YESNO|windows.MB_ICONQUESTION)
	if answer != 6 { // IDYES
		return true
	}
	if err := copyFile(self, target); err != nil {
		message("Exfil could not install itself: "+err.Error()+"\n\nIt runs from this folder this time.", windows.MB_ICONWARNING)
		return true
	}
	// The installed copy must not see this process's mutex as a running app.
	windows.CloseHandle(mutex)
	cmd := exec.Command(target)
	cmd.Dir = filepath.Dir(target)
	if err := cmd.Start(); err != nil {
		message("Exfil was installed but could not start: "+err.Error(), windows.MB_ICONWARNING)
	}
	return false
}

func installPath() string {
	base := os.Getenv("LOCALAPPDATA")
	if base == "" {
		return ""
	}
	return filepath.Join(base, "Programs", "Exfil", exeName)
}

func copyFile(from, to string) error {
	if err := os.MkdirAll(filepath.Dir(to), 0o755); err != nil {
		return err
	}
	in, err := os.Open(from)
	if err != nil {
		return err
	}
	defer in.Close()
	tmp := to + ".new"
	out, err := os.Create(tmp)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		return err
	}
	if err := out.Close(); err != nil {
		return err
	}
	return os.Rename(tmp, to)
}

func message(text string, flags uint32) int32 {
	t, _ := windows.UTF16PtrFromString(text)
	c, _ := windows.UTF16PtrFromString(title)
	r, _ := windows.MessageBox(0, t, c, flags)
	return r
}

func fatal(msg string) {
	message(msg, windows.MB_ICONERROR)
	os.Exit(1)
}

func openURL(u string) {
	verb, _ := windows.UTF16PtrFromString("open")
	file, _ := windows.UTF16PtrFromString(u)
	if err := windows.ShellExecute(0, verb, file, nil, nil, windows.SW_SHOWNORMAL); err != nil {
		log.Printf("open %s: %v", u, err)
	}
}

// setAutostart adds or removes the "Exfil" value in the current user's Run key.
func setAutostart(on bool) error {
	k, _, err := registry.CreateKey(registry.CURRENT_USER, runKey, registry.SET_VALUE|registry.QUERY_VALUE)
	if err != nil {
		return err
	}
	defer k.Close()
	if !on {
		if err := k.DeleteValue(title); err != nil && err != registry.ErrNotExist {
			return err
		}
		return nil
	}
	self, err := os.Executable()
	if err != nil {
		return err
	}
	return k.SetStringValue(title, `"`+self+`"`)
}

func runUI(a *app.App, srv *app.Server, stop func()) {
	active := icon.ICO(icon.Draw(16, icon.Active), icon.Draw(32, icon.Active))
	paused := icon.ICO(icon.Draw(16, icon.Paused), icon.Draw(32, icon.Paused))
	systray.Run(func() {
		systray.SetIcon(active)
		systray.SetTooltip(title)
		status := systray.AddMenuItem("Status", "Show the status page")
		settings := systray.AddMenuItem("Open settings", "Open the settings page in your browser")
		site := systray.AddMenuItem("Open Exfil", "Open the Exfil site")
		systray.AddSeparator()
		pause := systray.AddMenuItemCheckbox("Pause", "Read and send nothing", a.Config().Paused)
		quit := systray.AddMenuItem("Quit", "Quit Exfil")

		update := func() {
			s := a.Summary()
			status.SetTitle("Status: " + s)
			systray.SetTooltip(title + ": " + s)
			if a.Config().Paused {
				systray.SetIcon(paused)
				pause.Check()
			} else {
				systray.SetIcon(active)
				pause.Uncheck()
			}
		}
		update()
		go func() {
			tick := time.NewTicker(2 * time.Second)
			defer tick.Stop()
			last := ""
			for {
				select {
				case <-tick.C:
					if s := a.Summary(); s != last {
						last = s
						update()
					}
				case <-status.ClickedCh:
					openURL(srv.URL("/status"))
				case <-settings.ClickedCh:
					openURL(srv.URL("/"))
				case <-site.ClickedCh:
					openURL(app.SiteURL)
				case <-pause.ClickedCh:
					a.TogglePause()
					update()
				case <-quit.ClickedCh:
					systray.Quit()
					return
				}
			}
		}()
	}, stop)
}
