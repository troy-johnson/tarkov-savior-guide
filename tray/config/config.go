// Package config loads and saves the tray app settings in %AppData%\Exfil\config.json.
package config

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
)

// Config is the saved settings. It holds no game account data.
type Config struct {
	Squad          string `json:"squad"`
	Player         string `json:"player"`
	PlayerName     string `json:"playerName"`
	LogsDir        string `json:"logsDir"`
	SharePositions bool   `json:"sharePositions"`
	ScreenshotsDir string `json:"screenshotsDir"`
	StartWithOS    bool   `json:"startWithWindows"`
	Paused         bool   `json:"paused"`
	// FirstSetup stays true from the first run until the user saves their player.
	FirstSetup bool `json:"firstSetup,omitempty"`
	// Server is for development only: the squad Worker, or a Worker on this computer.
	Server string `json:"server,omitempty"`
}

// Dir is the settings folder (%AppData%\Exfil on Windows).
func Dir() (string, error) {
	base, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(base, "Exfil"), nil
}

// Load reads the settings from a file. A missing file gives the defaults.
func Load(path string) (Config, error) {
	var c Config
	b, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return Config{FirstSetup: true}, nil
	}
	if err != nil {
		return c, err
	}
	err = json.Unmarshal(b, &c)
	return c, err
}

// Save writes the settings atomically.
func Save(path string, c Config) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return err
	}
	b, err := json.MarshalIndent(c, "", "  ")
	if err != nil {
		return err
	}
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}
