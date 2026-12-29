// Package watcher reads live lines and recovers quest history from the current game session.
// It opens game logs with shared, read-only access.
package watcher

import (
	"context"
	"errors"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/troy-johnson/tarkov-savior-guide/tray/logparse"
)

// Batch is the live entries and quest history from one poll, sorted by time.
type Batch struct {
	// History is non-nil when the poll recovered the current session's logs from the start.
	// It contains only mode and quest information.
	History    []logparse.Event
	Session    string
	NewSession bool
	Entries    []logparse.Entry
	revision   uint64
}

// Status is what the status page shows.
type Status struct {
	LogsDir           string
	Session           string
	Files             []string
	LastActivity      time.Time
	Err               string
	FolderUnavailable bool
	WaitingForSession bool
}

// Watcher polls the newest session folder in the Logs folder.
type Watcher struct {
	Interval time.Duration
	// OnBatch gets the parsed entries. OnSession is called when a new session folder appears after start.
	OnBatch   func(Batch)
	OnSession func(name string)

	mu       sync.Mutex
	dir      string
	paused   bool
	status   Status
	session  string
	started  bool
	reset    bool
	recover  bool
	revision uint64
	tails    map[string]*tail // "application" / "notifications"
}

type tail struct {
	path     string
	offset   int64
	splitter logparse.Splitter
}

// The two log kinds we read. "push-notifications_000.log" matches "notifications".
var kinds = []string{"application", "notifications"}

var sessionRe = regexp.MustCompile(`^log_(\d{4})\.(\d{2})\.(\d{2})_(\d{1,2})-(\d{2})-(\d{2})`)

// New makes a watcher for a Logs folder.
func New(dir string) *Watcher {
	return &Watcher{Interval: 2 * time.Second, dir: dir, tails: map[string]*tail{}}
}

// SetDir changes the Logs folder. The next poll starts again as on a fresh start.
func (w *Watcher) SetDir(dir string) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if dir != w.dir {
		w.dir, w.session, w.started, w.tails = dir, "", false, map[string]*tail{}
		w.revision++
	}
}

// SetPaused stops reads. The first poll after a pause recovers quests and starts new live tails.
func (w *Watcher) SetPaused(p bool) {
	w.mu.Lock()
	if w.paused && !p {
		w.reset = true
	}
	if w.paused != p {
		w.revision++
	}
	w.paused = p
	w.mu.Unlock()
}

// Current reports whether settings changed between a poll and the delivery of its batch.
func (w *Watcher) Current(b Batch) bool {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.revision == b.revision
}

// RequestRecovery asks the next poll to read the current session's quest history again.
func (w *Watcher) RequestRecovery() {
	w.mu.Lock()
	w.recover = true
	w.mu.Unlock()
}

// Status returns a copy of the current status.
func (w *Watcher) Status() Status {
	w.mu.Lock()
	defer w.mu.Unlock()
	s := w.status
	s.Files = append([]string(nil), s.Files...)
	return s
}

// Run polls until the context ends.
func (w *Watcher) Run(ctx context.Context) {
	tick := time.NewTicker(w.Interval)
	defer tick.Stop()
	for {
		w.Poll()
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
		}
	}
}

// Poll does one read of the newest session folder.
func (w *Watcher) Poll() {
	w.mu.Lock()
	if w.paused {
		w.mu.Unlock()
		return
	}
	session, newSession, initial, live := w.pollLocked()
	revision := w.revision
	w.mu.Unlock()
	if newSession && w.OnSession != nil {
		w.OnSession(filepath.Base(session))
	}
	if w.OnBatch != nil && (initial != nil || len(live) > 0 || newSession) {
		w.OnBatch(Batch{History: initial, Session: session, NewSession: newSession, Entries: live, revision: revision})
	}
}

func (w *Watcher) pollLocked() (string, bool, []logparse.Event, []logparse.Entry) {
	w.status.LogsDir = w.dir
	w.status.FolderUnavailable, w.status.WaitingForSession = false, false
	if w.dir == "" {
		w.status.FolderUnavailable = true
		w.status.Err = "No Logs folder. Choose it in the settings."
		return "", false, nil, nil
	}
	session, err := newestSession(w.dir)
	if err != nil || session == "" {
		if err == nil {
			w.status.WaitingForSession = true
			err = errors.New("no session folder (log_...) in the Logs folder yet")
		} else {
			w.status.FolderUnavailable = true
		}
		w.status.Err = err.Error()
		return "", false, nil, nil
	}
	newSession := session != w.session
	reset := !w.started || w.reset
	paths, err := logFiles(session)
	if err != nil {
		w.status.Err = err.Error()
		return "", false, nil, nil
	}
	recover := reset || w.recover
	var files []string
	for _, kind := range kinds {
		ps := paths[kind]
		if len(ps) == 0 {
			continue
		}
		path := ps[len(ps)-1]
		files = append(files, filepath.Base(path))
		if t := w.tails[kind]; len(ps) > 1 && (newSession || t == nil || t.path != path) {
			recover = true
		}
	}

	w.status.Err = ""
	var initial []logparse.Event
	if recover {
		history, tails, err := recoverQuests(paths)
		if err != nil {
			w.status.Err = err.Error()
			w.recover = true
			return "", false, nil, nil
		}
		if latest, err := newestSession(w.dir); err != nil || latest != session {
			w.recover = true
			return "", false, nil, nil
		}
		initial = history
		if reset {
			w.tails = tails
		}
		w.recover = false
	}
	if newSession && !reset {
		w.tails = map[string]*tail{}
	}
	w.session, w.started, w.reset = session, true, false
	w.status.Session, w.status.Files = filepath.Base(session), files
	if reset {
		w.status.LastActivity = time.Time{}
		return session, false, initial, nil
	}

	var live []logparse.Entry
	active := false
	for _, kind := range kinds {
		ps := paths[kind]
		if len(ps) == 0 {
			continue
		}
		path := ps[len(ps)-1]
		t := w.tails[kind]
		if t == nil || t.path != path {
			if t != nil {
				live = append(live, t.splitter.Flush()...)
			}
			t = &tail{path: path}
			w.tails[kind] = t
		}
		data, err := t.read()
		if err != nil {
			w.status.Err = "Could not read " + filepath.Base(path) + ": " + err.Error()
			continue
		}
		if len(data) > 0 {
			active = true
			live = append(live, t.splitter.Feed(data)...)
		}
		live = append(live, t.splitter.Flush()...)
	}
	if active {
		w.status.LastActivity = time.Now()
	}
	sortEntries(live)
	return session, newSession, initial, live
}

