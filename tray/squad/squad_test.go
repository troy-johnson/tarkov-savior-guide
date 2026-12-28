package squad

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/coder/websocket"
)

func TestParseInvite(t *testing.T) {
	id := "AbCdEfGhIjKlMnOpQrStUvWx"
	for _, in := range []string{
		id,
		"https://troy-johnson.github.io/tarkov-savior-guide/#/join/" + id,
		"  https://troy-johnson.github.io/tarkov-savior-guide/#/join/" + id + "/x  ",
		"http://localhost:5173/#/join/" + id + "?a=1",
	} {
		if got, err := ParseInvite(in); err != nil || got != id {
			t.Errorf("ParseInvite(%q) = %q, %v", in, got, err)
		}
	}
	for _, in := range []string{"", "https://example.com/", "#/join/short", "#/join/" + id + "!!"} {
		if _, err := ParseInvite(in); err == nil {
			t.Errorf("ParseInvite(%q) should fail", in)
		}
	}
}

func TestAllowTask(t *testing.T) {
	tests := []struct {
		cur, target string
		want        bool
	}{
		{"", "in_progress", true}, {"not_started", "in_progress", true}, {"in_progress", "in_progress", false},
		{"done", "in_progress", false}, {"blocked", "in_progress", true},
		{"", "done", true}, {"in_progress", "done", true}, {"blocked", "done", true}, {"done", "done", false},
		{"in_progress", "blocked", true}, {"", "blocked", false}, {"not_started", "blocked", false}, {"done", "blocked", false}, {"blocked", "blocked", false},
		{"in_progress", "", false},
	}
	for _, tc := range tests {
		if got := AllowTask(tc.cur, tc.target); got != tc.want {
			t.Errorf("AllowTask(%q, %q) = %v", tc.cur, tc.target, got)
		}
	}
	if TaskTarget("failed") != "blocked" || TaskTarget("other") != "" || TaskTarget("started") != "in_progress" || TaskTarget("finished") != "done" {
		t.Error("TaskTarget")
	}
}

func TestKeys(t *testing.T) {
	for mode, want := range map[string]string{"regular": "task-5ae4493d86f7744b8e15aa8f", "pve": "pve--task-5ae4493d86f7744b8e15aa8f", "seasonal": "seasonal--task-5ae4493d86f7744b8e15aa8f"} {
		if k, ok := TaskKey(mode, "5ae4493d86f7744b8e15aa8f"); !ok || k != want {
			t.Errorf("%s: %q", mode, k)
		}
	}
	if _, ok := TaskKey("unknown", "5ae4493d86f7744b8e15aa8f"); ok {
		t.Error("unknown mode must give no key")
	}
}

func TestAllowedServer(t *testing.T) {
	for s, want := range map[string]bool{
		DefaultServer: true, "ws://127.0.0.1:8787": true, "ws://localhost:8787": true,
		"wss://evil.example.com": false, "http://127.0.0.1:8787": false, "ws://127.0.0.1:8787/x": false,
	} {
		if AllowedServer(s) != want {
			t.Errorf("AllowedServer(%q) != %v", s, want)
		}
	}
}

// fakeWorker acts like worker/src/index.ts for one squad.
type fakeWorker struct {
	mu       sync.Mutex
	squad    string
	players  []Player
	progress map[string]map[string]Rec
	sets     []map[string]Rec
	pings    int
	conns    []*websocket.Conn
}

func (f *fakeWorker) handler(t *testing.T) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/squads/"+f.squad+"/ws" {
			http.Error(w, `{"error":"squad not found"}`, http.StatusNotFound)
			return
		}
		if r.Header.Get("Origin") != "" {
			http.Error(w, "origin", http.StatusForbidden)
			return
		}
		c, err := websocket.Accept(w, r, nil)
		if err != nil {
			return
		}
		c.SetReadLimit(1 << 20)
		f.mu.Lock()
		f.conns = append(f.conns, c)
		snap, _ := json.Marshal(map[string]any{"t": "state", "players": f.players, "progress": f.progress})
		f.mu.Unlock()
		ctx := context.Background()
		c.Write(ctx, websocket.MessageText, snap)
		for {
			_, data, err := c.Read(ctx)
			if err != nil {
				return
			}
			if string(data) == "ping" {
				f.mu.Lock()
				f.pings++
				f.mu.Unlock()
				c.Write(ctx, websocket.MessageText, []byte("pong"))
				continue
			}
			var m struct {
				T       string         `json:"t"`
				Player  string         `json:"player"`
				Records map[string]Rec `json:"records"`
			}
			if json.Unmarshal(data, &m) != nil || m.T != "set" {
				continue
			}
			if len(m.Records) > MaxRecordsPerSet {
				t.Errorf("set with %d records", len(m.Records))
			}
			f.mu.Lock()
			for k, r := range m.Records {
				if !ValidRecordID(k) || !map[string]bool{"not_started": true, "in_progress": true, "blocked": true, "done": true}[r.Status] {
					t.Errorf("bad record %s %+v", k, r)
				}
				if f.progress[m.Player] == nil {
					f.progress[m.Player] = map[string]Rec{}
				}
				f.progress[m.Player][k] = r
			}
			f.sets = append(f.sets, m.Records)
			echo, _ := json.Marshal(m)
			conns := append([]*websocket.Conn(nil), f.conns...)
			f.mu.Unlock()
			for _, o := range conns {
				o.Write(ctx, websocket.MessageText, echo)
			}
		}
	})
}

