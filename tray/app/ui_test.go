package app

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/troy-johnson/tarkov-savior-guide/tray/config"
	"github.com/troy-johnson/tarkov-savior-guide/tray/raid"
	"github.com/troy-johnson/tarkov-savior-guide/tray/squad"
	"github.com/troy-johnson/tarkov-savior-guide/tray/watcher"
)

func TestWorking(t *testing.T) {
	ok := Status{
		Config:    config.Config{Squad: testSquad, Player: "p1"},
		Connected: true,
		Squad:     squad.Info{Players: []squad.Player{{ID: "p1"}}},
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
		"removed player": func(s *Status) { s.Squad.Players = nil },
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

	a := New(filepath.Join(t.TempDir(), "config.json"), config.Config{Squad: testSquad, Player: "p1", LogsDir: empty})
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
		form := url.Values{"t": {s.token}, "form": {"settings"}, "invite": {testSquad}, "player": {"p1"}, "browse": {browse}, "logsDir": {logsDir}, "screenshotsDir": {""}}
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
	if msg := post("logs", empty); !strings.Contains(msg, "Logs folder saved.") || a.Config().LogsDir != logs {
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
	if msg := post("screenshots", logs); !strings.Contains(msg, "Screenshots folder saved.") || a.Config().ScreenshotsDir != shots {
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
	resp, _ := http.Get(s.URL("/settings"))
	b, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if !strings.Contains(string(b), `value="logs">Browse…`) {
		t.Fatal("no Browse button")
	}
	if r, _ := http.Get(s.URL("/open-site")); r.StatusCode != http.StatusNoContent || opened != SiteURL {
		t.Fatalf("open site: %d %q", r.StatusCode, opened)
	}
	if r, _ := http.Get(s.URL("/open-site") + "&destination=catch-up"); r.StatusCode != http.StatusNoContent || opened != CatchUpURL {
		t.Fatalf("open catch-up: %d %q", r.StatusCode, opened)
	}
}

func requestPage(s *Server, method, path string, form url.Values) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, "http://"+s.host+path, strings.NewReader(form.Encode()))
	if method == http.MethodPost {
		r.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	}
	w := httptest.NewRecorder()
	s.ServeHTTP(w, r)
	return w
}

func TestOpenPage(t *testing.T) {
	for _, tc := range []struct {
		name, squad, player, page string
		paused                    bool
	}{
		{name: "first run", page: "/setup"},
		{name: "choosing player", squad: testSquad, page: "/setup"},
		{name: "configured offline", squad: testSquad, player: "p1", page: "/status"},
		{name: "configured paused", squad: testSquad, player: "p1", page: "/status", paused: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			a := New("", config.Config{Squad: tc.squad, Player: tc.player, Paused: tc.paused, LogsDir: t.TempDir()})
			s := &Server{App: a, host: "127.0.0.1:1234", token: "test"}
			w := requestPage(s, http.MethodGet, "/?t=test", nil)
			if w.Code != http.StatusSeeOther || w.Header().Get("Location") != tc.page+"?t=test" {
				t.Fatalf("open: %d %s", w.Code, w.Header().Get("Location"))
			}
			w = requestPage(s, http.MethodGet, "/settings?t=test", nil)
			if tc.player == "" && w.Header().Get("Location") != "/setup?t=test" {
				t.Fatal("settings should open setup until the user chooses a player")
			}
			if tc.player != "" && (w.Code != http.StatusOK || !strings.Contains(w.Body.String(), "<h1>Settings</h1>")) {
				t.Fatal("settings should open settings for a configured user")
			}
		})
	}
}

