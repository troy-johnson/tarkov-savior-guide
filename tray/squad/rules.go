// Package squad talks to the squad Worker over a WebSocket and writes the tray app's records.
package squad

import (
	"encoding/json"
	"errors"
	"net/url"
	"regexp"
	"strings"
)

// Rec is one progress record, as the Worker stores it (worker/src/index.ts cleanRec).
type Rec struct {
	Status    string          `json:"status"`
	Note      string          `json:"current_note"`
	UpdatedAt string          `json:"updated_at"`
	Substeps  map[string]bool `json:"substeps,omitempty"`
}

// Player is one squad member.
type Player struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

// Limits from worker/src/index.ts.
const (
	MaxRecordsPerSet = 20
	MaxNote          = 4000
	LiveRaidKey      = "live-raid"
	LevelsKey        = "levels"
)

var (
	squadIDRe  = regexp.MustCompile(`^[A-Za-z0-9_-]{20,40}$`)
	recordIDRe = regexp.MustCompile(`^[a-z0-9-]{1,160}$`)
)

// ValidRecordID is true for a record id that the Worker accepts.
func ValidRecordID(id string) bool { return recordIDRe.MatchString(id) }

// ParseInvite gets the squad id from an invite link (".../#/join/<squadId>") or from a bare squad id.
func ParseInvite(s string) (string, error) {
	s = strings.TrimSpace(s)
	if squadIDRe.MatchString(s) {
		return s, nil
	}
	if i := strings.Index(s, "#/join/"); i >= 0 {
		id := s[i+len("#/join/"):]
		id, _, _ = strings.Cut(id, "/")
		id, _, _ = strings.Cut(id, "?")
		if dec, err := url.PathUnescape(id); err == nil {
			id = dec
		}
		if squadIDRe.MatchString(id) {
			return id, nil
		}
	}
	return "", errors.New("this is not a squad invite link (it must end with #/join/<squad code>)")
}

// ModePrefix is the record key prefix of a play mode (src/lib/playMode.ts). ok is false for an unknown mode.
func ModePrefix(mode string) (prefix string, ok bool) {
	switch mode {
	case "regular":
		return "", true
	case "pve":
		return "pve--", true
	case "seasonal":
		return "seasonal--", true
	}
	return "", false
}

// TaskKey is the record key for a quest in a play mode.
func TaskKey(mode, taskID string) (string, bool) {
	p, ok := ModePrefix(mode)
	if !ok {
		return "", false
	}
	k := p + "task-" + taskID
	return k, ValidRecordID(k)
}

// TaskTarget maps a quest event status to the record status. The Worker has no "failed" status, so a failed
// quest gives no write.
func TaskTarget(event string) string {
	switch event {
	case "started":
		return "in_progress"
	case "finished":
		return "done"
	}
	return ""
}

// AllowTask applies the never-downgrade rule: not_started -> in_progress -> done. A "blocked" record was
// set by the player, so only "done" can replace it.
func AllowTask(current, target string) bool {
	switch target {
	case "in_progress":
		return current == "" || current == "not_started"
	case "done":
		return current != "done"
	}
	return false
}

// MergeLevel puts a new player level into the levels note. It keeps every other field (ll, side) and
// only raises the level. ok is false when nothing changes.
func MergeLevel(note string, level int) (string, bool) {
	if level < 1 || level > 100 {
		return note, false
	}
	v := map[string]json.RawMessage{}
	if strings.TrimSpace(note) != "" {
		if err := json.Unmarshal([]byte(note), &v); err != nil || v == nil {
			// Not a JSON object: never replace data that we cannot read.
			return note, false
		}
	}
	var cur float64
	if raw, ok := v["level"]; ok {
		_ = json.Unmarshal(raw, &cur)
	}
	if float64(level) <= cur {
		return note, false
	}
	v["level"], _ = json.Marshal(level)
	b, err := json.Marshal(v)
	if err != nil || len(b) > MaxNote {
		return note, false
	}
	return string(b), true
}
