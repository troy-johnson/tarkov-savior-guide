// Package app connects the log watcher, the raid tracker and the squad client, and serves the settings page.
package app

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/troy-johnson/tarkov-savior-guide/tray/config"
	"github.com/troy-johnson/tarkov-savior-guide/tray/logparse"
	"github.com/troy-johnson/tarkov-savior-guide/tray/raid"
	"github.com/troy-johnson/tarkov-savior-guide/tray/screenshots"
	"github.com/troy-johnson/tarkov-savior-guide/tray/squad"
	"github.com/troy-johnson/tarkov-savior-guide/tray/tasks"
	"github.com/troy-johnson/tarkov-savior-guide/tray/watcher"
)

// SiteURL is the Exfil site that "Open Exfil" opens.
const SiteURL = "https://troy-johnson.github.io/tarkov-savior-guide/"

// Shown is one line on the status page: a parsed event in plain words, never a raw log line.
type Shown struct {
	Time  time.Time
	Text  string
	quest questEventID
}

type questEventID struct {
	at                  int64
	session, id, status string
}

type recentQuest struct {
	id        questEventID
	Time      time.Time
	Name      string
	Change    string
	Recovered bool
	reason    string
}

type loggedEvent struct {
	logparse.Event
	recovered bool
}

const keepEvents = 20

// App is the running tray app.
type App struct {
	ConfigPath string
	// OnChange is called when the status changes (for the tray tooltip).
	OnChange func()
	// SetAutostart turns "start with Windows" on or off. It is nil on other systems.
	SetAutostart func(on bool) error
	// PickFolder shows the system's folder dialog and returns the chosen folder, or "" when the user
	// cancels. It is nil on other systems; then the settings page has no "Browse…" buttons.
	PickFolder func(title, start string) (string, error)
	// OpenURL opens a web address in the default browser. It is nil in tests.
	OpenURL func(u string)
	// Notice is an optional line at the top of the settings and status pages.
	Notice func() string

	mu    sync.Mutex
	cfg   config.Config
	watch *watcher.Watcher
	shots *screenshots.Watcher
	// ShotInterval is how often the screenshots folder is listed while positions are on.
	ShotInterval time.Duration
	client       *squad.Client
	stopClient   context.CancelFunc
	tracker      raid.Tracker
	events       []Shown
	recentQuests []recentQuest
	formatError  int
	ctx          context.Context
	logSession   string
	modes        []logparse.Event
	questSeen    map[questEventID]bool
	questQueued  map[questEventID]bool
	questEpoch   uint64
}

// New makes the app from saved settings.
func New(path string, cfg config.Config) *App {
	a := &App{ConfigPath: path, cfg: cfg}
	if a.cfg.LogsDir == "" {
		a.cfg.LogsDir = watcher.FindLogsDir()
	}
	a.watch = watcher.New(a.cfg.LogsDir)
	a.watch.SetPaused(cfg.Paused)
	a.watch.OnBatch = a.handleBatch
	a.shots = screenshots.NewWatcher(shotsDir(a.cfg))
	a.ShotInterval = 2 * time.Second
	return a
}

func shotsDir(c config.Config) string {
	if c.ScreenshotsDir != "" {
		return c.ScreenshotsDir
	}
	return screenshots.DefaultDir()
}

// Run starts the watcher and the squad connection, and blocks until the context ends.
func (a *App) Run(ctx context.Context) {
	a.mu.Lock()
	a.ctx = ctx
	a.restartClientLocked()
	a.mu.Unlock()
	go a.runShots(ctx)
	a.watch.Run(ctx)
}

// runShots lists the screenshots folder, only while "Share my position from screenshots" is on.
func (a *App) runShots(ctx context.Context) {
	tick := time.NewTicker(a.ShotInterval)
	defer tick.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
		}
		a.mu.Lock()
		if !a.cfg.SharePositions || a.cfg.Paused {
			a.shots.Reset() // when it is turned on again, older screenshots do not count
			a.mu.Unlock()
			continue
		}
		names := a.shots.Poll()
		a.mu.Unlock()
		for _, name := range names {
			a.handleScreenshot(name, time.Now())
		}
	}
}