func (f *fakeWorker) rec(player, key string) Rec {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.progress[player][key]
}

func waitFor(t *testing.T, what string, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		if cond() {
			return
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for %s", what)
}

func TestClientAgainstFakeWorker(t *testing.T) {
	const squadID = "TestSquadAAAAAAAAAAAAAAA"
	f := &fakeWorker{
		squad:   squadID,
		players: []Player{{ID: "p1", Name: "Troy"}, {ID: "p2", Name: "Mate"}},
		progress: map[string]map[string]Rec{
			"p1": {
				"task-aaaaaaaaaaaaaaaaaaaaaaaa": {Status: "done", Note: "keep", UpdatedAt: "2026-01-01T00:00:00.000Z"},
				"task-bbbbbbbbbbbbbbbbbbbbbbbb": {Status: "in_progress", Note: "my note", UpdatedAt: "2026-01-01T00:00:00.000Z", Substeps: map[string]bool{"a": true}},
				"task-ffffffffffffffffffffffff": {Status: "in_progress"},
				"task-999999999999999999999999": {Status: "done"},
			},
		},
	}
	srv := httptest.NewServer(f.handler(t))
	defer srv.Close()

	c := New("ws"+strings.TrimPrefix(srv.URL, "http"), squadID)
	c.PingInterval = 50 * time.Millisecond
	c.LiveInterval = 200 * time.Millisecond
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go c.Run(ctx)
	waitFor(t, "players", func() bool { return len(c.Info().Players) == 2 && c.Info().State == StateLive })
	queue := func(key, target string) {
		c.QueueTasks([]TaskChange{{Key: key, Target: target, At: time.Now()}})
	}

	// No player chosen: nothing is queued.
	queue("task-cccccccccccccccccccccccc", "done")
	c.SetPlayer("p1")
	waitFor(t, "snapshot after player change", func() bool { _, ok := c.Record("task-aaaaaaaaaaaaaaaaaaaaaaaa"); return ok })

	queue("task-aaaaaaaaaaaaaaaaaaaaaaaa", "in_progress") // done -> in_progress: never
	queue("task-bbbbbbbbbbbbbbbbbbbbbbbb", "done")        // keeps note and substeps
	queue("task-dddddddddddddddddddddddd", "in_progress") // new record
	queue("task-ffffffffffffffffffffffff", "blocked")     // failed: in_progress -> blocked
	queue("task-999999999999999999999999", "blocked")     // never over done
	c.QueueLive("in_progress", `{"v":1,"state":"matching"}`)

	waitFor(t, "writes", func() bool {
		return f.rec("p1", "task-bbbbbbbbbbbbbbbbbbbbbbbb").Status == "done" && f.rec("p1", "live-raid").Status == "in_progress" &&
			f.rec("p1", "task-dddddddddddddddddddddddd").Status == "in_progress" && f.rec("p1", "task-ffffffffffffffffffffffff").Status == "blocked"
	})
	if r := f.rec("p1", "task-aaaaaaaaaaaaaaaaaaaaaaaa"); r.Status != "done" || r.Note != "keep" {
		t.Fatalf("downgraded: %+v", r)
	}
	if r := f.rec("p1", "task-bbbbbbbbbbbbbbbbbbbbbbbb"); r.Note != "my note" || !r.Substeps["a"] || r.UpdatedAt == "2026-01-01T00:00:00.000Z" {
		t.Fatalf("lost fields: %+v", r)
	}
	if f.rec("p1", "task-999999999999999999999999").Status != "done" {
		t.Fatal("a failed event replaced done")
	}
	if f.rec("p2", "live-raid").Status != "" || f.rec("p1", "task-cccccccccccccccccccccccc").Status != "" {
		t.Fatal("wrote for the wrong player or before a player was chosen")
	}

	// Live-raid is throttled: three quick updates give at most two writes, and the last one wins.
	f.mu.Lock()
	before := len(f.sets)
	f.mu.Unlock()
	c.QueueLive("in_progress", `{"v":1,"state":"loading"}`)
	c.QueueLive("in_progress", `{"v":1,"state":"in_raid"}`)
	c.QueueLive("done", `{"v":1,"state":"ended"}`)
	waitFor(t, "last live", func() bool { return f.rec("p1", "live-raid").Note == `{"v":1,"state":"ended"}` })
	f.mu.Lock()
	if n := len(f.sets) - before; n > 2 {
		t.Errorf("live-raid not throttled: %d writes", n)
	}
	f.mu.Unlock()
	waitFor(t, "pings", func() bool { f.mu.Lock(); defer f.mu.Unlock(); return f.pings > 0 })

	// A dropped connection reconnects and gets a new snapshot before it accepts quest changes.
	f.mu.Lock()
	for _, conn := range f.conns {
		conn.CloseNow()
	}
	f.conns = nil
	f.mu.Unlock()
	waitFor(t, "disconnection", func() bool { return c.Info().State == StateOffline })
	if c.QueueTasks([]TaskChange{{Key: "task-eeeeeeeeeeeeeeeeeeeeeeee", Target: "done", At: time.Now()}}) {
		t.Fatal("accepted a quest without a current snapshot")
	}
	waitFor(t, "new snapshot", func() bool { return c.Info().State == StateLive })
	queue("task-eeeeeeeeeeeeeeeeeeeeeeee", "done")
	waitFor(t, "write after reconnect", func() bool { return f.rec("p1", "task-eeeeeeeeeeeeeeeeeeeeeeee").Status == "done" })
	if c.Info().Pending != 0 {
		t.Errorf("pending %d", c.Info().Pending)
	}
}

func TestClientSquadNotFound(t *testing.T) {
	f := &fakeWorker{squad: "TestSquadAAAAAAAAAAAAAAA", progress: map[string]map[string]Rec{}}
	srv := httptest.NewServer(f.handler(t))
	defer srv.Close()
	c := New("ws"+strings.TrimPrefix(srv.URL, "http"), "OtherSquadBBBBBBBBBBBBBB")
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go c.Run(ctx)
	waitFor(t, "not found", func() bool { return c.Info().State == StateNotFound })
}

func TestManyRecordsAreSplit(t *testing.T) {
	c := New("ws://127.0.0.1:1", "TestSquadAAAAAAAAAAAAAAA")
	c.player, c.players, c.snapshot = "p1", []Player{{ID: "p1"}}, true
	for i := 0; i < 45; i++ {
		key := "task-" + strings.Repeat(string(rune('a'+i%26)), 12) + strings.Repeat(string(rune('a'+i/26)), 12)
		c.tasks[key] = []TaskChange{{Key: key, Target: "done", At: time.Now()}}
	}
	msgs, sent, _, _ := c.plan()
	if len(sent) != 45 || len(msgs) != 3 {
		t.Fatalf("sent %d in %d messages", len(sent), len(msgs))
	}
}

// Quest changes that come in one poll are applied in order to the newest record.
func TestTaskChangesInOrder(t *testing.T) {
	tests := []struct {
		cur     string
		targets []string
		want    string // "" = no write
	}{
		{"", []string{"in_progress", "blocked"}, "blocked"},
		{"not_started", []string{"in_progress", "done"}, "done"},
		{"blocked", []string{"in_progress", "blocked"}, ""}, // started again, failed again: same
		{"blocked", []string{"in_progress"}, "in_progress"}, // a failed quest started again
		{"done", []string{"in_progress", "blocked"}, ""},
		{"", []string{"blocked"}, ""},
		{"blocked", []string{"blocked"}, ""},
	}
	for _, tc := range tests {
		c := New("ws://127.0.0.1:1", "TestSquadAAAAAAAAAAAAAAA")
		c.player, c.players, c.snapshot = "p1", []Player{{ID: "p1"}}, true
		if tc.cur != "" {
			c.mine("p1")["task-x"] = Rec{Status: tc.cur, Note: "n"}
		}
		for _, tg := range tc.targets {
			c.QueueTasks([]TaskChange{{Key: "task-x", Target: tg, At: time.Now()}})
		}
		_, sent, _, _ := c.plan()
		if got := sent["task-x"].Status; got != tc.want {
			t.Errorf("%s + %v: wrote %q, want %q", tc.cur, tc.targets, got, tc.want)
		}
		if tc.want != "" && tc.cur != "" && sent["task-x"].Note != "n" {
			t.Errorf("note lost")
		}
	}
}
