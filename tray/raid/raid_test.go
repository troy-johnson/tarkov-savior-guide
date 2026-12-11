package raid

import (
	"encoding/json"
	"testing"
	"time"

	lp "github.com/troy-johnson/tarkov-savior-guide/tray/logparse"
)

var t0 = time.Date(2026, 12, 8, 19, 0, 0, 0, time.UTC)

func ev(k lp.Kind, min int, m string) lp.Event {
	return lp.Event{Kind: k, Time: t0.Add(time.Duration(min) * time.Minute), Map: m}
}

func note(t *testing.T, tr *Tracker) map[string]any {
	t.Helper()
	var v map[string]any
	if err := json.Unmarshal([]byte(tr.Note()), &v); err != nil {
		t.Fatalf("note %q: %v", tr.Note(), err)
	}
	return v
}

func TestRaidFlow(t *testing.T) {
	tr := &Tracker{}
	if tr.Apply(lp.Event{Kind: lp.SessionMode, Mode: "regular"}) || tr.Note() != "" {
		t.Fatal("mode alone must not make a note")
	}
	steps := []struct {
		e     lp.Event
		state string
	}{
		{ev(lp.BackToMenu, 0, ""), Idle},
		{ev(lp.MapLoading, 1, "Woods"), Loading},
		{ev(lp.LocationLoaded, 2, ""), Matching},
		{ev(lp.MatchConfirmed, 3, "Woods"), Loading},
		{ev(lp.RaidCreated, 3, "Woods"), Loading},
		{ev(lp.GameStarting, 4, ""), Loading},
		{ev(lp.GameStarted, 5, ""), InRaid},
	}
	for i, s := range steps {
		tr.Apply(s.e)
		if tr.State != s.state {
			t.Fatalf("step %d (%s): state %q want %q", i, s.e.Kind, tr.State, s.state)
		}
	}
	if !tr.SetPos(Pos{X: 1.234, Y: 2, Z: -3.456, At: t0.Add(10 * time.Minute)}) {
		t.Fatal("pos in raid")
	}
	n := note(t, tr)
	if n["state"] != "in_raid" || n["map"] != "Woods" || n["mode"] != "regular" || n["raidStartedAt"] != "2026-12-08T19:05:00.000Z" || n["endedAt"] != nil {
		t.Fatalf("note %v", n)
	}
	if p := n["pos"].(map[string]any); p["x"] != 1.23 || p["z"] != -3.46 {
		t.Fatalf("pos %v", p)
	}
	if tr.RecordStatus() != "in_progress" {
		t.Fatal("status")
	}
	if !tr.Apply(ev(lp.MatchOver, 30, "Woods")) || tr.State != Ended {
		t.Fatal("match over")
	}
	n = note(t, tr)
	if n["endedAt"] != "2026-12-08T19:30:00.000Z" || n["pos"] != nil || n["exit"] != nil || tr.RecordStatus() != "done" {
		t.Fatalf("ended note %v", n)
	}
	if tr.SetPos(Pos{}) {
		t.Fatal("pos after raid")
	}
	// Back to menu after the raid changes nothing.
	if tr.Apply(ev(lp.BackToMenu, 31, "")) {
		t.Fatal("menu after end")
	}
	// The next raid starts fresh and keeps the mode.
	tr.Apply(ev(lp.MapLoading, 40, "bigmap"))
	if tr.Started != nil || tr.EndedAt != nil || tr.Map != "bigmap" || tr.Mode != "regular" {
		t.Fatalf("fresh %+v", tr)
	}
}

func TestAbortAndMenuFallback(t *testing.T) {
	tr := &Tracker{}
	tr.Apply(ev(lp.MapLoading, 0, "Shoreline"))
	tr.Apply(ev(lp.LocationLoaded, 1, ""))
	tr.Apply(ev(lp.MatchingAborted, 2, ""))
	if tr.State != Ended || tr.Map != "Shoreline" {
		t.Fatalf("abort %+v", tr)
	}
	tr.Apply(ev(lp.RaidCreated, 5, "Interchange"))
	tr.Apply(ev(lp.GameStarted, 6, ""))
	tr.Apply(ev(lp.BackToMenu, 40, ""))
	if tr.State != Ended || tr.Map != "Interchange" {
		t.Fatalf("menu fallback %+v", tr)
	}
	tr.Apply(ev(lp.GameStarted, 50, ""))
	if !tr.GameRestarted(t0) || tr.State != Ended {
		t.Fatal("restart")
	}
}

func TestNoteSize(t *testing.T) {
	tr := &Tracker{Mode: "seasonal"}
	tr.Apply(ev(lp.RaidCreated, 0, "TarkovStreets"))
	tr.Apply(ev(lp.GameStarted, 1, ""))
	tr.SetPos(Pos{X: -12345.67, Y: 123.45, Z: 98765.43, At: t0})
	if len(tr.Note()) > 400 {
		t.Fatalf("note too long: %d", len(tr.Note()))
	}
}
