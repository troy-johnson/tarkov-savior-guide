// Package raid follows the raid state from parsed log events and builds the "live-raid" note.
package raid

import (
	"encoding/json"
	"time"

	"github.com/troy-johnson/tarkov-savior-guide/tray/logparse"
)

// States in the live-raid note.
const (
	Idle     = ""
	Matching = "matching"
	Loading  = "loading"
	InRaid   = "in_raid"
	Ended    = "ended"
)

// Pos is the player's own position from a screenshot file name.
type Pos struct {
	X, Y, Z float64
	At      time.Time
}

// Tracker holds the current raid state. It is not safe for concurrent use.
type Tracker struct {
	Mode    string // "regular", "pve", "seasonal" or "unknown"
	State   string
	Map     string
	Started *time.Time
	EndedAt *time.Time
	Exit    string
	Pos     *Pos
}

// Apply updates the state from one event. It returns true when the live-raid note changes.
func (t *Tracker) Apply(e logparse.Event) bool {
	before := t.Note()
	switch e.Kind {
	case logparse.SessionMode:
		t.Mode = e.Mode
		return false // the mode goes out with the next raid state
	case logparse.MapLoading:
		t.reset()
		t.State, t.Map = Loading, e.Map
	case logparse.LocationLoaded:
		if t.State != InRaid {
			t.State = Matching
		}
	case logparse.MatchConfirmed, logparse.RaidCreated:
		if t.State == Ended || t.State == Idle {
			t.reset()
		}
		if t.State != InRaid {
			t.State = Loading
		}
		if e.Map != "" {
			t.Map = e.Map
		}
	case logparse.GameStarting:
		if t.State != InRaid {
			t.State = Loading
		}
	case logparse.GameStarted:
		if t.State != InRaid {
			at := e.Time.UTC()
			t.State, t.Started = InRaid, &at
		}
	case logparse.MatchingAborted:
		if t.State == Matching || t.State == Loading {
			t.end(e.Time, "")
		}
	case logparse.MatchOver:
		if e.Map != "" && t.Map == "" {
			t.Map = e.Map
		}
		t.end(e.Time, e.Exit)
	case logparse.BackToMenu:
		// The game also logs this at launch. Only end a raid that is open.
		if t.State == InRaid || t.State == Loading {
			t.end(e.Time, "")
		}
	default:
		return false
	}
	return t.Note() != before
}

// GameRestarted ends an open raid when a new log session folder appears.
func (t *Tracker) GameRestarted(now time.Time) bool {
	if t.State == Idle || t.State == Ended {
		return false
	}
	t.end(now, "")
	return true
}

// SetPos stores the player's position. It works only while a raid is in progress.
func (t *Tracker) SetPos(p Pos) bool {
	if t.State != InRaid {
		return false
	}
	t.Pos = &p
	return true
}

func (t *Tracker) reset() {
	mode := t.Mode
	*t = Tracker{Mode: mode}
}

func (t *Tracker) end(at time.Time, exit string) {
	if t.State == Ended {
		return
	}
	u := at.UTC()
	t.State, t.EndedAt, t.Exit, t.Pos = Ended, &u, exit, nil
}

// Active is true while the player queues, loads or plays a raid.
func (t *Tracker) Active() bool {
	return t.State == Matching || t.State == Loading || t.State == InRaid
}

// RecordStatus is the status of the live-raid record.
func (t *Tracker) RecordStatus() string {
	if t.Active() {
		return "in_progress"
	}
	return "done"
}

type posJSON struct {
	X  float64 `json:"x"`
	Y  float64 `json:"y"`
	Z  float64 `json:"z"`
	At string  `json:"at"`
}

type noteJSON struct {
	V             int      `json:"v"`
	State         string   `json:"state"`
	Map           string   `json:"map"`
	Mode          string   `json:"mode"`
	RaidStartedAt *string  `json:"raidStartedAt"`
	EndedAt       *string  `json:"endedAt"`
	Exit          *string  `json:"exit"`
	Pos           *posJSON `json:"pos"`
}

// ISO formats a time like JavaScript's toISOString.
func ISO(t time.Time) string { return t.UTC().Format("2006-01-02T15:04:05.000Z") }

func isoPtr(t *time.Time) *string {
	if t == nil {
		return nil
	}
	s := ISO(*t)
	return &s
}

// Note is the live-raid current_note JSON. It is "" while there is no raid to report.
func (t *Tracker) Note() string {
	if t.State == Idle {
		return ""
	}
	n := noteJSON{V: 1, State: t.State, Map: t.Map, Mode: t.Mode, RaidStartedAt: isoPtr(t.Started), EndedAt: isoPtr(t.EndedAt)}
	if n.Mode == "" {
		n.Mode = "unknown"
	}
	if t.Exit != "" {
		n.Exit = &t.Exit
	}
	if t.Pos != nil {
		n.Pos = &posJSON{X: round2(t.Pos.X), Y: round2(t.Pos.Y), Z: round2(t.Pos.Z), At: ISO(t.Pos.At)}
	}
	b, _ := json.Marshal(n)
	return string(b)
}

func round2(f float64) float64 {
	if f < 0 {
		return -float64(int64(-f*100+0.5)) / 100
	}
	return float64(int64(f*100+0.5)) / 100
}
