//go:build !windows

package main

import (
	"fmt"
	"os"
	"os/signal"

	"github.com/troy-johnson/tarkov-savior-guide/tray/app"
)

// On other systems the app runs without a tray icon, for development.
func prepare() bool { return true }

func runUI(a *app.App, srv *app.Server, stop func()) {
	fmt.Println("Exfil (no tray on this system). Settings:", srv.URL("/"))
	ch := make(chan os.Signal, 1)
	signal.Notify(ch, os.Interrupt)
	<-ch
	stop()
}

func setupUI(a *app.App, dir string) { a.OpenURL = openURL }

func openURL(u string) { fmt.Println("Open:", u) }

func openPage(u string) { openURL(u) }

func uninstall() { fmt.Println("Uninstall is only on Windows.") }

func setAutostart(bool) error { return fmt.Errorf("only on Windows") }

func fatal(msg string) {
	fmt.Fprintln(os.Stderr, msg)
	os.Exit(1)
}
