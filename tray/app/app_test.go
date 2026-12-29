package app

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/troy-johnson/tarkov-savior-guide/tray/config"
	"github.com/troy-johnson/tarkov-savior-guide/tray/squad"
)

const testSquad = "TestSquadAAAAAAAAAAAAAAA"

// worker is a small stand-in for worker/src/index.ts. It keeps every set it gets.
type worker struct {
	mu           sync.Mutex
	recs         map[string]squad.Rec // "<player>/<key>"
	writes       map[string]int
	snapshotGate <-chan struct{}
	lastConn     *websocket.Conn
}

func (f *worker) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path != "/api/squads/"+testSquad+"/ws" {
		http.NotFound(w, r)
		return
	}
	c, err := websocket.Accept(w, r, nil)
	if err != nil {
		return
	}
	ctx := context.Background()
	if f.snapshotGate != nil {
		<-f.snapshotGate
	}
	f.mu.Lock()
	f.lastConn = c
	progress := map[string]map[string]squad.Rec{"p1": {}, "p2": {}}
	for key, rec := range f.recs {
		player, id, _ := strings.Cut(key, "/")
		progress[player][id] = rec
	}
	snap, _ := json.Marshal(map[string]any{"t": "state", "players": []squad.Player{{ID: "p1", Name: "Troy"}, {ID: "p2", Name: "Mate"}}, "progress": progress})
	f.mu.Unlock()
	c.Write(ctx, websocket.MessageText, snap)
	for {
		_, data, err := c.Read(ctx)
		if err != nil {
			return
		}
		var m struct {
			T       string               `json:"t"`
			Player  string               `json:"player"`
			Records map[string]squad.Rec `json:"records"`
		}
		if json.Unmarshal(data, &m) == nil && m.T == "set" {
			f.mu.Lock()
			for k, v := range m.Records {
				f.recs[m.Player+"/"+k] = v
				if f.writes != nil {
					f.writes[m.Player+"/"+k]++
				}
			}
			f.mu.Unlock()
			c.Write(ctx, websocket.MessageText, data)
		}
	}
}

func (f *worker) get(k string) squad.Rec {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.recs[k]
}

func wait(t *testing.T, what string, cond func() bool) {
	t.Helper()
	for end := time.Now().Add(8 * time.Second); time.Now().Before(end); time.Sleep(20 * time.Millisecond) {
		if cond() {
			return
		}
	}
	t.Fatalf("timed out: %s", what)
}

func appendLog(t *testing.T, path, text string) {
	t.Helper()
	f, err := os.OpenFile(path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		t.Fatal(err)
	}
	f.WriteString(text)
	f.Close()
}

const h = "2026-12-08 19:00:00.000|1.1.2.0.47010|Info|"