func (a *App) handleScreenshot(name string, now time.Time) {
	p, ok := screenshots.ParseName(name)
	if !ok {
		return // a screenshot without a position, or another file
	}
	defer a.changed()
	a.mu.Lock()
	defer a.mu.Unlock()
	if !a.cfg.SharePositions || a.cfg.Paused {
		return
	}
	if !a.tracker.SetPos(raid.Pos{X: p.X, Y: p.Y, Z: p.Z, At: now}) {
		a.show(now, "Screenshot position not shared: no raid in progress")
		return
	}
	a.show(now, fmt.Sprintf("Position shared from a screenshot (%.0f, %.0f)", p.X, p.Z))
	a.sendLiveLocked()
}

// Config returns a copy of the settings.
func (a *App) Config() config.Config {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.cfg
}

func (a *App) server() string {
	if a.cfg.Server != "" && squad.AllowedServer(a.cfg.Server) {
		return a.cfg.Server
	}
	return squad.DefaultServer
}

// restartClientLocked opens a new squad connection for the current settings. Call it with a.mu held.
func (a *App) restartClientLocked() {
	if a.stopClient != nil {
		a.stopClient()
		a.stopClient, a.client = nil, nil
	}
	if a.cfg.Squad == "" || a.ctx == nil {
		return
	}
	c := squad.New(a.server(), a.cfg.Squad)
	c.OnChange = a.changed
	c.OnSnapshot = func() {
		a.mu.Lock()
		defer a.mu.Unlock()
		if a.client == c {
			a.retryQuestsLocked()
		}
	}
	c.SetPlayer(a.cfg.Player)
	c.SetPaused(a.cfg.Paused)
	ctx, cancel := context.WithCancel(a.ctx)
	a.client, a.stopClient = c, cancel
	go c.Run(ctx)
}

// Apply saves new settings and applies them.
func (a *App) Apply(next config.Config) error {
	if next.LogsDir == "" {
		next.LogsDir = watcher.FindLogsDir() // empty means: find it again
	}
	a.mu.Lock()
	prev := a.cfg
	if next.Server != "" && !squad.AllowedServer(next.Server) {
		a.mu.Unlock()
		return fmt.Errorf("server %q is not allowed", next.Server)
	}
	if next.Squad != prev.Squad {
		next.Player, next.PlayerName = "", ""
	}
	autostartChanged := next.StartWithOS != prev.StartWithOS && a.SetAutostart != nil
	if autostartChanged {
		if err := a.SetAutostart(next.StartWithOS); err != nil {
			a.mu.Unlock()
			return fmt.Errorf("could not change start with Windows: %w", err)
		}
	}
	if err := config.Save(a.ConfigPath, next); err != nil {
		if autostartChanged {
			err = errors.Join(err, a.SetAutostart(prev.StartWithOS))
		}
		a.mu.Unlock()
		return fmt.Errorf("could not save the settings: %w", err)
	}
	a.cfg = next
	a.watch.SetDir(next.LogsDir)
	a.watch.SetPaused(next.Paused)
	a.shots.SetDir(shotsDir(next))
	if next.Paused != prev.Paused {
		a.tracker = raid.Tracker{Mode: a.tracker.Mode}
		a.shots.Reset()
		if a.client != nil {
			a.client.SetPaused(next.Paused)
		}
	}
	if !next.SharePositions && a.tracker.Pos != nil {
		a.tracker.Pos = nil
		a.sendLiveLocked()
	}
	if next.Squad != prev.Squad || next.Server != prev.Server {
		a.restartClientLocked()
	} else if a.client != nil {
		a.client.SetPlayer(next.Player)
		if next.LogsDir != prev.LogsDir {
			a.client.ClearLogTasks()
		}
	}
	if next.Player != prev.Player || next.Squad != prev.Squad || next.Server != prev.Server ||
		next.Paused != prev.Paused || next.LogsDir != prev.LogsDir {
		a.retryQuestsLocked()
	}
	a.mu.Unlock()
	a.changed()
	return nil
}

// TogglePause pauses or resumes reading and sending.
func (a *App) TogglePause() bool {
	c := a.Config()
	c.Paused = !c.Paused
	_ = a.Apply(c)
	return c.Paused
}

func (a *App) changed() {
	if a.OnChange != nil {
		a.OnChange()
	}
}

func (a *App) show(t time.Time, text string) {
	a.events = append(a.events, Shown{Time: t, Text: text})
	if len(a.events) > keepEvents {
		a.events = a.events[len(a.events)-keepEvents:]
	}
}

func (a *App) retryQuestsLocked() {
	a.questEpoch++
	clear(a.questQueued)
	a.watch.RequestRecovery()
}

