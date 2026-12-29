package squad

import (
	"context"
	"encoding/json"
	"errors"
	"math/rand/v2"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/coder/websocket"
)

// DefaultServer is the squad Worker. The app connects to no other host.
const DefaultServer = "wss://tarkov-savior-sync.troyjohnson.workers.dev"

// Connection states for the status page.
const (
	StateOff        = "off"
	StateConnecting = "connecting"
	StateLive       = "live"
	StateOffline    = "offline"
	StateNotFound   = "not_found"
)

// AllowedServer is true for the squad Worker and for a Worker on this computer (for development).
func AllowedServer(s string) bool {
	if s == DefaultServer {
		return true
	}
	u, err := url.Parse(s)
	if err != nil || (u.Scheme != "ws" && u.Scheme != "wss") || u.Path != "" {
		return false
	}
	h := u.Hostname()
	return h == "127.0.0.1" || h == "localhost" || h == "::1"
}

// Client keeps one WebSocket open to a squad and writes the queued records for the chosen player.
type Client struct {
	Server       string
	Squad        string
	LiveInterval time.Duration // at most one live-raid write per interval
	PingInterval time.Duration
	OnChange     func() // called after the players or the connection state change
	OnSnapshot   func() // called after the Worker sends its current progress
	Now          func() time.Time

	sendMu    sync.Mutex // serializes writes with pause, player and log session changes
	mu        sync.Mutex
	player    string
	players   []Player
	all       map[string]map[string]Rec // player id -> record key -> record
	snapshot  bool
	state     string
	lastErr   string
	lastWrite time.Time
	paused    bool
	tasks     map[string][]TaskChange
	live      *Rec
	liveSent  time.Time
	inflight  map[string]Rec // written, but the Worker has not echoed it yet
	kick      chan struct{}
}

// New makes a client. Call Run to connect.
func New(server, squad string) *Client {
	return &Client{
		Server: server, Squad: squad, LiveInterval: 3 * time.Second, PingInterval: 30 * time.Second, Now: time.Now,
		state: StateOff, all: map[string]map[string]Rec{}, tasks: map[string][]TaskChange{}, inflight: map[string]Rec{}, kick: make(chan struct{}, 1),
	}
}

// SetPlayer chooses the player that the app writes for. A change drops the queued writes.
func (c *Client) SetPlayer(id string) {
	c.sendMu.Lock()
	defer c.sendMu.Unlock()
	c.mu.Lock()
	if id != c.player {
		c.player = id
		clear(c.tasks)
		c.live = nil
		clear(c.inflight)
	}
	c.mu.Unlock()
	c.poke()
}

// SetPaused stops sending game data and discards pending writes. The app recovers quests on resume.
func (c *Client) SetPaused(paused bool) {
	c.sendMu.Lock()
	defer c.sendMu.Unlock()
	c.mu.Lock()
	defer c.mu.Unlock()
	c.paused = paused
	if paused {
		clear(c.tasks)
		c.live = nil
	}
}

// ClearLogTasks drops unsent events from a log session that is no longer current.
func (c *Client) ClearLogTasks() {
	c.sendMu.Lock()
	defer c.sendMu.Unlock()
	c.mu.Lock()
	defer c.mu.Unlock()
	clear(c.tasks)
}

// Info is a copy of the client state.
type Info struct {
	State     string
	Err       string
	Players   []Player
	Player    string
	LastWrite time.Time
	Pending   int
}

// Info returns a copy of the client state.
func (c *Client) Info() Info {
	c.mu.Lock()
	defer c.mu.Unlock()
	n := len(c.tasks) + len(c.inflight)
	if c.live != nil {
		n++
	}
	return Info{State: c.state, Err: c.lastErr, Players: append([]Player(nil), c.players...), Player: c.player, LastWrite: c.lastWrite, Pending: n}
}

// Record returns the chosen player's current record, from the last snapshot and broadcasts.
func (c *Client) Record(key string) (Rec, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	r, ok := c.all[c.player][key]
	return r, ok
}

// TaskChange asks to move a quest forward. Result receives a reason if the change was not sent.
type TaskChange struct {
	Key, Target string
	At          time.Time
	Recovered   bool
	Result      func(reason string)
}

// QueueTasks keeps all changes from one poll together. Logged changes require a current snapshot;
// the app can recover them from the session log when a snapshot arrives.
func (c *Client) QueueTasks(changes []TaskChange) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.paused || !c.snapshot || !c.hasPlayer(c.player) {
		return false
	}
	for _, change := range changes {
		if ValidRecordID(change.Key) && change.Target != "" {
			c.tasks[change.Key] = append(c.tasks[change.Key], change)
		}
	}
	c.poke()
	return true
}

// QueueLive replaces the pending live-raid record. Only the newest one is sent.
func (c *Client) QueueLive(status, note string) {
	if len(note) > MaxNote {
		return
	}
	c.mu.Lock()
	if c.player != "" && !c.paused {
		c.live = &Rec{Status: status, Note: note}
	}
	c.mu.Unlock()
	c.poke()
}

