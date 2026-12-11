// Package app connects the log watcher, the raid tracker and the squad client, and serves the settings page.
package app

import (
	"context"
	"fmt"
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
	Time time.Time
	Text string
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
	formatError  int
	ctx          context.Context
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
	a.watch.OnSession = a.handleSession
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
		c := a.Config()
		if !c.SharePositions || c.Paused {
			a.shots.Reset() // when it is turned on again, older screenshots do not count
			continue
		}
		for _, name := range a.shots.Poll() {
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
	c.SetPlayer(a.cfg.Player)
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
	a.cfg = next
	if !next.SharePositions && a.tracker.Pos != nil {
		a.tracker.Pos = nil
		a.sendLiveLocked()
	}
	if next.Squad != prev.Squad || next.Server != prev.Server {
		a.restartClientLocked()
	} else if a.client != nil {
		a.client.SetPlayer(next.Player)
	}
	a.mu.Unlock()
	a.watch.SetDir(next.LogsDir)
	a.watch.SetPaused(next.Paused)
	a.shots.SetDir(shotsDir(next))
	defer a.changed()
	if err := config.Save(a.ConfigPath, next); err != nil {
		return fmt.Errorf("could not save the settings: %w", err)
	}
	if next.StartWithOS != prev.StartWithOS && a.SetAutostart != nil {
		if err := a.SetAutostart(next.StartWithOS); err != nil {
			return fmt.Errorf("could not change start with Windows: %w", err)
		}
	}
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

func (a *App) handleSession(name string) {
	defer a.changed()
	a.mu.Lock()
	defer a.mu.Unlock()
	a.show(time.Now(), "New game session")
	if a.tracker.GameRestarted(time.Now()) {
		a.sendLiveLocked()
	}
}

func (a *App) handleBatch(b watcher.Batch) {
	defer a.changed()
	a.mu.Lock()
	defer a.mu.Unlock()
	for _, entry := range b.Entries {
		for _, e := range logparse.Parse(entry) {
			if b.Initial {
				// Old lines from before the start: use only the game mode.
				if e.Kind == logparse.SessionMode {
					a.tracker.Apply(e)
				}
				continue
			}
			a.handleEventLocked(e)
		}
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
	case logparse.TaskChanged:
		text = fmt.Sprintf("Quest %s: %s", e.Status, tasks.Name(e.TaskID))
		text += a.queueTaskLocked(e)
	}
	a.show(e.Time, text)
	if a.tracker.Apply(e) {
		a.sendLiveLocked()
	}
}

func (a *App) queueTaskLocked(e logparse.Event) string {
	target := squad.TaskTarget(e.Status)
	switch {
	case target == "":
		return ""
	case !tasks.Known(e.TaskID):
		return " (not sent: not in the site's quest list)"
	}
	key, ok := squad.TaskKey(a.tracker.Mode, e.TaskID)
	if !ok {
		return " (not sent: game mode unknown)"
	}
	if a.client == nil || a.cfg.Player == "" {
		return " (not sent: choose your squad and player in the settings)"
	}
	a.client.QueueTask(key, target)
	return ""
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
	return !s.Config.Paused && s.Config.Squad != "" && s.Config.Player != "" && s.Connected &&
		s.Watcher.Err == "" && s.Watcher.Session != ""
}

// Summary is a short status line for the tray menu and tooltip.
func (a *App) Summary() string {
	s := a.Status()
	var parts []string
	switch {
	case s.Config.Paused:
		parts = append(parts, "Paused")
	case s.Config.Squad == "":
		parts = append(parts, "No squad")
	case s.Connected && s.Config.Player == "":
		parts = append(parts, "Choose your player")
	case s.Connected:
		parts = append(parts, "Connected")
	default:
		parts = append(parts, "Offline")
	}
	switch s.RaidState {
	case raid.InRaid:
		parts = append(parts, "in raid "+s.Map)
	case raid.Loading, raid.Matching:
		parts = append(parts, s.RaidState+" "+s.Map)
	}
	if s.Watcher.Err != "" {
		parts = append(parts, "logs: problem")
	}
	return strings.TrimSpace(strings.Join(parts, " · "))
}