func (a *App) handleBatch(b watcher.Batch) {
	defer a.changed()
	var rejected []squad.TaskChange
	defer func() {
		for _, change := range rejected {
			change.Result("waiting for current squad progress")
		}
	}()
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.cfg.Paused || !a.watch.Current(b) {
		return
	}
	if b.Session != a.logSession {
		for i := range a.recentQuests {
			if a.recentQuests[i].reason == "waiting for current squad progress" {
				a.recentQuests[i].reason = "the game started a new log session"
			}
		}
		a.logSession, a.modes = b.Session, nil
		a.questEpoch++
		a.questSeen = map[questEventID]bool{}
		a.questQueued = map[questEventID]bool{}
		if a.client != nil {
			a.client.ClearLogTasks()
		}
		if b.NewSession {
			a.show(time.Now(), "New game session")
			if a.tracker.GameRestarted(time.Now()) {
				a.sendLiveLocked()
			}
		}
		a.tracker.Mode = ""
	}
	if b.History != nil {
		a.modes = nil
	}
	// A recovery scan can overlap the live tail. Use the live copy of an overlapping event.
	liveTasks := map[questEventID]bool{}
	var live []loggedEvent
	for _, entry := range b.Entries {
		for _, e := range logparse.Parse(entry) {
			if entry.Historical && !e.IsQuestHistory() {
				continue
			}
			if !entry.Historical && e.Kind == logparse.TaskChanged {
				liveTasks[a.questID(e)] = true
			}
			live = append(live, loggedEvent{Event: e, recovered: entry.Historical})
		}
	}
	var parsed []loggedEvent
	for _, e := range b.History {
		if e.Kind != logparse.TaskChanged || !liveTasks[a.questID(e)] {
			parsed = append(parsed, loggedEvent{Event: e, recovered: true})
		}
	}
	parsed = append(parsed, live...)
	sort.SliceStable(parsed, func(i, j int) bool { return parsed[i].Time.Before(parsed[j].Time) })
	knownModes := make(map[logparse.Event]bool, len(a.modes))
	for _, mode := range a.modes {
		knownModes[mode] = true
	}
	for _, event := range parsed {
		if event.Kind == logparse.SessionMode && !knownModes[event.Event] {
			a.modes = append(a.modes, event.Event)
			knownModes[event.Event] = true
		}
	}
	sort.SliceStable(a.modes, func(i, j int) bool { return a.modes[i].Time.Before(a.modes[j].Time) })
	var changes []squad.TaskChange
	for _, event := range parsed {
		e := event.Event
		switch {
		case e.Kind == logparse.TaskChanged:
			if change, ok := a.taskChangeLocked(e, event.recovered); ok {
				changes = append(changes, change)
			}
		case e.Kind == logparse.FormatError && e.Detail == "ChatMessageReceived":
			// Use the same identity on a repeated recovery so the format warning is not duplicated.
			id := questEventID{at: e.Time.UnixNano(), session: a.logSession, status: e.Detail}
			if !a.questSeen[id] {
				a.formatError++
				a.showQuestLocked(id, e.Time, e.String())
			}
		case !event.recovered:
			a.tracker.Mode = a.modeAt(e.Time)
			a.handleEventLocked(e)
		}
	}
	if len(a.modes) > 0 {
		a.tracker.Mode = a.modes[len(a.modes)-1].Mode
	}
	if len(changes) > 0 && !a.client.QueueTasks(changes) {
		rejected = changes
	}
}

func (a *App) handleEventLocked(e logparse.Event) {
	text := e.String()
	switch e.Kind {
	case logparse.FormatError:
		a.formatError++
	case logparse.SessionMode:
		if _, ok := squad.ModePrefix(e.Mode); !ok {
			text += ": quests are not sent in this mode"
		}
	}
	a.show(e.Time, text)
	if a.tracker.Apply(e) {
		a.sendLiveLocked()
	}
}

func (a *App) questID(e logparse.Event) questEventID {
	return questEventID{e.Time.UnixNano(), a.logSession, e.TaskID, e.Status}
}

func (a *App) modeAt(at time.Time) string {
	i := sort.Search(len(a.modes), func(i int) bool { return a.modes[i].Time.After(at) })
	if i > 0 {
		return a.modes[i-1].Mode
	}
	return ""
}