func sortEntries(entries []logparse.Entry) {
	sort.SliceStable(entries, func(i, j int) bool { return entries[i].Time.Before(entries[j].Time) })
}

// recoverQuests scans all rotated logs, and keeps only the entries needed to recover quests.
// Use a fixed end for each file. Bytes appended during the scan belong to the live tail.
func recoverQuests(paths map[string][]string) ([]logparse.Event, map[string]*tail, error) {
	history := []logparse.Event{}
	tails := map[string]*tail{}
	keep := func(entries []logparse.Entry) {
		for _, entry := range entries {
			for _, e := range logparse.Parse(entry) {
				if e.IsQuestHistory() {
					history = append(history, e)
				}
			}
		}
	}
	for _, kind := range kinds {
		for _, path := range paths[kind] {
			t := &tail{path: path}
			if err := t.scan(keep); err != nil {
				return nil, nil, err
			}
			tails[kind] = t
		}
		if t := tails[kind]; t != nil {
			t.splitter.MarkHistory()
		}
	}
	sort.SliceStable(history, func(i, j int) bool { return history[i].Time.Before(history[j].Time) })
	return history, tails, nil
}

func (t *tail) scan(keep func([]logparse.Entry)) error {
	f, err := openShared(t.path)
	if err != nil {
		return err
	}
	defer f.Close()
	fi, err := f.Stat()
	if err != nil {
		return err
	}
	buf := make([]byte, min(fi.Size(), maxRead))
	for t.offset < fi.Size() {
		n, err := io.ReadFull(f, buf[:min(fi.Size()-t.offset, int64(len(buf)))])
		if err != nil {
			return err
		}
		t.offset += int64(n)
		keep(t.splitter.Feed(buf[:n]))
	}
	keep(t.splitter.Flush())
	return nil
}

// Reads at most this many new bytes per poll, so a huge file does not block the app.
const maxRead = 8 << 20

func (t *tail) read() ([]byte, error) {
	f, err := openShared(t.path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	fi, err := f.Stat()
	if err != nil {
		return nil, err
	}
	size := fi.Size()
	if size < t.offset {
		// The file got shorter: the game started it again.
		t.offset = 0
		t.splitter = logparse.Splitter{}
	}
	if size == t.offset {
		return nil, nil
	}
	if _, err := f.Seek(t.offset, io.SeekStart); err != nil {
		return nil, err
	}
	n := min(size-t.offset, maxRead)
	buf := make([]byte, n)
	got, err := io.ReadFull(f, buf)
	t.offset += int64(got)
	if err != nil && !errors.Is(err, io.ErrUnexpectedEOF) {
		return buf[:got], err
	}
	return buf[:got], nil
}

// newestSession returns the newest "log_<date>_<time>..." folder.
func newestSession(dir string) (string, error) {
	ents, err := os.ReadDir(dir)
	if err != nil {
		return "", err
	}
	best, bestKey := "", ""
	for _, e := range ents {
		if !e.IsDir() {
			continue
		}
		m := sessionRe.FindStringSubmatch(e.Name())
		if m == nil {
			continue
		}
		hour := m[4]
		if len(hour) == 1 {
			hour = "0" + hour
		}
		key := m[1] + m[2] + m[3] + hour + m[5] + m[6] + e.Name()
		if key > bestKey {
			best, bestKey = filepath.Join(dir, e.Name()), key
		}
	}
	return best, nil
}

// logFiles lists each kind of log in file name order. Rotated files get a higher number ("_001.log").
// Change times are not used: Windows updates them late for open files.
func logFiles(session string) (map[string][]string, error) {
	ents, err := os.ReadDir(session)
	if err != nil {
		return nil, err
	}
	paths := map[string][]string{}
	for _, e := range ents {
		name := strings.ToLower(e.Name())
		if !e.Type().IsRegular() || !strings.HasSuffix(name, ".log") {
			continue
		}
		for _, kind := range kinds {
			if strings.Contains(name, kind) {
				paths[kind] = append(paths[kind], filepath.Join(session, e.Name()))
			}
		}
	}
	return paths, nil
}
