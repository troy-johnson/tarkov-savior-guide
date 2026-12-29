package app

import (
	_ "embed"
	"encoding/json"
	"html/template"
	"net/http"
	"strings"
	"time"

	"github.com/troy-johnson/tarkov-savior-guide/tray/raid"
	"github.com/troy-johnson/tarkov-savior-guide/tray/squad"
)

const (
	CatchUpURL   = SiteURL + "#/quests/catch-up"
	CatchUpLabel = "Catch up missed quests"
)

//go:generate go run ./gen
//go:embed location-ids.json
var locationIDsJSON []byte

var locationNames = func() map[string]string {
	var names map[string]string
	if err := json.Unmarshal(locationIDsJSON, &names); err != nil {
		panic(err)
	}
	return names
}()

func mapName(id string) string {
	key := strings.ToLower(strings.TrimSpace(id))
	if name := locationNames[key]; name != "" {
		return name
	}
	if name := locationNames[strings.ReplaceAll(key, " ", "-")]; name != "" {
		return name
	}
	return "Unknown map"
}

func (s Status) raidLabel() string {
	name := mapName(s.Map)
	switch s.RaidState {
	case raid.Matching:
		return "Queuing · " + name
	case raid.Loading:
		return "Loading · " + name
	case raid.InRaid:
		return "In raid · " + name
	case raid.Ended:
		return "Raid ended · " + name
	default:
		return "No raid yet"
	}
}

func (s Status) configured() bool {
	return s.Config.Squad != "" && s.Config.Player != ""
}

func (s Status) logsUnavailable() bool {
	return s.Config.LogsDir == "" || (s.Watcher.LogsDir == s.Config.LogsDir && s.Watcher.FolderUnavailable)
}

func (s Status) player(id string) (squad.Player, bool) {
	for _, p := range s.Squad.Players {
		if p.ID == id && id != "" {
			return p, true
		}
	}
	return squad.Player{}, false
}

type statusMessage struct {
	headline string
	action   string
	link     string
}

func (s Status) message() statusMessage {
	_, hasPlayer := s.player(s.Config.Player)
	switch {
	case s.Config.Squad == "":
		return statusMessage{"No squad connected.", "Connect a squad", "/setup"}
	case s.Config.Player == "":
		return statusMessage{"No player selected.", "Choose your player", "/setup"}
	case s.Config.Paused:
		return statusMessage{"Paused. Exfil is not reading or sending game data.", "Resume", ""}
	case s.Squad.State == squad.StateNotFound:
		return statusMessage{"Squad not found.", "Check the invite link", "/settings#invite"}
	case s.Connected && !hasPlayer:
		return statusMessage{"Your player is no longer in the squad.", "Choose your player", "/settings#player"}
	case s.logsUnavailable():
		return statusMessage{"Exfil cannot find or open the Logs folder.", "Choose the Logs folder", "/settings#logsDir"}
	case s.Squad.State == squad.StateOffline:
		return statusMessage{"Exfil is offline. Check your connection; Exfil retries automatically.", "", ""}
	case !s.Connected:
		return statusMessage{"Connecting to your squad. Exfil will try again if it cannot connect.", "", ""}
	case s.Watcher.WaitingForSession:
		return statusMessage{"No game logs yet. Start the game to create them.", "", ""}
	case s.Watcher.Err != "":
		return statusMessage{"Exfil cannot read the game logs.", "Check the Logs folder", "/settings#logsDir"}
	case s.Watcher.Session == "" || s.Watcher.LogsDir != s.Config.LogsDir:
		return statusMessage{"Connected. Checking for game logs.", "", ""}
	default:
		return statusMessage{"Connected. Reading the game logs.", "", ""}
	}
}

func (s Status) questResult(q recentQuest) string {
	switch q.reason {
	case "":
		return "Sent"
	case "waiting for current squad progress":
		switch {
		case s.Config.Paused:
			return "Waiting to resume"
		case !s.Connected:
			return "Waiting for connection"
		default:
			return "Waiting to send"
		}
	case "quest is already done":
		return "Already done on the site"
	case "quest already has this status":
		if q.Change == "finished" {
			return "Already done on the site"
		}
		return "Already up to date on the site"
	case "same or newer squad progress":
		return "Skipped: same or newer progress on the site"
	case "would not move quest progress forward", "quest already has the final status":
		return "Skipped: kept progress on the site"
	case "another quest event has the same status":
		return "Skipped: duplicate quest change"
	case "a recovered start cannot reopen a failed quest":
		return "Skipped: the quest already failed"
	case "squad progress has an unreadable update time":
		return "Skipped: the site update time was unclear"
	case "a later quest event superseded it":
		return "Skipped: a later quest event replaced it"
	case "choose your squad and player in the settings":
		return "Waiting for squad setup"
	default:
		return "Skipped: " + q.reason
	}
}

//go:embed pages.html
var pagesHTML string

var pages = template.Must(template.New("").Funcs(template.FuncMap{
	"clock":  func(t time.Time) string { return t.Local().Format("15:04") },
	"result": Status.questResult,
	"questChange": func(change string) string {
		switch change {
		case "started":
			return "Started"
		case "finished":
			return "Finished"
		case "failed":
			return "Failed"
		default:
			return "Changed"
		}
	},
}).Parse(pagesHTML))

type pageData struct {
	Token        string
	Page         string
	Msg          string
	Notice       string
	Invite       string
	Browse       bool
	AdvancedOpen bool
	S            Status
	PlayerName   string
	Status       string
	Action       string
	ActionURL    string
	Raid         string
	CatchUpLabel string
}

func (s *Server) page(w http.ResponseWriter, r *http.Request) {
	st := s.App.Status()
	params := r.URL.Query()
	page := strings.TrimPrefix(r.URL.Path, "/")
	if page == "" || (!st.configured() && page != "setup") {
		dest := "/status"
		if !st.configured() {
			dest = "/setup"
		}
		s.redirect(w, r, dest, "", nil)
		return
	}
	if page == "setup" {
		switch {
		case st.Config.Squad == "" || (!st.configured() && params.Get("step") == "squad"):
			page = "connect"
		case st.Config.Player == "":
			page = "player"
		case params.Get("step") == "logs":
			page = "logs"
		case params.Get("step") == "done":
			page = "done"
		default:
			s.redirect(w, r, "/status", "", nil)
			return
		}
	}
	message := st.message()
	d := pageData{
		Token: s.token, Page: page, Msg: params.Get("msg"), S: st,
		Browse: s.App.PickFolder != nil, AdvancedOpen: params.Get("logs") == "1",
		PlayerName: st.Config.PlayerName, Status: message.headline, Action: message.action,
		Raid: st.raidLabel(), CatchUpLabel: CatchUpLabel,
	}
	if p, ok := st.player(st.Config.Player); ok {
		d.PlayerName = p.Name
	}
	if message.link != "" {
		path, anchor, _ := strings.Cut(message.link, "#")
		d.ActionURL = s.URL(path)
		if anchor != "" { // The field is in the Advanced section, so open it.
			d.ActionURL += "&logs=1#" + anchor
		}
	}
	if s.App.Notice != nil {
		d.Notice = s.App.Notice()
	}
	if st.Config.Squad != "" {
		d.Invite = SiteURL + "#/join/" + st.Config.Squad
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	if err := pages.ExecuteTemplate(w, page, d); err != nil {
		http.Error(w, "Exfil could not show this page.", http.StatusInternalServerError)
	}
}
