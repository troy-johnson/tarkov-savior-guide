package watcher

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/troy-johnson/tarkov-savior-guide/tray/logparse"
)

const hdr = "2026-12-08 19:00:00.000|1.1.2.0.47010|Info|"

func appendFile(t *testing.T, path, text string) {
	t.Helper()
	f, err := os.OpenFile(path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if _, err := f.WriteString(text); err != nil {
		t.Fatal(err)
	}
}

type recorder struct {
	initial, live []string
	sessions      []string
}

func (r *recorder) watch(w *Watcher) {
	w.OnBatch = func(b Batch) {
		for _, e := range b.Entries {
			for _, ev := range logparse.Parse(e) {
				if b.Initial {
					r.initial = append(r.initial, string(ev.Kind))
				} else {
					r.live = append(r.live, string(ev.Kind))
				}
			}
		}
	}
	w.OnSession = func(n string) { r.sessions = append(r.sessions, n) }
}

func TestWatcher(t *testing.T) {
	logs := t.TempDir()
	old := filepath.Join(logs, "log_2026.12.07_9-00-00_1.1.2.0.47010")
	s1 := filepath.Join(logs, "log_2026.12.08_18-59-00_1.1.2.0.47010")
	for _, d := range []string{old, s1, filepath.Join(logs, "not-a-session")} {
		os.MkdirAll(d, 0o755)
	}
	app := filepath.Join(s1, "2026.12.08_18-59-00_1.1.2.0.47010 application_000.log")
	notif := filepath.Join(s1, "2026.12.08_18-59-00_1.1.2.0.47010 push-notifications_000.log")
	appendFile(t, filepath.Join(old, "x application_000.log"), hdr+"application|Session mode: Pve\n")
	appendFile(t, app, hdr+"application|Session mode: PvpSeason\n"+hdr+"application|GameStarted:1 real:1 diff:0\n")
	appendFile(t, notif, hdr+"push-notifications|Got notification | UserMatchOver\n{\n  \"location\": \"Woods\"\n}\n")

	w := New(logs)
	var r recorder
	r.watch(w)
	w.Poll()
	if strings.Join(r.initial, ",") != "session_mode,game_started" || len(r.live) != 0 {
		t.Fatalf("first poll: initial %v live %v", r.initial, r.live)
	}
	if w.Status().Session != filepath.Base(s1) || len(w.Status().Files) != 2 {
		t.Fatalf("status %+v", w.Status())
	}

	// New lines are live. A notification JSON body that arrives in two writes still parses.
	appendFile(t, notif, hdr+"push-notifications|Got notification | UserMatchOver\n{\n  \"locat")
	appendFile(t, app, hdr+"application|LocationLoaded:1 real:2 diff:1\n")
	w.Poll()
	appendFile(t, notif, "ion\": \"Woods\"\n}\n")
	w.Poll()
	if strings.Join(r.live, ",") != "location_loaded,match_over" {
		t.Fatalf("live %v", r.live)
	}

	// Pause skips what is written meanwhile.
	w.SetPaused(true)
	appendFile(t, app, hdr+"application|GameStarted:1 real:1 diff:0\n")
	w.Poll()
	w.SetPaused(false)
	w.Poll()
	if len(r.live) != 2 {
		t.Fatalf("paused lines came through: %v", r.live)
	}

	// Rotation: a new application file is read from the start.
	appendFile(t, filepath.Join(s1, "2026.12.08_18-59-00_1.1.2.0.47010 application_001.log"), hdr+"application|GameStarting:1 real:1 diff:0\n")
	w.Poll()
	w.Poll() // a header-only line comes out when the file is idle
	if r.live[len(r.live)-1] != "game_starting" {
		t.Fatalf("rotation %v", r.live)
	}

	// A truncated file is read again from the start.
	os.WriteFile(notif, []byte(hdr+"push-notifications|Got notification | UserConfirmed\n{\n  \"location\": \"bigmap\"\n}\n"), 0o644)
	w.Poll()
	if r.live[len(r.live)-1] != "match_confirmed" {
		t.Fatalf("truncate %v", r.live)
	}

	// A new session (game restart) is reported and read from the start, as live entries.
	s2 := filepath.Join(logs, "log_2026.12.08_20-10-00_1.1.2.0.47010")
	os.MkdirAll(s2, 0o755)
	appendFile(t, filepath.Join(s2, "a application_000.log"), hdr+"application|Session mode: Regular\n")
	w.Poll()
	w.Poll()
	if len(r.sessions) != 1 || r.sessions[0] != filepath.Base(s2) || r.live[len(r.live)-1] != "session_mode" {
		t.Fatalf("session %v live %v", r.sessions, r.live)
	}
}

func TestNoLogsDir(t *testing.T) {
	w := New(filepath.Join(t.TempDir(), "missing"))
	w.Poll()
	if w.Status().Err == "" {
		t.Fatal("want an error for a missing folder")
	}
	w = New("")
	w.Poll()
	if w.Status().Err == "" {
		t.Fatal("want an error for no folder")
	}
}

func TestNewestSession(t *testing.T) {
	logs := t.TempDir()
	for _, n := range []string{"log_2026.12.08_9-59-59_1.1", "log_2026.12.08_10-00-00_1.1", "log_2026.11.30_23-00-00_1.1"} {
		os.MkdirAll(filepath.Join(logs, n), 0o755)
	}
	got, _ := newestSession(logs)
	if filepath.Base(got) != "log_2026.12.08_10-00-00_1.1" {
		t.Fatalf("got %s", got)
	}
}

func TestCheckLogsDir(t *testing.T) {
	game := t.TempDir()
	logs := filepath.Join(game, "Logs")
	session := filepath.Join(logs, "log_2026.12.10_14-05-01_1.0.0.0")
	os.MkdirAll(session, 0o755)
	os.WriteFile(filepath.Join(session, "2026.12.10_14-05-01_1.0.0.0 application_000.log"), []byte("x"), 0o644)
	loose := t.TempDir()
	os.WriteFile(filepath.Join(loose, "other.log"), []byte("x"), 0o644)
	for _, c := range []struct {
		in, want string
		ok       bool
	}{
		{logs, logs, true},
		{session, logs, true},
		{game, logs, true},
		{loose, "", false},
		{t.TempDir(), "", false},
		{filepath.Join(game, "missing"), "", false},
	} {
		got, err := CheckLogsDir(c.in)
		if (err == nil) != c.ok || got != c.want {
			t.Errorf("CheckLogsDir(%s) = %q, %v", c.in, got, err)
		}
	}
}
