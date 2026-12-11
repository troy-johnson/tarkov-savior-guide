// Package install puts Exfil in %LocalAppData%\Programs\Exfil for the current user, with a Start Menu
// shortcut and an "Apps & features" entry, and removes it again. It needs no admin rights and never
// touches the game's folders.
package install

import (
	"errors"
	"path/filepath"
	"strings"
	"time"
)

const (
	AppName     = "Exfil"
	ExeName     = "exfil-tray.exe"
	Description = "Exfil squad planner"
	Publisher   = "Exfil (community, not affiliated with Battlestate Games)"
	// Keys under HKEY_CURRENT_USER.
	RunKey       = `Software\Microsoft\Windows\CurrentVersion\Run`
	UninstallKey = `Software\Microsoft\Windows\CurrentVersion\Uninstall\Exfil`
	// UninstallFlag is the command line argument that removes Exfil.
	UninstallFlag = "--uninstall"

	// Names of the objects that the running copy owns. "Local\" keeps them in the user's session.
	MutexName = `Local\ExfilTray`
	ShowEvent = `Local\ExfilTrayShow` // a second start sets it: the running copy opens its window
	QuitEvent = `Local\ExfilTrayQuit` // the uninstaller sets it: the running copy quits
)

// Paths are the places that Exfil installs to.
type Paths struct {
	Dir      string // %LocalAppData%\Programs\Exfil
	Exe      string // ...\exfil-tray.exe
	Shortcut string // %AppData%\Microsoft\Windows\Start Menu\Programs\Exfil.lnk
	Settings string // %AppData%\Exfil
}

// NewPaths makes the paths from the user's folders. programs is the Start Menu "Programs" folder.
func NewPaths(localAppData, programs, settings string) Paths {
	dir := filepath.Join(localAppData, "Programs", AppName)
	return Paths{
		Dir:      dir,
		Exe:      filepath.Join(dir, ExeName),
		Shortcut: filepath.Join(programs, AppName+".lnk"),
		Settings: settings,
	}
}

// Entry is the "Apps & features" entry: string values and DWORD values of UninstallKey.
type Entry struct {
	Strings map[string]string
	DWords  map[string]uint32
}

// UninstallEntry is the entry for the installed exe. sizeKB is the size of the install folder.
func UninstallEntry(p Paths, version string, sizeKB uint32, now time.Time) Entry {
	return Entry{
		Strings: map[string]string{
			"DisplayName":     AppName,
			"DisplayIcon":     p.Exe + ",0",
			"DisplayVersion":  version,
			"Publisher":       Publisher,
			"InstallLocation": p.Dir,
			"UninstallString": `"` + p.Exe + `" ` + UninstallFlag,
			"InstallDate":     now.Format("20060102"),
			"Comments":        Description,
		},
		DWords: map[string]uint32{"NoModify": 1, "NoRepair": 1, "EstimatedSize": sizeKB},
	}
}

func samePath(a, b string) bool {
	return a != "" && b != "" && strings.EqualFold(filepath.Clean(a), filepath.Clean(b))
}

// Action is one step of the uninstall plan.
type Action struct {
	Kind   string // "run-value", "shortcut", "uninstall-key", "settings", "folder", "folder-after-exit"
	Target string
}

// Plan lists what the uninstaller removes, in order. self is the running exe. It removes only Exfil's
// own places: the Run value "Exfil", the shortcut, the uninstall key, the settings folder (only when
// keepSettings is false), and the install folder. It refuses folders that are not Exfil's.
func Plan(p Paths, localAppData, appData, self string, keepSettings bool) ([]Action, error) {
	if !samePath(p.Dir, filepath.Join(localAppData, "Programs", AppName)) {
		return nil, errors.New("the install folder is not " + filepath.Join(localAppData, "Programs", AppName))
	}
	if !samePath(p.Settings, filepath.Join(appData, AppName)) {
		return nil, errors.New("the settings folder is not " + filepath.Join(appData, AppName))
	}
	plan := []Action{
		{"run-value", RunKey + `\` + AppName},
		{"shortcut", p.Shortcut},
		{"uninstall-key", UninstallKey},
	}
	if !keepSettings {
		plan = append(plan, Action{"settings", p.Settings})
	}
	// A running exe cannot delete its own folder: a short command deletes it after this process ends.
	kind := "folder"
	if samePath(filepath.Dir(self), p.Dir) {
		kind = "folder-after-exit"
	}
	return append(plan, Action{kind, p.Dir}), nil
}

// RemoveLaterCommand is the command line that deletes the install folder about three seconds after the
// uninstaller ends. cmd is the full path of cmd.exe. It refuses paths that cmd could read in another way.
func RemoveLaterCommand(cmd, dir string) (string, error) {
	if strings.ContainsAny(dir, `"%^&|<>`) || !filepath.IsAbs(dir) {
		return "", errors.New("the folder name has characters that the delete command cannot use: " + dir)
	}
	return `"` + cmd + `" /d /c ping -n 4 127.0.0.1 >nul & rmdir /s /q "` + dir + `"`, nil
}
