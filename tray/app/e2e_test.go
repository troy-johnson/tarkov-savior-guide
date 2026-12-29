package app

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/troy-johnson/tarkov-savior-guide/tray/config"
	"github.com/troy-johnson/tarkov-savior-guide/tray/squad"
)

// TestLocalWorker runs against a Worker on this computer ("cd worker && npx wrangler dev"). It makes a
// throwaway squad there. Set EXFIL_E2E_SERVER=http://127.0.0.1:<port> to run it.
func TestLocalWorker(t *testing.T) {
	base := os.Getenv("EXFIL_E2E_SERVER")
	if base == "" {
		t.Skip("EXFIL_E2E_SERVER is not set")
	}
	if !squad.AllowedServer("ws" + strings.TrimPrefix(base, "http")) {
		t.Fatal("only a local Worker")
	}
	resp, err := http.Post(base+"/api/squads", "application/json", bytes.NewBufferString(`{"name":"Tray test"}`))
	if err != nil {
		t.Fatal(err)
	}
	var made struct {
		Squad  string       `json:"squad"`
		Player squad.Player `json:"player"`
	}
	json.NewDecoder(resp.Body).Decode(&made)
	resp.Body.Close()
	t.Logf("squad %s player %s", made.Squad, made.Player.ID)

	// Existing progress: a done quest and a levels record.
	ws := "ws" + strings.TrimPrefix(base, "http") + "/api/squads/" + made.Squad + "/ws"
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	site, _, err := websocket.Dial(ctx, ws, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer site.CloseNow()
	site.SetReadLimit(1 << 22)
	site.Read(ctx) // snapshot
	seed, _ := json.Marshal(map[string]any{"t": "set", "player": made.Player.ID, "records": map[string]squad.Rec{
		"task-5936d90786f7742b1420ba5b": {Status: "done", Note: "site note", UpdatedAt: "2026-12-01T00:00:00.000Z"},
		"levels":                        {Status: "not_started", Note: `{"level":20,"ll":{"54cb50c76803fa8b248b4571":2},"side":"USEC"}`, UpdatedAt: "2026-12-01T00:00:00.000Z"},
	}})
	site.Write(ctx, websocket.MessageText, seed)
	site.Read(ctx) // echo

	logs := t.TempDir()
	sess := filepath.Join(logs, "log_2026.12.08_18-59-00_1.1.2.0.47010")
	os.MkdirAll(sess, 0o755)
	appLog := filepath.Join(sess, "s application_000.log")
	notif := filepath.Join(sess, "s push-notifications_000.log")
	appendLog(t, appLog, h+"application|Session mode: Regular\n")
	appendLog(t, notif, h+"push-notifications|Got notification | ChatMessageReceived\n{\n  \"message\": {\"type\": 10, \"templateId\": \"59689fbd86f7740d137ebfc4 description\"}\n}\n")

	a := New(filepath.Join(t.TempDir(), "c.json"), config.Config{LogsDir: logs, Server: "ws" + strings.TrimPrefix(base, "http"), Squad: made.Squad, Player: made.Player.ID})
	a.watch.Interval = 100 * time.Millisecond
	go a.Run(ctx)
	wait(t, "connected", func() bool { return a.Status().Connected })

	appendLog(t, appLog, h+"application|scene preset path:maps/customs_preset.bundle rcid:x\n")
	appendLog(t, notif, h+"push-notifications|Got notification | ChatMessageReceived\n{\n  \"message\": {\"type\": 10, \"templateId\": \"5936d90786f7742b1420ba5b description\"}\n}\n")
	appendLog(t, notif, h+"push-notifications|Got notification | ChatMessageReceived\n{\n  \"message\": {\"type\": 12, \"templateId\": \"59674cd986f7744ab26e32f2 successMessageText\"}\n}\n")
	appendLog(t, notif, h+"push-notifications|Got notification | ChatMessageReceived\n{\n  \"message\": {\"type\": 10, \"templateId\": \"5936da9e86f7742d65037edf description\"}\n}\n")
	appendLog(t, notif, h+"push-notifications|Got notification | ChatMessageReceived\n{\n  \"message\": {\"type\": 11, \"templateId\": \"5936da9e86f7742d65037edf failMessageText\"}\n}\n")
	appendLog(t, notif, h+"push-notifications|Got notification | ChatMessageReceived\n{\n  \"message\": {\"type\": 11, \"templateId\": \"5936d90786f7742b1420ba5b failMessageText\"}\n}\n")
	appendLog(t, appLog, h+"application|GameStarted:1 real:1 diff:0\n")

	// Read what the site sees.
	// A Read with a timeout closes the connection, so read in the background.
	frames := make(chan []byte, 64)
	go func() {
		for {
			_, data, err := site.Read(ctx)
			if err != nil {
				close(frames)
				return
			}
			frames <- data
		}
	}()
	recs := map[string]squad.Rec{}
	timeout := time.After(15 * time.Second)
read:
	for {
		select {
		case data, ok := <-frames:
			if !ok {
				break read
			}
			var m struct {
				Records map[string]squad.Rec `json:"records"`
			}
			json.Unmarshal(data, &m)
			for k, r := range m.Records {
				recs[k] = r
			}
			if recs["task-59674cd986f7744ab26e32f2"].Status == "done" &&
				recs["task-59689fbd86f7740d137ebfc4"].Status == "in_progress" &&
				strings.Contains(recs["live-raid"].Note, "in_raid") &&
				recs["task-5936da9e86f7742d65037edf"].Status == "blocked" {
				break read
			}
		case <-timeout:
			break read
		}
	}
	t.Logf("records the site got: %v", recs)
	if recs["task-59674cd986f7744ab26e32f2"].Status != "done" {
		t.Error("finished quest not written")
	}
	if recs["task-59689fbd86f7740d137ebfc4"].Status != "in_progress" {
		t.Error("quest started before the tray was not recovered")
	}
	if _, ok := recs["task-5936d90786f7742b1420ba5b"]; ok {
		t.Error("a done quest was downgraded")
	}
	if recs["task-5936da9e86f7742d65037edf"].Status != "blocked" {
		t.Error("failed quest not written as blocked")
	}
	if _, ok := recs["levels"]; ok {
		t.Error("wrote a levels record")
	}
	if r := recs["live-raid"]; r.Status != "in_progress" || !strings.Contains(r.Note, `"map":"bigmap"`) || !strings.Contains(r.Note, `"state":"in_raid"`) || !strings.Contains(r.Note, `"mode":"regular"`) {
		t.Errorf("live-raid %+v", r)
	}
}