func (a *App) taskChangeLocked(e logparse.Event, recovered bool) (squad.TaskChange, bool) {
	id := a.questID(e)
	// Recovery and live tailing can overlap on reconnect or rotation.
	if a.questQueued[id] {
		return squad.TaskChange{}, false
	}
	text := fmt.Sprintf("Quest %s: %s", e.Status, tasks.Name(e.TaskID))
	if recovered {
		text += " (found in this session's log)"
	}
	show := func(reason string) {
		isNew := !a.questSeen[id]
		line := text
		if reason != "" {
			line += " (not sent: " + reason + ")"
		}
		a.showQuestLocked(id, e.Time, line)
		a.showQuestResult(recentQuest{id, e.Time, tasks.Name(e.TaskID), e.Status, recovered, reason}, isNew)
	}
	key, knownMode := squad.TaskKey(a.modeAt(e.Time), e.TaskID)
	switch {
	case !tasks.Known(e.TaskID):
		show("not in the site's quest list")
	case !knownMode:
		show("game mode unknown")
	case a.client == nil || a.cfg.Player == "":
		show("choose your squad and player in the settings")
	default:
		a.questQueued[id] = true
		show("waiting for current squad progress")
		epoch := a.questEpoch
		return squad.TaskChange{Key: key, Target: squad.TaskTarget(e.Status), At: e.Time, Recovered: recovered, Result: func(reason string) {
			a.mu.Lock()
			if epoch == a.questEpoch {
				show(reason)
			}
			a.mu.Unlock()
		}}, true
	}
	return squad.TaskChange{}, false
}

func (a *App) showQuestResult(q recentQuest, isNew bool) {
	for i := range a.recentQuests {
		if a.recentQuests[i].id == q.id {
			a.recentQuests[i] = q
			return
		}
	}
	if !isNew {
		return
	}
	a.recentQuests = append(a.recentQuests, q)
	sort.SliceStable(a.recentQuests, func(i, j int) bool {
		return a.recentQuests[i].Time.After(a.recentQuests[j].Time)
	})
	if len(a.recentQuests) > keepEvents {
		a.recentQuests = a.recentQuests[:keepEvents]
	}
}

func (a *App) showQuestLocked(id questEventID, at time.Time, text string) {
	if !a.questSeen[id] {
		a.show(at, text)
		a.events[len(a.events)-1].quest = id
		a.questSeen[id] = true
		return
	}
	for i := range a.events {
		if a.events[i].quest == id {
			a.events[i].Text = text
			return
		}
	}
}

func (a *App) sendLiveLocked() {
	note := a.tracker.Note()
	if note == "" || a.client == nil || a.cfg.Paused {
		return
	}
	a.client.QueueLive(a.tracker.RecordStatus(), note)
}

// Status is everything the status page shows.
type Status struct {
	Config       config.Config
	Watcher      watcher.Status
	Squad        squad.Info
	Connected    bool
	RaidState    string
	Map          string
	Mode         string
	GameActive   bool
	FormatErrors int
	Events       []Shown // newest first
	RecentQuests []recentQuest
	ShotsDir     string
	ShotsErr     string
	Quests       int
}

// Status returns a copy of the current status.
func (a *App) Status() Status {
	a.mu.Lock()
	defer a.mu.Unlock()
	s := Status{Config: a.cfg, Watcher: a.watch.Status(), RaidState: a.tracker.State, Map: a.tracker.Map, Mode: a.tracker.Mode, FormatErrors: a.formatError, Quests: tasks.Count()}
	if a.client != nil {
		s.Squad = a.client.Info()
		s.Connected = s.Squad.State == squad.StateLive
	}
	s.ShotsDir = a.shots.Dir()
	s.RecentQuests = append([]recentQuest(nil), a.recentQuests...)
	if a.cfg.SharePositions {
		s.ShotsErr = a.shots.Err()
	}
	s.GameActive = !s.Watcher.LastActivity.IsZero() && time.Since(s.Watcher.LastActivity) < 10*time.Minute
	for i := len(a.events) - 1; i >= 0; i-- {
		s.Events = append(s.Events, a.events[i])
	}
	return s
}

// Working is true when Exfil is connected to the squad as a player and reads a log session. The tray icon
// is green then, and grey when it is paused, offline, has no squad or player, or does not find the logs.
func (s Status) Working() bool {
	_, hasPlayer := s.player(s.Config.Player)
	return !s.Config.Paused && s.configured() && s.Connected && hasPlayer &&
		s.Watcher.LogsDir == s.Config.LogsDir && s.Watcher.Err == "" && s.Watcher.Session != ""
}

// Summary is a short status line for the tray menu and tooltip.
func (a *App) Summary() string {
	return strings.TrimSuffix(a.Status().message().headline, ".")
}
