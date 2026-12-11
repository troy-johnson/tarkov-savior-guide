package watcher

import (
	"os"
	"path/filepath"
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