func TestEndToEnd(t *testing.T) {
	wk := &worker{recs: map[string]squad.Rec{}}
	srv := httptest.NewServer(wk)
	defer srv.Close()

	logs := t.TempDir()
	sess := filepath.Join(logs, "log_2026.12.08_18-59-00_1.1.2.0.47010")
	os.MkdirAll(sess, 0o755)
	app := filepath.Join(sess, "s application_000.log")
	notif := filepath.Join(sess, "s push-notifications_000.log")
	// Recover the current session's quest when a player is chosen.
	appendLog(t, app, h+"application|Session mode: PvpSeason\n"+h+"application|GameStarted:1 real:1 diff:0\n")
	appendLog(t, notif, h+"push-notifications|Got notification | ChatMessageReceived\n{\n  \"message\": {\"type\": 12, \"templateId\": \"5936d90786f7742b1420ba5b x\"}\n}\n")

	cfgPath := filepath.Join(t.TempDir(), "config.json")
	a := New(cfgPath, config.Config{LogsDir: logs, Server: "ws" + strings.TrimPrefix(srv.URL, "http")})
	a.watch.Interval = 50 * time.Millisecond
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go a.Run(ctx)

	s, err := Listen(a)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()

	// Settings: paste the invite link, then choose the player.
	post := func(form url.Values) *http.Response {
		form.Set("t", s.token)
		form.Set("logsDir", logs)
		resp, err := http.PostForm("http://"+s.host+"/save", form)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		return resp
	}
	post(url.Values{"invite": {"https://troy-johnson.github.io/tarkov-savior-guide/#/join/" + testSquad}})
	wait(t, "players", func() bool { return len(a.Status().Squad.Players) == 2 })
	post(url.Values{"invite": {testSquad}, "player": {"p1"}})
	if c := a.Config(); c.Player != "p1" || c.PlayerName != "Troy" || c.Squad != testSquad {
		t.Fatalf("config %+v", c)
	}
	if saved, _ := config.Load(cfgPath); saved.Player != "p1" || saved.SharePositions {
		t.Fatalf("saved %+v", saved)
	}
	wait(t, "quest taken before choosing a squad and player", func() bool {
		return wk.get("p1/seasonal--task-5936d90786f7742b1420ba5b").Status == "done"
	})

	// Live play.
	appendLog(t, app, h+"application|scene preset path:maps/woods_preset.bundle rcid:x\n")
	appendLog(t, notif, h+"push-notifications|Got notification | ChatMessageReceived\n{\n  \"message\": {\"type\": 10, \"templateId\": \"59674cd986f7744ab26e32f2 description\"}\n}\n")
	appendLog(t, notif, h+"push-notifications|Got notification | ChatMessageReceived\n{\n  \"message\": {\"type\": 12, \"templateId\": \"000000000000000000000000 x\"}\n}\n")
	appendLog(t, notif, h+"push-notifications|Got notification | ChatMessageReceived\n{\n  \"message\": {\"type\": 10, \"templateId\": \"5936da9e86f7742d65037edf description\"}\n}\n")
	appendLog(t, notif, h+"push-notifications|Got notification | ChatMessageReceived\n{\n  \"message\": {\"type\": 11, \"templateId\": \"5936da9e86f7742d65037edf failMessageText\"}\n}\n")
	appendLog(t, notif, h+"push-notifications|Got notification | GroupMatchRaidReady\n{\n  \"extendedProfile\": {\"Info\": {\"Nickname\": \"Mate\", \"Level\": 50}}\n}\n")
	wait(t, "quest and live raid", func() bool {
		return wk.get("p1/seasonal--task-59674cd986f7744ab26e32f2").Status == "in_progress" &&
			strings.Contains(wk.get("p1/live-raid").Note, `"map":"Woods"`) &&
			wk.get("p1/seasonal--task-5936da9e86f7742d65037edf").Status == "blocked"
	})
	if r := wk.get("p1/live-raid"); r.Status != "in_progress" || !strings.Contains(r.Note, `"mode":"seasonal"`) {
		t.Fatalf("live raid %+v", r)
	}
	if wk.get("p1/seasonal--task-000000000000000000000000").Status != "" {
		t.Fatal("sent an unknown quest")
	}
	if wk.get("p1/levels").Status != "" || wk.get("p1/seasonal--levels").Status != "" {
		t.Fatal("wrote a levels record")
	}

	// The status page shows parsed events, never raw lines, and needs the token.
	resp, _ := http.Get(s.URL("/status"))
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if !strings.Contains(string(body), "Quest started: Shootout Picnic") || strings.Contains(string(body), "templateId") || strings.Contains(string(body), "|Info|") {
		t.Fatalf("status page:\n%s", body)
	}
	for _, u := range []string{"http://" + s.host + "/status", "http://" + s.host + "/status?t=wrong"} {
		if r, _ := http.Get(u); r.StatusCode != http.StatusForbidden {
			t.Fatalf("%s: %d", u, r.StatusCode)
		}
	}
	req, _ := http.NewRequest("GET", s.URL("/status"), nil)
	req.Host = "evil.example.com"
	if r, _ := http.DefaultClient.Do(req); r.StatusCode != http.StatusForbidden {
		t.Fatalf("wrong host: %d", r.StatusCode)
	}
	if !strings.HasPrefix(s.host, "127.0.0.1:") {
		t.Fatalf("not loopback: %s", s.host)
	}

	// Pause: nothing more is sent.
	a.TogglePause()
	appendLog(t, app, h+"application|GameStarted:1 real:1 diff:0\n")
	time.Sleep(300 * time.Millisecond)
	if strings.Contains(wk.get("p1/live-raid").Note, "in_raid") {
		t.Fatal("sent while paused")
	}
	if !strings.HasPrefix(a.Summary(), "Paused") {
		t.Fatalf("summary %q", a.Summary())
	}
}

