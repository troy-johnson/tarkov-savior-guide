package watcher

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// DefaultLogsDir is the Logs folder of a default launcher install.
const DefaultLogsDir = `C:\Battlestate Games\Escape from Tarkov\Logs`

// FindLogsDir returns the game's Logs folder: from the uninstall registry keys first, then the default path.
// It returns "" when it finds none. The user can then choose the folder in the settings.
func FindLogsDir() string {
	for _, install := range installLocations() {
		for _, sub := range []string{"Logs", filepath.Join("build", "Logs")} {
			if isDir(filepath.Join(install, sub)) {
				return filepath.Join(install, sub)
			}
		}
	}
	if isDir(DefaultLogsDir) {
		return DefaultLogsDir
	}
	return ""
}

func isDir(p string) bool {
	fi, err := os.Stat(p)
	return err == nil && fi.IsDir()
}

// CheckLogsDir checks a folder that the user chose as the Logs folder. It returns the folder to use: the
// folder itself when it holds session folders (log_...), the parent when the user chose one session folder,
// or the Logs folder inside a game folder. It returns an error with a plain message when the folder does
// not look like the game's Logs folder.
func CheckLogsDir(dir string) (string, error) {
	dir = filepath.Clean(dir)
	if !isDir(dir) {
		return "", fmt.Errorf("the folder %s does not exist", dir)
	}
	if hasSessions(dir) {
		return dir, nil
	}
	if sessionRe.MatchString(filepath.Base(dir)) && hasLogFiles(dir) && hasSessions(filepath.Dir(dir)) {
		return filepath.Dir(dir), nil // one session folder: use the Logs folder that holds it
	}
	for _, sub := range []string{"Logs", filepath.Join("build", "Logs")} {
		if p := filepath.Join(dir, sub); hasSessions(p) {
			return p, nil // the game folder
		}
	}
	if hasLogFiles(dir) {
		return "", fmt.Errorf("%s has .log files, but no game session folders (log_...). Choose the game's Logs folder, for example %s", dir, DefaultLogsDir)
	}
	return "", fmt.Errorf("%s has no game log folders (log_...). Choose the game's Logs folder, for example %s", dir, DefaultLogsDir)
}

func hasSessions(dir string) bool {
	s, err := newestSession(dir)
	return err == nil && s != ""
}

func hasLogFiles(dir string) bool {
	ents, err := os.ReadDir(dir)
	if err != nil {
		return false
	}
	for _, e := range ents {
		if !e.IsDir() && strings.HasSuffix(strings.ToLower(e.Name()), ".log") {
			return true
		}
	}
	return false
}