func TestSetupAutostart(t *testing.T) {
	backend := httptest.NewServer(&worker{recs: map[string]squad.Rec{}})
	defer backend.Close()
	for _, tc := range []struct {
		name      string
		file      string
		uncheck   bool
		wantCalls int
		wantOn    bool
	}{
		{name: "new default", wantCalls: 1, wantOn: true},
		{name: "new opt-out", uncheck: true},
		{name: "existing after update", file: `{"squad":"` + testSquad + `","player":"p1","startWithWindows":false}`},
		{name: "existing setup incomplete", file: `{"squad":"` + testSquad + `"}`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			logs := t.TempDir()
			if err := os.Mkdir(filepath.Join(logs, "log_2026.12.10_14-05-01"), 0o755); err != nil {
				t.Fatal(err)
			}
			path := filepath.Join(t.TempDir(), "config.json")
			if tc.file != "" {
				if err := os.WriteFile(path, []byte(tc.file), 0o600); err != nil {
					t.Fatal(err)
				}
			}
			cfg, err := config.Load(path)
			if err != nil {
				t.Fatal(err)
			}
			cfg.Server, cfg.LogsDir = "ws"+strings.TrimPrefix(backend.URL, "http"), logs
			a := New(path, cfg)
			calls := 0
			a.SetAutostart = func(on bool) error {
				calls++
				if !on {
					t.Error("unexpected call to turn autostart off")
				}
				return nil
			}
			ctx, cancel := context.WithCancel(context.Background())
			done := make(chan struct{})
			go func() { defer close(done); a.Run(ctx) }()
			defer func() { cancel(); <-done }()
			s := &Server{App: a, host: "127.0.0.1:1234", token: "test"}
			get := func(path string) string {
				t.Helper()
				w := requestPage(s, http.MethodGet, path, nil)
				if w.Code != http.StatusOK {
					t.Fatalf("%s: %d %s", path, w.Code, w.Body.String())
				}
				return w.Body.String()
			}
			post := func(form url.Values) string {
				t.Helper()
				form.Set("t", s.token)
				w := requestPage(s, http.MethodPost, "/save", form)
				if w.Code != http.StatusSeeOther {
					t.Fatalf("%d %s", w.Code, w.Body.String())
				}
				return w.Header().Get("Location")
			}

			if cfg.Squad == "" {
				body := get("/setup?t=test")
				if !strings.Contains(body, "Step 1 of 2") || !strings.Contains(body, `name="invite"`) ||
					strings.Contains(body, `name="player"`) || strings.Contains(body, "Start with Windows") {
					t.Fatal("step 1 should only ask for an invite")
				}
				post(url.Values{"form": {"connect"}, "invite": {testSquad}})
				saved, _ := config.Load(path)
				if calls != 0 || saved.StartWithOS || !saved.FirstSetup {
					t.Fatal("connecting a squad applied or lost the first-time default")
				}
			}
			wait(t, "fixture players", func() bool { return a.Status().Connected })
			if cfg.Player == "" {
				body := get("/setup?t=test")
				if !strings.Contains(body, "Step 2 of 2") || !strings.Contains(body, `name="player"`) ||
					strings.Contains(body, `name="invite"`) || strings.Contains(body, `http-equiv="refresh"`) {
					t.Fatal("step 2 should only ask for a player and first-time startup preference")
				}
				if checked := strings.Contains(body, `name="startWithWindows" checked`); checked != (tc.file == "") {
					t.Fatalf("checked = %v", checked)
				}
				form := url.Values{"form": {"player"}, "squad": {testSquad}, "player": {"p1"}}
				if !tc.uncheck {
					// An existing user must not receive the default, even if they post this field.
					form.Set("startWithWindows", "on")
				}
				if loc := post(form); !strings.Contains(get(loc), "View Status") {
					t.Fatalf("expected completed setup at %s", loc)
				}
			}
			if calls != tc.wantCalls {
				t.Fatalf("autostart changed %d times; want %d", calls, tc.wantCalls)
			}
			body := get("/settings?t=test")
			if checked := strings.Contains(body, `name="startWithWindows" checked`); checked != tc.wantOn {
				t.Fatalf("checked = %v", checked)
			}
			if strings.Contains(body, `<details open`) || strings.Contains(body, `http-equiv="refresh"`) || strings.Contains(body, `name="sharePositions" checked`) {
				t.Fatal("settings must start closed and stay still, with position sharing off")
			}
			if tc.file != "" {
				post(url.Values{"form": {"settings"}, "player": {"p1"}, "invite": {testSquad}, "logsDir": {logs}})
			}
			saved, err := config.Load(path)
			if err != nil || saved.FirstSetup || saved.StartWithOS != tc.wantOn || calls != tc.wantCalls {
				t.Fatalf("saved %+v; calls %d; error %v", saved, calls, err)
			}
		})
	}
}

func TestSetupMissingLogs(t *testing.T) {
	backend := httptest.NewServer(&worker{recs: map[string]squad.Rec{}})
	defer backend.Close()
	missing := filepath.Join(t.TempDir(), "missing")
	a := New(filepath.Join(t.TempDir(), "config.json"), config.Config{Squad: testSquad, Server: "ws" + strings.TrimPrefix(backend.URL, "http"), LogsDir: missing})
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() { defer close(done); a.Run(ctx) }()
	defer func() { cancel(); <-done }()
	wait(t, "fixture players and missing logs", func() bool {
		st := a.Status()
		return st.Connected && st.logsUnavailable()
	})
	s := &Server{App: a, host: "127.0.0.1:1234", token: "test"}
	w := requestPage(s, http.MethodPost, "/save", url.Values{"t": {"test"}, "form": {"player"}, "squad": {testSquad}, "player": {"p1"}})
	w = requestPage(s, http.MethodGet, w.Header().Get("Location"), nil)
	if !strings.Contains(w.Body.String(), "<h1>Find your game logs</h1>") || strings.Contains(w.Body.String(), `http-equiv="refresh"`) {
		t.Fatal("setup did not show the missing Logs folder form")
	}
	w = requestPage(s, http.MethodGet, "/status?t=test", nil)
	if !strings.Contains(w.Body.String(), "Choose the Logs folder") {
		t.Fatal("status did not show a fix for the missing Logs folder")
	}
	logs := t.TempDir()
	if err := os.Mkdir(filepath.Join(logs, "log_2026.12.10_14-05-01"), 0o755); err != nil {
		t.Fatal(err)
	}
	w = requestPage(s, http.MethodPost, "/save", url.Values{"t": {"test"}, "form": {"logs"}, "logsDir": {logs}})
	if !strings.Contains(w.Header().Get("Location"), "step=done") || a.Config().LogsDir != logs {
		t.Fatal("saving the Logs folder did not finish setup")
	}
}

