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
	"github.com/troy-johnson/tarkov-savior-guide/tray/com"
	"github.com/troy-johnson/tarkov-savior-guide/tray/icon"
	"github.com/troy-johnson/tarkov-savior-guide/tray/install"
	"github.com/troy-johnson/tarkov-savior-guide/tray/update"
	"github.com/troy-johnson/tarkov-savior-guide/tray/window"
)

const title = install.AppName

// prepare makes sure only one copy runs, and offers to install the app to %LocalAppData%\Programs\Exfil.
// It returns false when this process should stop.
func prepare() bool {
	self, _ := os.Executable()
	paths, pathErr := install.DefaultPaths()
	installed := pathErr == nil && samePath(self, paths.Exe)
	mutex, err := windows.CreateMutex(nil, false, com.String(install.MutexName))
	if installed && len(os.Args) == 2 && os.Args[1] == "--after-update" {
		// The previous version quits only after it starts this process successfully.
		for i := 0; i < 100 && err == windows.ERROR_ALREADY_EXISTS; i++ {
			if mutex != 0 {
				windows.CloseHandle(mutex)
			}
			time.Sleep(100 * time.Millisecond)
			mutex, err = windows.CreateMutex(nil, false, com.String(install.MutexName))
		}
	}
	if err == windows.ERROR_ALREADY_EXISTS {
		// A second start of the installed app (Start Menu, the exe): the running copy opens its window.
		if installed && install.Signal(install.ShowEvent) {
			return false
		}
		message("Exfil is already running. Find its icon in the tray (next to the clock).\n\nTo update Exfil, quit it from the tray icon first.", windows.MB_ICONINFORMATION)
		return false
	}
	if pathErr != nil || self == "" {
		return true
	}
	if installed {
		_ = os.Remove(paths.Exe + ".previous")
		// Repair the shortcut and keep the "Apps & features" entry up to date.
		if err := install.EnsureShortcut(paths); err != nil {
			log.Printf("start menu shortcut: %v", err)
		}
		if err := install.WriteEntry(paths, version); err != nil {
			log.Printf("apps & features entry: %v", err)
		}
		return true
	}
	answer := message("Install Exfil to\n"+paths.Dir+"\nand start it from there?\n\nYes: install (or update), add Exfil to the Start Menu, and start.\nNo: run from this folder this time.", windows.MB_YESNO|windows.MB_ICONQUESTION)
	if answer != 6 { // IDYES
		return true
	}
	if err := copyFile(self, paths.Exe); err != nil {
		message("Exfil could not install itself: "+err.Error()+"\n\nIt runs from this folder this time.", windows.MB_ICONWARNING)
		return true
	}
	if err := install.CreateShortcut(paths); err != nil {
		log.Printf("start menu shortcut: %v", err)
	}
	if err := install.WriteEntry(paths, version); err != nil {
		log.Printf("apps & features entry: %v", err)
	}
	// The installed copy must not see this process's mutex as a running app.
	windows.CloseHandle(mutex)
	cmd := exec.Command(paths.Exe)
	cmd.Dir = paths.Dir
	if err := cmd.Start(); err != nil {
		message("Exfil was installed but could not start: "+err.Error(), windows.MB_ICONWARNING)
	}
	return false
}

func samePath(a, b string) bool {
	return a != "" && b != "" && strings.EqualFold(filepath.Clean(a), filepath.Clean(b))
}

func uninstall() { install.Uninstall() }

