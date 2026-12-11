package app

import (
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/troy-johnson/tarkov-savior-guide/tray/config"
	"github.com/troy-johnson/tarkov-savior-guide/tray/squad"
	"github.com/troy-johnson/tarkov-savior-guide/tray/watcher"
)

func TestWorking(t *testing.T) {
	ok := Status{
		Config:    config.Config{Squad: testSquad, Player: "p1"},
		Connected: true,
		Watcher:   watcher.Status{Session: "log_2026.12.10_14-05-01"},
	}
	if !ok.Working() {
		t.Fatal("connected and reading logs: want green")
	}
	for name, change := range map[string]func(*Status){
		"paused":         func(s *Status) { s.Config.Paused = true },
		"offline":        func(s *Status) { s.Connected = false; s.Squad.State = squad.StateOffline },
		"no squad":       func(s *Status) { s.Config.Squad = "" },
		"no player":      func(s *Status) { s.Config.Player = "" },
		"logs not found": func(s *Status) { s.Watcher = watcher.Status{Err: "No Logs folder. Choose it in the settings."} },
		"no session yet": func(s *Status) { s.Watcher.Session = "" },
		"read error":     func(s *Status) { s.Watcher.Err = "Could not read x" },
	} {
		s := ok
		change(&s)
		if s.Working() {
			t.Errorf("%s: want grey", name)
		}
	}
}

func TestBrowse(t *testing.T) {
	game := t.TempDir()
	logs := filepath.Join(game, "Logs")
	os.MkdirAll(filepath.Join(logs, "log_2026.12.10_14-05-01_1.0.0.0"), 0o755)
	empty := t.TempDir()
	shots := t.TempDir()

	a := New(filepath.Join(t.TempDir(), "config.json"), config.Config{LogsDir: empty})
	var pick string
	var titles []string
	a.PickFolder = func(title, start string) (string, error) { titles = append(titles, title); return pick, nil }
	opened := ""
	a.OpenURL = func(u string) { opened = u }
	s, err := Listen(a)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	post := func(browse, logsDir string) string {
		form := url.Values{"t": {s.token}, "browse": {browse}, "logsDir": {logsDir}, "screenshotsDir": {""}}
		c := &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
		resp, err := c.PostForm("http://"+s.host+"/save", form)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		u, _ := url.Parse(resp.Header.Get("Location"))
		return u.Query().Get("msg")
	}

	// The game folder: Exfil uses its Logs folder.
	pick = game
	if msg := post("logs", empty); !strings.Contains(msg, "Logs folder: "+logs) || a.Config().LogsDir != logs {
		t.Fatalf("game folder: %q, %q", msg, a.Config().LogsDir)
	}
	// A folder without logs is not taken.
	pick = empty
	if msg := post("logs", logs); !strings.Contains(msg, "Logs folder not changed") || a.Config().LogsDir != logs {
		t.Fatalf("empty folder: %q, %q", msg, a.Config().LogsDir)
	}
	// Cancel changes nothing.
	pick = ""
	if msg := post("logs", logs); msg != "Saved." || a.Config().LogsDir != logs {
		t.Fatalf("cancel: %q", msg)
	}
	pick = shots
	if msg := post("screenshots", logs); !strings.Contains(msg, "Screenshots folder: "+shots) || a.Config().ScreenshotsDir != shots {
		t.Fatalf("screenshots: %q", msg)
	}
	if len(titles) != 4 {
		t.Fatalf("dialog shown %d times", len(titles))
	}
	// A typed folder without logs is saved, with a warning.
	if msg := post("", empty); !strings.Contains(msg, "Check the Logs folder") {
		t.Fatalf("typed folder: %q", msg)
	}

	// The settings page has Browse buttons; "Open Exfil" opens the site in the browser.
	resp, _ := http.Get(s.URL("/"))
	b, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if !strings.Contains(string(b), `value="logs">Browse…`) {
		t.Fatal("no Browse button")
	}
	if r, _ := http.Get(s.URL("/open-site")); r.StatusCode != http.StatusNoContent || opened != SiteURL {
		t.Fatalf("open site: %d %q", r.StatusCode, opened)
	}
}
