package logparse

import (
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
	"time"
)

// Kind is the type of a parsed event.
type Kind string

const (
	SessionMode     Kind = "session_mode"     // "Session mode: Regular"
	MapLoading      Kind = "map_loading"      // "scene preset path:maps/....bundle": the map starts to load
	LocationLoaded  Kind = "location_loaded"  // the map is loaded; the game looks for a match
	MatchConfirmed  Kind = "match_confirmed"  // notification UserConfirmed: a server is found
	RaidCreated     Kind = "raid_created"     // "TRACE-NetworkGameCreate profileStatus: ... Location: X"
	GameStarting    Kind = "game_starting"    // the countdown starts
	GameStarted     Kind = "game_started"     // the raid starts
	MatchingAborted Kind = "matching_aborted" // the player stopped the search
	MatchOver       Kind = "match_over"       // notification UserMatchOver: the raid is over
	BackToMenu      Kind = "back_to_menu"     // "Init: pstrGameVersion": the game shows the main menu
	TaskChanged     Kind = "task"             // notification ChatMessageReceived with message.type 10, 11 or 12
	MemberReady     Kind = "member_ready"     // notification GroupMatchRaidReady
	FormatError     Kind = "format_error"     // a known entry with a body that the parser could not read
)

// Task statuses from message.type.
const (
	TaskStarted  = "started"
	TaskFailed   = "failed"
	TaskFinished = "finished"
)

// Event is one parsed event. It holds no raw log text and no profile or account ids.
type Event struct {
	Kind     Kind
	Time     time.Time
	Mode     string // SessionMode: "regular", "pve", "seasonal" or "unknown"
	RawMode  string // SessionMode: the value from the log, for the status page
	Map      string // game location id, for example "bigmap"
	Exit     string // MatchOver: exit status when the log has one
	TaskID   string // TaskChanged
	Status   string // TaskChanged: started, failed or finished
	Nickname string // MemberReady: in-game name of the player who is ready
	Level    int    // MemberReady
	Side     string // MemberReady
	Detail   string // FormatError: which entry failed
}

// ModeFromLog maps a "Session mode:" value to a play mode.
func ModeFromLog(raw string) string {
	switch strings.ToLower(raw) {
	case "regular", "pvp":
		return "regular"
	case "pve":
		return "pve"
	case "pvpseason", "seasonal", "szn":
		return "seasonal"
	}
	return "unknown"
}

var (
	modeRe     = regexp.MustCompile(`Session mode: ([A-Za-z0-9_]+)`)
	sceneRe    = regexp.MustCompile(`scene preset path:(maps/[A-Za-z0-9_]+\.bundle)`)
	locationRe = regexp.MustCompile(`Location: ([^,']+)`)
	taskIDRe   = regexp.MustCompile(`^[a-f0-9]{24}$`)
)

const notificationPrefix = "Got notification | "

// Parse turns one entry into zero or more events. Unknown entries give no event.
func Parse(e Entry) []Event {
	msg := e.Message
	ev := Event{Time: e.Time}
	one := func(k Kind) []Event { ev.Kind = k; return []Event{ev} }

	if strings.HasPrefix(msg, notificationPrefix) {
		return parseNotification(strings.TrimSpace(msg[len(notificationPrefix):]), e.Body, ev)
	}
	switch {
	case strings.HasPrefix(msg, "Session mode: "):
		m := modeRe.FindStringSubmatch(msg)
		if m == nil {
			return nil
		}
		ev.RawMode, ev.Mode = m[1], ModeFromLog(m[1])
		return one(SessionMode)
	case strings.HasPrefix(msg, "scene preset path:"):
		if m := sceneRe.FindStringSubmatch(msg); m != nil {
			ev.Map = MapFromScene(m[1])
		}
		return one(MapLoading)
	case strings.HasPrefix(msg, "LocationLoaded"):
		return one(LocationLoaded)
	case strings.HasPrefix(msg, "TRACE-NetworkGameCreate profileStatus"):
		if m := locationRe.FindStringSubmatch(msg); m != nil {
			ev.Map = NormalizeMap(m[1])
		}
		return one(RaidCreated)
	case strings.HasPrefix(msg, "GameStarting"):
		return one(GameStarting)
	case strings.HasPrefix(msg, "GameStarted"):
		return one(GameStarted)
	case strings.HasPrefix(msg, "Network game matching aborted"), strings.HasPrefix(msg, "Network game matching cancelled"):
		return one(MatchingAborted)
	case strings.HasPrefix(msg, "Init: pstrGameVersion"):
		return one(BackToMenu)
	}
	return nil
}