func (c *Client) poke() {
	select {
	case c.kick <- struct{}{}:
	default:
	}
}

func (c *Client) setState(s, err string) {
	c.mu.Lock()
	changed := c.state != s || c.lastErr != err
	c.state, c.lastErr = s, err
	if s != StateLive {
		c.snapshot = false
		clear(c.tasks)
	}
	c.mu.Unlock()
	if changed && c.OnChange != nil {
		c.OnChange()
	}
}

// Run connects, and reconnects with backoff, until the context ends.
func (c *Client) Run(ctx context.Context) {
	defer c.setState(StateOff, "")
	attempt := 0
	for ctx.Err() == nil {
		c.setState(StateConnecting, "")
		opened, err := c.session(ctx)
		if ctx.Err() != nil {
			return
		}
		if opened {
			attempt = 0
		}
		attempt++
		state, msg := StateOffline, ""
		if err != nil {
			msg = err.Error()
		}
		var he *httpError
		if errors.As(err, &he) && he.code == http.StatusNotFound {
			state, msg = StateNotFound, "The squad does not exist. Check the invite link."
		}
		c.setState(state, msg)
		wait := time.Duration(1<<min(attempt, 6)) * time.Second // 2 s .. 64 s
		wait += time.Duration(rand.Int64N(int64(wait / 4)))
		select {
		case <-ctx.Done():
			return
		case <-time.After(wait):
		}
	}
}

type httpError struct{ code int }

func (e *httpError) Error() string { return "the server answered HTTP " + http.StatusText(e.code) }

type serverMsg struct {
	T        string                    `json:"t"`
	Players  []Player                  `json:"players"`
	Progress map[string]map[string]Rec `json:"progress"`
	Player   json.RawMessage           `json:"player"`
	Records  map[string]Rec            `json:"records"`
	Error    string                    `json:"error"`
}

func (c *Client) session(ctx context.Context) (opened bool, err error) {
	u := strings.TrimRight(c.Server, "/") + "/api/squads/" + url.PathEscape(c.Squad) + "/ws"
	dctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	conn, resp, err := websocket.Dial(dctx, u, &websocket.DialOptions{HTTPHeader: http.Header{"User-Agent": {"Exfil-tray"}}})
	cancel()
	if err != nil {
		if resp != nil && resp.StatusCode != http.StatusSwitchingProtocols {
			return false, &httpError{resp.StatusCode}
		}
		return false, err
	}
	defer conn.CloseNow()
	conn.SetReadLimit(16 << 20) // the snapshot holds the whole squad's progress

	sctx, stop := context.WithCancel(ctx)
	defer stop()
	readErr := make(chan error, 1)
	go func() {
		for {
			typ, data, err := conn.Read(sctx)
			if err != nil {
				readErr <- err
				return
			}
			if typ == websocket.MessageText && string(data) != "pong" {
				c.handle(data)
			}
		}
	}()

	ping := time.NewTicker(c.PingInterval)
	defer ping.Stop()
	liveTimer := time.NewTimer(time.Hour)
	defer liveTimer.Stop()
	for {
		select {
		case <-ctx.Done():
			conn.Close(websocket.StatusNormalClosure, "")
			return true, nil
		case err := <-readErr:
			return true, err
		case <-ping.C:
			if err := c.write(ctx, conn, []byte("ping")); err != nil {
				return true, err
			}
		case <-liveTimer.C:
		case <-c.kick:
		}
		retry, err := c.flush(ctx, conn)
		if retry > 0 {
			liveTimer.Reset(retry)
		}
		if err != nil {
			return true, err
		}
	}
}

func (c *Client) write(ctx context.Context, conn *websocket.Conn, b []byte) error {
	wctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	return conn.Write(wctx, websocket.MessageText, b)
}

func (c *Client) handle(data []byte) {
	var m serverMsg
	if json.Unmarshal(data, &m) != nil {
		return
	}
	c.mu.Lock()
	changed := false
	switch m.T {
	case "state":
		c.players, changed = m.Players, true
		c.all = m.Progress
		if c.all == nil {
			c.all = map[string]map[string]Rec{}
		}
		c.snapshot = true
		clear(c.inflight)
		clear(c.tasks) // recover against this snapshot, from the current session only
		c.state, c.lastErr = StateLive, ""
	case "players":
		c.players, changed = m.Players, true
	case "set":
		var p string
		if json.Unmarshal(m.Player, &p) == nil {
			c.mine(p)
			for k, r := range m.Records {
				c.all[p][k] = r
				if p == c.player {
					if f, ok := c.inflight[k]; ok && f.UpdatedAt == r.UpdatedAt && f.Status == r.Status && f.Note == r.Note {
						delete(c.inflight, k)
					}
					if k == LiveRaidKey && c.live != nil && c.live.Status == r.Status && c.live.Note == r.Note {
						c.live = nil
					}
				}
			}
		}
	case "error":
		c.lastErr, changed = m.Error, true
	}
	c.mu.Unlock()
	if m.T == "state" && c.OnSnapshot != nil {
		c.OnSnapshot()
	}
	if m.T == "state" || m.T == "set" {
		c.poke()
	}
	if changed && c.OnChange != nil {
		c.OnChange()
	}
}