func TestRecoverCurrentSession(t *testing.T) {
	const (
		aquarius = "59689fbd86f7740d137ebfc4"
		picnic   = "59674cd986f7744ab26e32f2"
		debut    = "5936d90786f7742b1420ba5b"
		oldQuest = "5936da9e86f7742d65037edf"
	)
	gate := make(chan struct{})
	wk := &worker{
		snapshotGate: gate,
		recs: map[string]squad.Rec{
			"p1/task-" + debut:       {Status: "done", Note: "keep"},
			"p1/task-" + picnic:      {Status: "blocked", UpdatedAt: "2026-12-08T12:02:00.000Z"},
			"p1/pve--task-" + picnic: {Status: "not_started", Note: "hand edit", UpdatedAt: "2026-12-08T12:06:00.000Z"},
		},
		writes: map[string]int{},
	}
	srv := httptest.NewServer(wk)
	defer srv.Close()
	defer func() {
		select {
		case <-gate:
		default:
			close(gate)
		}
	}()
	logs := t.TempDir()
	old := filepath.Join(logs, "log_2026.12.07_18-59-00_1.1")
	current := filepath.Join(logs, "log_2026.12.08_18-59-00_1.1")
	for _, dir := range []string{old, current} {
		if err := os.Mkdir(dir, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	appLog := filepath.Join(current, "s application_000.log")
	trader := filepath.Join(current, "s push-notifications_001.log")
	header := func(minute int) string {
		return fmt.Sprintf("2026-12-08 19:%02d:00.000 +07:00|1.1|Info|", minute)
	}
	appLine := func(minute int, message string) string {
		return header(minute) + "application|" + message + "\n"
	}
	quest := func(path string, minute, typ int, id string) {
		appendLog(t, path, fmt.Sprintf("%spush-notifications|Got notification | ChatMessageReceived\n{\n\"message\":{\"type\":%d,\"templateId\":%q}\n}\n", header(minute), typ, id+" text"))
	}
	appendLog(t, filepath.Join(old, "s application_000.log"), appLine(0, "Session mode: Regular"))
	quest(filepath.Join(old, "s push-notifications_000.log"), 1, 10, oldQuest)
	appendLog(t, appLog, appLine(1, "Session mode: Regular")+appLine(4, "Session mode: Pve")+appLine(7, "Session mode: PvpSeason")+appLine(9, "scene preset path:maps/woods_preset.bundle")+appLine(10, "GameStarted:1"))
	rotated := filepath.Join(current, "s push-notifications_000.log")
	quest(rotated, 0, 10, oldQuest) // No mode yet.
	quest(rotated, 2, 10, aquarius)
	quest(rotated, 2, 10, debut)
	quest(rotated, 3, 10, picnic) // A replayed start cannot reopen a failed quest.
	quest(trader, 5, 10, picnic)
	quest(trader, 8, 10, aquarius)
	quest(trader, 8, 12, aquarius)

	cfg := config.Config{LogsDir: logs, Server: "ws" + strings.TrimPrefix(srv.URL, "http"), Squad: testSquad, Player: "p1"}
	path := filepath.Join(t.TempDir(), "config.json")
	start := func() (*App, func()) {
		a := New(path, cfg)
		a.watch.Interval = 25 * time.Millisecond
		ctx, cancel := context.WithCancel(context.Background())
		done := make(chan struct{})
		go func() { defer close(done); a.Run(ctx) }()
		stop := func() { cancel(); <-done }
		t.Cleanup(stop)
		return a, stop
	}
	count := func(key string) int {
		wk.mu.Lock()
		defer wk.mu.Unlock()
		return wk.writes["p1/"+key]
	}
	lines := func(a *App, text string) int {
		n := 0
		for _, event := range a.Status().Events {
			if strings.Contains(event.Text, text) {
				n++
			}
		}
		return n
	}
	a, stop := start()
	wait(t, "startup events before the snapshot", func() bool { return a.Status().Watcher.Session == filepath.Base(current) })
	if count("task-"+aquarius) != 0 {
		t.Fatal("wrote before receiving current squad progress")
	}
	close(gate)
	wait(t, "recovered rotated PvP quest and reduced Seasonal quest", func() bool {
		return wk.get("p1/task-"+aquarius).Status == "in_progress" &&
			wk.get("p1/seasonal--task-"+aquarius).Status == "done"
	})
	if count("seasonal--task-"+aquarius) != 1 || count("task-"+debut) != 0 ||
		count("task-"+picnic) != 0 || count("pve--task-"+picnic) != 0 ||
		count("task-"+oldQuest) != 0 || count("live-raid") != 0 {
		t.Fatal("recovery sent a duplicate, downgrade, newer hand edit, old session, unknown mode, or old raid")
	}
	wait(t, "recovery explanations", func() bool {
		return lines(a, "found in this session's log") > 0 && lines(a, "game mode unknown") == 1 &&
			lines(a, "newer squad progress") > 0
	})

	a.TogglePause()
	appendLog(t, appLog, appLine(11, "Session mode: Pve")+appLine(13, "GameStarted:1"))
	quest(trader, 12, 12, aquarius)
	// This raid notification starts while paused and finishes after resume.
	appendLog(t, trader, header(14)+"push-notifications|Got notification | UserMatchOver\n{\n")
	time.Sleep(100 * time.Millisecond)
	if count("pve--task-"+aquarius) != 0 || a.Status().Mode != "seasonal" {
		t.Fatal("read or wrote game data while paused")
	}
	a.TogglePause()
	wait(t, "quest recovered after pause", func() bool { return wk.get("p1/pve--task-"+aquarius).Status == "done" })
	appendLog(t, trader, "\"location\":\"Woods\"\n}\n")
	wait(t, "notification completion read", func() bool { return a.Status().GameActive })
	if count("live-raid") != 0 || a.Status().RaidState != "" ||
		lines(a, "Quest finished: Operation Aquarius") != 2 {
		t.Fatal("resume replayed an old raid or duplicated a recent quest line")
	}
	wk.mu.Lock()
	conn := wk.lastConn
	wk.mu.Unlock()
	conn.CloseNow()
	wait(t, "disconnected", func() bool { return !a.Status().Connected })
	quest(trader, 15, 10, oldQuest)
	wait(t, "offline quest explained", func() bool { return lines(a, "waiting for current squad progress") == 1 })
	wait(t, "offline quest recovered on reconnect", func() bool {
		return wk.get("p1/pve--task-"+oldQuest).Status == "in_progress"
	})
	if count("pve--task-"+oldQuest) != 1 || count("pve--task-"+aquarius) != 1 ||
		lines(a, "Quest finished: Operation Aquarius") != 2 || lines(a, "waiting for current squad progress") != 0 {
		t.Fatal("reconnect duplicated a write or a recent quest line")
	}
	stop()

	a, _ = start()
	wait(t, "restart checked existing progress", func() bool { return lines(a, "newer squad progress") > 0 && a.Status().Connected })
	if count("task-"+aquarius) != 1 || count("seasonal--task-"+aquarius) != 1 ||
		count("pve--task-"+aquarius) != 1 || count("live-raid") != 0 ||
		lines(a, "Quest finished: Operation Aquarius") != 2 {
		t.Fatal("restart replayed a write or duplicated a recent quest line")
	}
}

func TestRejectsOtherServer(t *testing.T) {
	a := New(filepath.Join(t.TempDir(), "c.json"), config.Config{})
	if err := a.Apply(config.Config{Server: "wss://example.com"}); err == nil {
		t.Fatal("want an error")
	}
}

func TestOpenSiteUsesFixedBrowserDestinations(t *testing.T) {
	var opened string
	a := &App{OpenURL: func(u string) { opened = u }}
	s := &Server{App: a, token: "secret", host: "127.0.0.1:12345"}
	for _, tc := range []struct {
		query string
		code  int
		want  string
	}{
		{"", http.StatusNoContent, SiteURL},
		{"&destination=catch-up", http.StatusNoContent, SiteURL + "#/quests/catch-up"},
		{"&destination=https://example.com", http.StatusNotFound, ""},
	} {
		opened = ""
		rec := httptest.NewRecorder()
		s.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, s.URL("/open-site")+tc.query, nil))
		if rec.Code != tc.code || opened != tc.want {
			t.Errorf("%q: status %d, opened %q", tc.query, rec.Code, opened)
		}
	}
}

