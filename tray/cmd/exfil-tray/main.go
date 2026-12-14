// Command exfil-tray is the Exfil tray app. It reads the game's log files and shares parsed raid and quest
// events with the player's private squad on the Exfil site.
package main

import (
	"context"
	"log"
	"os"
	"path/filepath"

	"github.com/troy-johnson/tarkov-savior-guide/tray/app"
	"github.com/troy-johnson/tarkov-savior-guide/tray/config"
	"github.com/troy-johnson/tarkov-savior-guide/tray/install"
)

// version is set at build time: -ldflags "-X main.version=0.3.0".
var version = "dev"

func main() {
	if app.OverlayPrototype != nil {
		// Do not load the installed profile, install an update or start a squad connection.
		a := app.New("", config.Config{LogsDir: os.Getenv("EXFIL_PROTOTYPE_LOGS")})
		srv, err := app.ListenPreview(a)
		if err != nil {
			fatal(err.Error())
			return
		}
		defer srv.Close()
		ctx, cancel := context.WithCancel(context.Background())
		defer cancel()
		go a.Run(ctx)
		openURL(srv.URL("/"))
		runUI(a, srv, cancel)
		return
	}
	if len(os.Args) > 1 && os.Args[1] == install.UninstallFlag {
		uninstall() // before the app log opens a file in the settings folder
		return
	}
	dir, err := config.Dir()
	if err != nil {
		fatal("Exfil could not find its settings folder: " + err.Error())
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		fatal("Exfil could not make its settings folder: " + err.Error())
	}
	// The app log holds only the app's own errors, never game log lines.
	if f, err := os.OpenFile(filepath.Join(dir, "exfil.log"), os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600); err == nil {
		log.SetOutput(f)
	}
	path := filepath.Join(dir, "config.json")
	cfg, err := config.Load(path)
	if err != nil {
		log.Printf("settings: %v (using defaults)", err)
	}
	if !prepare() {
		return
	}
	a := app.New(path, cfg)
	a.SetAutostart = setAutostart
	setupUI(a, dir)
	srv, err := app.Listen(a)
	if err != nil {
		fatal("Exfil could not open its settings page: " + err.Error())
	}
	defer srv.Close()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go a.Run(ctx)
	if cfg.Squad == "" || cfg.Player == "" {
		openPage(srv.URL("/"))
	}
	runUI(a, srv, cancel)
}