func (c *Client) flush(ctx context.Context, conn *websocket.Conn) (time.Duration, error) {
	c.sendMu.Lock()
	msgs, sent, retry, results := c.plan()
	var err error
	for _, m := range msgs {
		if err = c.write(ctx, conn, m); err != nil {
			break
		}
	}
	if len(sent) > 0 && err == nil {
		c.mu.Lock()
		c.lastWrite = c.Now()
		c.mu.Unlock()
	}
	c.sendMu.Unlock()
	for _, result := range results {
		if result.report != nil && (err == nil || result.reason != "") {
			result.report(result.reason)
		}
	}
	if len(sent) > 0 && err == nil && c.OnChange != nil {
		c.OnChange()
	}
	return retry, err
}

type taskResult struct {
	report func(string)
	reason string
}

// plan builds the set messages from the queued writes. It returns the records it put in them, and how
// long to wait before a throttled live-raid write.
func (c *Client) plan() (msgs [][]byte, sent map[string]Rec, retry time.Duration, results []taskResult) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.paused || !c.snapshot || c.player == "" || !c.hasPlayer(c.player) {
		return nil, nil, 0, nil
	}
	mine := c.mine(c.player)
	now := c.Now()
	stamp := now.UTC().Format("2006-01-02T15:04:05.000Z")
	sent = map[string]Rec{}

	for key, changes := range c.tasks {
		if _, busy := c.inflight[key]; busy {
			continue
		}
		r, outcomes := planTask(mine[key], changes)
		results = append(results, outcomes...)
		delete(c.tasks, key)
		if r.Status != mine[key].Status {
			sent[key] = r
		}
	}
	if f, busy := c.inflight[LiveRaidKey]; c.live != nil && !(busy && f.Status == c.live.Status && f.Note == c.live.Note) {
		if wait := c.LiveInterval - now.Sub(c.liveSent); wait > 0 {
			retry = wait
		} else {
			r := *c.live
			r.UpdatedAt = stamp
			sent[LiveRaidKey] = r
		}
	}
	if len(sent) == 0 {
		return nil, nil, retry, results
	}
	keys := make([]string, 0, len(sent))
	for k := range sent {
		keys = append(keys, k)
		c.inflight[k] = sent[k] // reserve before a fast echo can arrive
	}
	if _, ok := sent[LiveRaidKey]; ok {
		c.liveSent = now
	}
	sort.Strings(keys)
	for i := 0; i < len(keys); i += MaxRecordsPerSet {
		batch := map[string]Rec{}
		for _, k := range keys[i:min(i+MaxRecordsPerSet, len(keys))] {
			batch[k] = sent[k]
		}
		b, _ := json.Marshal(map[string]any{"t": "set", "player": c.player, "records": batch})
		msgs = append(msgs, b)
	}
	return msgs, sent, retry, results
}

// planTask reduces one quest's changes in log order against the latest squad record.
func planTask(current Rec, changes []TaskChange) (Rec, []taskResult) {
	next := current
	last := -1
	var results []taskResult
	updated, err := time.Parse(time.RFC3339Nano, current.UpdatedAt)
	for i, change := range changes {
		reason := ""
		switch {
		case next.Status == change.Target && next.Status != current.Status:
			reason = "another quest event has the same status"
		case next.Status == change.Target:
			reason = "quest already has this status"
		case !updated.IsZero() && !change.At.After(updated):
			reason = "same or newer squad progress"
		case !AllowTask(next.Status, change.Target):
			reason = "would not move quest progress forward"
			if current.Status == "done" {
				reason = "quest is already done"
			}
		case change.Recovered && current.Status == "blocked" && next.Status == "blocked" && change.Target == "in_progress":
			reason = "a recovered start cannot reopen a failed quest"
		case current.UpdatedAt != "" && err != nil:
			reason = "squad progress has an unreadable update time"
		default:
			next.Status, last = change.Target, i
			next.UpdatedAt = change.At.UTC().Format("2006-01-02T15:04:05.000Z")
		}
		results = append(results, taskResult{change.Result, reason})
	}
	for i := range results {
		if results[i].reason == "" && next.Status == current.Status {
			results[i].reason = "quest already has the final status"
		} else if results[i].reason == "" && i != last {
			results[i].reason = "a later quest event superseded it"
		}
	}
	return next, results
}

// mine returns a player's records, and makes the map when it is missing. Call it with c.mu held.
func (c *Client) mine(id string) map[string]Rec {
	if c.all[id] == nil {
		c.all[id] = map[string]Rec{}
	}
	return c.all[id]
}

func (c *Client) hasPlayer(id string) bool {
	for _, p := range c.players {
		if p.ID == id {
			return true
		}
	}
	return false
}