func parseNotification(name, body string, ev Event) []Event {
	fail := func() []Event {
		ev.Kind, ev.Detail = FormatError, name
		return []Event{ev}
	}
	switch name {
	case "ChatMessageReceived":
		var v struct {
			Message struct {
				Type       int    `json:"type"`
				TemplateID string `json:"templateId"`
			} `json:"message"`
		}
		if json.Unmarshal([]byte(body), &v) != nil {
			return fail()
		}
		status := map[int]string{10: TaskStarted, 11: TaskFailed, 12: TaskFinished}[v.Message.Type]
		if status == "" {
			return nil // trader, flea, insurance or player messages
		}
		id, _, _ := strings.Cut(v.Message.TemplateID, " ")
		if !taskIDRe.MatchString(id) {
			return fail()
		}
		ev.Kind, ev.TaskID, ev.Status = TaskChanged, id, status
		return []Event{ev}
	case "UserConfirmed", "UserMatchOver":
		var v map[string]any
		if json.Unmarshal([]byte(body), &v) != nil {
			return fail()
		}
		loc, _ := v["location"].(string)
		ev.Map = NormalizeMap(loc)
		if name == "UserConfirmed" {
			ev.Kind = MatchConfirmed
			return []Event{ev}
		}
		ev.Kind, ev.Exit = MatchOver, exitFrom(v)
		return []Event{ev}
	case "GroupMatchRaidReady":
		type info struct {
			Nickname string `json:"Nickname"`
			Level    int    `json:"Level"`
			Side     string `json:"Side"`
		}
		var v struct {
			ExtendedProfile struct {
				Info info `json:"Info"`
				PVR  struct {
					Info info `json:"Info"`
				} `json:"PlayerVisualRepresentation"`
			} `json:"extendedProfile"`
		}
		if json.Unmarshal([]byte(body), &v) != nil {
			return fail()
		}
		i := v.ExtendedProfile.Info
		if i.Level == 0 {
			i.Level = v.ExtendedProfile.PVR.Info.Level
		}
		if i.Nickname == "" {
			i.Nickname = v.ExtendedProfile.PVR.Info.Nickname
		}
		if i.Level < 1 || i.Level > 100 {
			return fail()
		}
		ev.Kind, ev.Nickname, ev.Level, ev.Side = MemberReady, i.Nickname, i.Level, i.Side
		return []Event{ev}
	}
	return nil
}

// The UserMatchOver samples we know have no exit field. Read one if a later game version adds it.
func exitFrom(v map[string]any) string {
	for _, k := range []string{"exitStatus", "exit_status", "result"} {
		if s, ok := v[k].(string); ok {
			switch s = strings.ToLower(s); s {
			case "survived", "killed", "left", "runner", "missinginaction", "transit":
				return s
			}
		}
	}
	return ""
}

// String describes the event in plain words for the status page.
func (e Event) String() string {
	m := e.Map
	if m == "" {
		m = "unknown map"
	}
	switch e.Kind {
	case SessionMode:
		return fmt.Sprintf("Game mode: %s (%s)", e.Mode, e.RawMode)
	case MapLoading:
		return "Map selected: " + m
	case LocationLoaded:
		return "Map loaded, looking for a match"
	case MatchConfirmed:
		return "Match found: " + m
	case RaidCreated:
		return "Loading into raid: " + m
	case GameStarting:
		return "Raid countdown started"
	case GameStarted:
		return "Raid started"
	case MatchingAborted:
		return "Matching stopped"
	case MatchOver:
		if e.Exit != "" {
			return fmt.Sprintf("Raid over on %s (%s)", m, e.Exit)
		}
		return "Raid over on " + m
	case BackToMenu:
		return "Back in the main menu"
	case TaskChanged:
		return fmt.Sprintf("Quest %s: %s", e.Status, e.TaskID)
	case MemberReady:
		return fmt.Sprintf("Group member ready: %s, level %d", e.Nickname, e.Level)
	case FormatError:
		return "Could not read a " + e.Detail + " entry (the log format may have changed)"
	}
	return string(e.Kind)
}