func checkUpdate(progress func(string)) []byte {
	release, err := update.Latest(version)
	if err != nil {
		message("Exfil could not check for updates: "+err.Error(), windows.MB_ICONWARNING)
		return nil
	}
	if release == nil {
		message("Exfil "+version+" is up to date.", windows.MB_ICONINFORMATION)
		return nil
	}
	if message("Update Exfil "+version+" to "+release.Version+"?\n\nExfil will download the update from GitHub, verify it and restart. Your settings will stay the same.", windows.MB_YESNO|windows.MB_ICONQUESTION) != 6 {
		return nil
	}
	progress("Downloading " + release.Version + "…")
	exe, err := release.Download()
	if err != nil {
		message("Exfil could not download the update: "+err.Error(), windows.MB_ICONWARNING)
		return nil
	}
	return exe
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

// settings is the "Exfil" window for the settings and status pages. inBrowser is true when the WebView2
// Runtime is missing; then the pages open in the default browser, as in older versions.
var (
	settings  *window.Window
	inBrowser bool
)

func setupUI(a *app.App, dir string) {
	settings = &window.Window{DataDir: filepath.Join(dir, "WebView2"), Fallback: openURL}
	inBrowser = !window.Available()
	a.SetAutostart = setAutostart
	a.OpenURL = openURL
	a.PickFolder = settings.PickFolder
	a.Notice = func() string {
		switch {
		case inBrowser:
			return "This page is open in your browser because the Microsoft Edge WebView2 Runtime is not installed. Exfil works the same. Install the WebView2 Runtime from Microsoft to get the Exfil window."
		case settings.Broken():
			return "This page is open in your browser because the Exfil window could not start. Exfil works the same."
		}
		return ""
	}
}

// openPage shows a settings or status page in the Exfil window, or in the browser without WebView2.
func openPage(u string) {
	if inBrowser {
		openURL(u)
		return
	}
	settings.Open(u)
}

// setAutostart adds or removes the "Exfil" value in the current user's Run key.
func setAutostart(on bool) error {
	k, _, err := registry.CreateKey(registry.CURRENT_USER, install.RunKey, registry.SET_VALUE|registry.QUERY_VALUE)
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
	green, err := icon.Tray(icon.Green)
	if err != nil {
		fatal("Exfil could not load its icon: " + err.Error())
	}
	grey, err := icon.Tray(icon.Grey)
	if err != nil {
		fatal("Exfil could not load its icon: " + err.Error())
	}
	systray.Run(func() {
		systray.SetIcon(grey)
		systray.SetTooltip(title)
		if app.OverlayPrototype != nil {
			show := systray.AddMenuItem("Overlay prototype…", "Open the local Exfil preview")
			quit := systray.AddMenuItem("Quit", "Quit Exfil")
			go func() {
				for {
					select {
					case <-show.ClickedCh:
						openURL(srv.URL("/"))
					case <-quit.ClickedCh:
						systray.Quit()
						return
					}
				}
			}()
			return
		}
		status := systray.AddMenuItem("Status", "Show the status page")
		settingsItem := systray.AddMenuItem("Settings…", "Open the settings")
		site := systray.AddMenuItem("Open Exfil", "Open the Exfil site")
		catchUp := systray.AddMenuItem(app.CatchUpLabel, "Open the Exfil catch-up page")
		paths, pathErr := install.DefaultPaths()
		self, _ := os.Executable()
		const checkTitle = "Check for updates…"
		check := systray.AddMenuItem(checkTitle, "Exfil "+version)
		ready := make(chan []byte, 1)
		systray.AddSeparator()
		pause := systray.AddMenuItemCheckbox("Pause", "Read and send nothing", a.Config().Paused)
		quit := systray.AddMenuItem("Quit", "Quit Exfil")

		// The icon is green only while Exfil is connected and reads the logs (see app.Status.Working).
		// A second start opens the window; the uninstaller asks this copy to quit.
		if err := install.Listen(func() { openPage(srv.URL("/")) }, systray.Quit); err != nil {
			log.Printf("listen for a second start: %v", err)
		}
		refreshStatus := func() string {
			s := a.Summary()
			status.SetTitle("Status: " + s)
			systray.SetTooltip(title + ": " + s)
			working := a.Status().Working()
			if working {
				systray.SetIcon(green)
			} else {
				systray.SetIcon(grey)
			}
			if a.Config().Paused {
				pause.Check()
			} else {
				pause.Uncheck()
			}
			if working {
				return s + "|green"
			}
			return s
		}
		go func() {
			tick := time.NewTicker(2 * time.Second)
			checking := false
			defer tick.Stop()
			last := refreshStatus()
			for {
				select {
				case <-tick.C:
					if s := key(a); s != last {
						last = refreshStatus()
					}
				case <-status.ClickedCh:
					openPage(srv.URL("/status"))
				case <-settingsItem.ClickedCh:
					openPage(srv.URL("/settings"))
				case <-site.ClickedCh:
					openURL(app.SiteURL)
				case <-catchUp.ClickedCh:
					openURL(app.CatchUpURL)
				case <-check.ClickedCh:
					if checking {
						continue
					}
					if pathErr != nil || !samePath(self, paths.Exe) {
						message("Install Exfil first. Restart this copy and choose Yes at the installation prompt.", windows.MB_ICONINFORMATION)
						continue
					}
					checking = true
					check.SetTitle("Checking for updates…")
					go func() { ready <- checkUpdate(check.SetTitle) }()
				case exe := <-ready:
					checking = false
					check.SetTitle(checkTitle)
					if exe == nil {
						continue
					}
					err := update.Replace(paths.Exe, exe, func() error {
						cmd := exec.Command(paths.Exe, "--after-update")
						cmd.Dir = paths.Dir
						return cmd.Start()
					})
					if err != nil {
						message("Exfil could not install the update: "+err.Error(), windows.MB_ICONWARNING)
						continue
					}
					systray.Quit()
					return
				case <-pause.ClickedCh:
					a.TogglePause()
					last = refreshStatus()
				case <-quit.ClickedCh:
					systray.Quit()
					return
				}
			}
		}()
	}, stop)
}

// key changes when the tray menu or icon must change.
func key(a *app.App) string {
	s := a.Summary()
	if a.Status().Working() {
		return s + "|green"
	}
	return s
}