func TestStatusResultsAndEscaping(t *testing.T) {
	unsafe := `<img src="x" onerror="alert(1)">`
	a := New("", config.Config{Squad: testSquad, Player: "p1", PlayerName: unsafe, LogsDir: t.TempDir()})
	a.tracker.State, a.tracker.Map = raid.InRaid, "bigmap"
	a.formatError = 1
	a.recentQuests = []recentQuest{
		{Name: unsafe, Change: "started", Time: time.Now()},
		{Name: "Finished quest", Change: "finished", reason: "quest already has this status", Recovered: true},
		{Name: "Waiting quest", reason: "waiting for current squad progress"},
		{Name: "Unknown mode quest", reason: "game mode unknown"},
		{Name: "Newer site quest", reason: "same or newer squad progress"},
	}
	s := &Server{App: a, host: "127.0.0.1:1234", token: "test"}
	w := requestPage(s, http.MethodGet, "/status?t=test", nil)
	body := w.Body.String()
	if w.Code != http.StatusOK || strings.Contains(body, unsafe) || strings.Contains(body, "bigmap") {
		t.Fatalf("bad status response: %d %s", w.Code, body)
	}
	for _, want := range []string{"In raid · Customs", "Sent", "Already done on the site", "Waiting for connection",
		"Skipped: game mode unknown", "Skipped: same or newer progress on the site", "Recovered", "Exfil skipped them",
		"&lt;img", CatchUpLabel} {
		if !strings.Contains(body, want) {
			t.Errorf("status missing %q", want)
		}
	}
	w = requestPage(s, http.MethodGet, "/settings?t=test&msg="+url.QueryEscape(unsafe), nil)
	if strings.Contains(w.Body.String(), unsafe) || !strings.Contains(w.Body.String(), "&lt;img") {
		t.Fatal("settings notice did not escape text")
	}
}

func TestMapNames(t *testing.T) {
	for raw, want := range map[string]string{
		"bigmap": "Customs", "factory4_night": "Factory", "Sandbox_high": "Ground Zero",
		"  RezervBase ": "Reserve", "STREETS OF TARKOV": "Streets of Tarkov",
		"laboratory_dark": "The Lab", "unknown_internal": "Unknown map", "": "Unknown map",
	} {
		if got := mapName(raw); got != want {
			t.Errorf("mapName(%q) = %q; want %q", raw, got, want)
		}
	}
}

func TestPageProtection(t *testing.T) {
	s := &Server{App: New("", config.Config{LogsDir: t.TempDir()}), host: "127.0.0.1:1234", token: "test"}
	wantHeaders := map[string]string{
		"Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY",
		"Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
	}
	for _, tc := range []struct {
		method, path string
		form         url.Values
		code         int
	}{
		{http.MethodGet, "/setup?t=test", nil, http.StatusOK},
		{http.MethodGet, "/setup", nil, http.StatusForbidden},
		{http.MethodGet, "/save?t=test", nil, http.StatusNotFound},
		{http.MethodPost, "/save?t=test", url.Values{"form": {"settings"}}, http.StatusForbidden},
	} {
		w := requestPage(s, tc.method, tc.path, tc.form)
		if w.Code != tc.code {
			t.Errorf("%s %s: %d; want %d", tc.method, tc.path, w.Code, tc.code)
		}
		for k, v := range wantHeaders {
			if got := w.Header().Get(k); got != v {
				t.Errorf("%s = %q; want %q", k, got, v)
			}
		}
	}
}

// Each Status action that points at an Advanced field opens that section.
func TestStatusActionsOpenAdvanced(t *testing.T) {
	ready := config.Config{Squad: "s", Player: "gone", LogsDir: "logs"}
	for want, st := range map[string]Status{
		"/settings#invite": {Config: ready, Squad: squad.Info{State: squad.StateNotFound}},
		"/settings#player": {Config: ready, Connected: true, Squad: squad.Info{State: squad.StateLive}},
	} {
		if got := st.message().link; got != want {
			t.Errorf("link = %q, want %q", got, want)
		}
	}
	for _, id := range []string{"invite", "player", "logsDir"} {
		if !strings.Contains(pagesHTML, `id="`+id+`"`) {
			t.Errorf("no field %q", id)
		}
	}
}
