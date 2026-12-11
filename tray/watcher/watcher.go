// Package watcher reads new lines from the game's log files. It only reads: it opens each file with shared
// read access, reads the bytes that were appended since the last poll, and closes it again.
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

// Batch is the entries from one poll, sorted by time.
type Batch struct {
	// Initial is true for the entries that were in the application log before the watcher started.
	// Use them only for the session mode, not for raid or quest events.
	Initial bool
	Entries []logparse.Entry
}

// Status is what the status page shows.
type Status struct {
	LogsDir      string
	Session      string
	Files        []string
	LastActivity time.Time
	Err          string
}

// Watcher polls the newest session folder in the Logs folder.
type Watcher struct {
	Interval time.Duration
	// OnBatch gets the parsed entries. OnSession is called when a new session folder appears after start.
	OnBatch   func(Batch)
	OnSession func(name string)

	mu      sync.Mutex
	dir     string
	paused  bool
	status  Status
	session string
	started bool
	tails   map[string]*tail // "application" / "notifications"
}

type tail struct {
	path       string
	offset     int64
	initialEnd int64 // bytes that were in the file before the watcher started
	splitter   logparse.Splitter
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
	}
}

// SetPaused stops reporting entries. While paused, the watcher skips to the end of the files.
func (w *Watcher) SetPaused(p bool) {
	w.mu.Lock()
	w.paused = p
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
	dir, paused := w.dir, w.paused
	w.status.LogsDir = dir
	if dir == "" {
		w.status.Err = "No Logs folder. Choose it in the settings."
		w.mu.Unlock()
		return
	}
	session, err := newestSession(dir)
	if err != nil || session == "" {
		if err == nil {
			err = errors.New("no session folder (log_...) in the Logs folder yet")
		}
		w.status.Err = err.Error()
		w.mu.Unlock()
		return
	}
	newSession := session != w.session
	firstRun := !w.started
	var live []logparse.Entry
	if newSession {
		for _, t := range w.tails {
			live = append(live, t.splitter.Flush()...)
		}
		w.session, w.tails = session, map[string]*tail{}
	}
	w.started = true
	w.status.Session, w.status.Err = filepath.Base(session), ""
	w.mu.Unlock()

	if newSession && !firstRun && w.OnSession != nil {
		w.OnSession(filepath.Base(session))
	}

	var initial []logparse.Entry
	var files []string
	active := false
	for _, kind := range kinds {
		path := newestFile(session, kind)
		if path == "" {
			continue
		}
		files = append(files, filepath.Base(path))
		w.mu.Lock()
		t := w.tails[kind]
		w.mu.Unlock()
		if t == nil || t.path != path {
			// A new file (a rotation or a new session) is read from the start. On the first run, the old
			// application log is read only for the session mode, and old notifications are skipped.
			if t != nil {
				live = append(live, t.splitter.Flush()...)
			}
			t = &tail{path: path}
			if firstRun {
				if fi, err := os.Stat(path); err == nil {
					if kind == "application" {
						t.initialEnd = fi.Size()
					} else {
						t.offset = fi.Size()
					}
				}
			}
			w.mu.Lock()
			w.tails[kind] = t
			w.mu.Unlock()
		}
		wasInitial := t.offset < t.initialEnd
		data, err := t.read()
		if err != nil {
			w.mu.Lock()
			w.status.Err = "Could not read " + filepath.Base(path) + ": " + err.Error()
			w.mu.Unlock()
			continue
		}
		if len(data) > 0 && !wasInitial {
			active = true
		}
		if paused {
			t.splitter = logparse.Splitter{}
			continue
		}
		var got []logparse.Entry
		if len(data) > 0 {
			got = t.splitter.Feed(data)
		} else {
			got = t.splitter.Flush()
		}
		if wasInitial {
			if t.offset >= t.initialEnd {
				got = append(got, t.splitter.Flush()...)
			}
			initial = append(initial, got...)
		} else {
			live = append(live, got...)
		}
	}
	w.mu.Lock()
	w.status.Files = files
	if active {
		w.status.LastActivity = time.Now()
	}
	w.mu.Unlock()
	if w.OnBatch == nil {
		return
	}
	if len(initial) > 0 {
		w.OnBatch(Batch{Initial: true, Entries: initial})
	}
	if len(live) > 0 {
		sort.SliceStable(live, func(i, j int) bool { return live[i].Time.Before(live[j].Time) })
		w.OnBatch(Batch{Entries: live})
	}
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

// newestFile returns the "*<kind>*.log" file with the highest name in the session folder. Rotated files
// get a higher number ("_001.log"). Change times are not used: Windows updates them late for open files.
func newestFile(session, kind string) string {
	ents, err := os.ReadDir(session)
	if err != nil {
		return ""
	}
	best := ""
	for _, e := range ents {
		name := strings.ToLower(e.Name())
		if e.IsDir() || !strings.HasSuffix(name, ".log") || !strings.Contains(name, kind) {
			continue
		}
		if e.Name() > best {
			best = e.Name()
		}
	}
	if best == "" {
		return ""
	}
	return filepath.Join(session, best)
}
