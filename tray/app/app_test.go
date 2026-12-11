package app

import (
	"context"
	"encoding/json"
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
	mu   sync.Mutex
	recs map[string]squad.Rec // "<player>/<key>"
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
	snap := `{"t":"state","players":[{"id":"p1","name":"Troy"},{"id":"p2","name":"Mate"}],"progress":{"p1":{"levels":{"status":"not_started","current_note":"{\"level\":30,\"ll\":{\"x\":2}}","updated_at":""}},"p2":{}}}`
	c.Write(ctx, websocket.MessageText, []byte(snap))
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
	// Old lines: only the mode is used. The old quest event must not be sent.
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
	if wk.get("p1/seasonal--task-5936d90786f7742b1420ba5b").Status != "" || wk.get("p1/seasonal--task-000000000000000000000000").Status != "" {
		t.Fatal("sent an old or unknown quest")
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

func TestRejectsOtherServer(t *testing.T) {
	a := New(filepath.Join(t.TempDir(), "c.json"), config.Config{})
	if err := a.Apply(config.Config{Server: "wss://example.com"}); err == nil {
		t.Fatal("want an error")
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