func TestScreenshotPositions(t *testing.T) {
	wk := &worker{recs: map[string]squad.Rec{}}
	srv := httptest.NewServer(wk)
	defer srv.Close()
	logs, shots := t.TempDir(), t.TempDir()
	sess := filepath.Join(logs, "log_2026.12.08_18-59-00_1.1.2.0.47010")
	os.MkdirAll(sess, 0o755)
	appLog := filepath.Join(sess, "s application_000.log")
	appendLog(t, appLog, h+"application|Session mode: Regular\n")
	old := filepath.Join(shots, "2026-12-08[18-00]_1.00, 2.00, 3.00 (0).png")
	appendLog(t, old, "png")

	cfg := config.Config{LogsDir: logs, ScreenshotsDir: shots, Server: "ws" + strings.TrimPrefix(srv.URL, "http"), Squad: testSquad, Player: "p1"}
	a := New(filepath.Join(t.TempDir(), "c.json"), cfg)
	a.watch.Interval, a.ShotInterval = 50*time.Millisecond, 50*time.Millisecond
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go a.Run(ctx)
	wait(t, "connected", func() bool { return a.Status().Connected })
	shot := func(n int) {
		appendLog(t, filepath.Join(shots, "2026-12-08[19-0"+string(rune('0'+n))+"]_-10"+string(rune('0'+n))+".50, 4.00, 55.25_0.0, 0.7, 0.0, 0.7 (0).png"), "png")
	}

	// Off (the default): a screenshot in raid sends no position.
	appendLog(t, appLog, h+"application|scene preset path:maps/woods_preset.bundle rcid:x\n"+h+"application|GameStarted:1 real:1 diff:0\n")
	wait(t, "in raid", func() bool { return strings.Contains(wk.get("p1/live-raid").Note, "in_raid") })
	shot(1)
	time.Sleep(300 * time.Millisecond)
	if !strings.Contains(wk.get("p1/live-raid").Note, `"pos":null`) {
		t.Fatalf("position sent while off: %s", wk.get("p1/live-raid").Note)
	}

	// On: only screenshots taken after that count.
	cfg.SharePositions = true
	if err := a.Apply(cfg); err != nil {
		t.Fatal(err)
	}
	time.Sleep(200 * time.Millisecond)
	if !strings.Contains(wk.get("p1/live-raid").Note, `"pos":null`) {
		t.Fatal("an older screenshot counted")
	}
	shot(2)
	wait(t, "position", func() bool { return strings.Contains(wk.get("p1/live-raid").Note, `"x":-102.5,"y":4,"z":55.25`) })

	// Raid over: the position is cleared.
	appendLog(t, appLog, h+"application|Init: pstrGameVersion: Escape from Tarkov 1.1.2.0.47010\n")
	wait(t, "ended", func() bool {
		n := wk.get("p1/live-raid").Note
		return strings.Contains(n, `"state":"ended"`) && strings.Contains(n, `"pos":null`)
	})
	// Not in raid: not shared.
	shot(3)
	wait(t, "not shared event", func() bool {
		ev := a.Status().Events
		return len(ev) > 0 && strings.Contains(ev[0].Text, "no raid in progress")
	})

	// Turning it off in raid clears the position.
	appendLog(t, appLog, h+"application|scene preset path:maps/woods_preset.bundle rcid:x\n"+h+"application|GameStarted:1 real:1 diff:0\n")
	wait(t, "in raid again", func() bool { return strings.Contains(wk.get("p1/live-raid").Note, "in_raid") })
	shot(4)
	wait(t, "position again", func() bool { return strings.Contains(wk.get("p1/live-raid").Note, `"x":-104.5`) })
	cfg.SharePositions = false
	a.Apply(cfg)
	wait(t, "cleared", func() bool { return strings.Contains(wk.get("p1/live-raid").Note, `"pos":null`) })

	if _, err := os.Stat(old); err != nil {
		t.Fatal("a screenshot was removed")
	}
}
