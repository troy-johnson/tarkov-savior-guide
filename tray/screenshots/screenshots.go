// Package screenshots finds the player's position in the file names of new game screenshots.
// It lists the folder only. It never opens, changes, renames or deletes a screenshot.
package screenshots

import (
	"fmt"
	"math"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Pos is a game position from a file name: x and z on the ground, y is the height.
type Pos struct {
	X, Y, Z float64
	Taken   time.Time // date, hour and minute from the file name, in local time
}

// The game names a screenshot like
//
//	2026-12-10[14-05]_123.45, 6.78, -90.12_0.00000, 0.70711, 0.00000, 0.70711_12.34 (0).png
//
// date[hour-minute], then the position x, y, z, then the rotation and more numbers.
var nameRe = regexp.MustCompile(`^(\d{4}-\d{2}-\d{2})\[(\d{2})-(\d{2})\]_?(-?\d+(?:\.\d+)?), (-?\d+(?:\.\d+)?), (-?\d+(?:\.\d+)?)(?:_|\s|\(|\.)`)

// ParseName reads the position from a screenshot file name. ok is false for any other name.
func ParseName(name string) (p Pos, ok bool) {
	lower := strings.ToLower(name)
	if !strings.HasSuffix(lower, ".png") && !strings.HasSuffix(lower, ".jpg") {
		return p, false
	}
	m := nameRe.FindStringSubmatch(name)
	if m == nil {
		return p, false
	}
	t, err := time.ParseInLocation("2006-01-02 15-04", m[1]+" "+m[2]+"-"+m[3], time.Local)
	if err != nil {
		return p, false
	}
	var v [3]float64
	for i := range v {
		f, err := strconv.ParseFloat(m[4+i], 64)
		if err != nil || math.Abs(f) > 20000 {
			return p, false
		}
		v[i] = f
	}
	return Pos{X: v[0], Y: v[1], Z: v[2], Taken: t}, true
}

// Watcher reports file names that appear in the folder after it starts.
type Watcher struct {
	mu   sync.Mutex
	dir  string
	seen map[string]bool // nil until the first listing
	err  string
}

// NewWatcher watches a folder. Call Reset to forget the files seen so far.
func NewWatcher(dir string) *Watcher { return &Watcher{dir: dir} }

// SetDir changes the folder.
func (w *Watcher) SetDir(dir string) {
	w.mu.Lock()
	if dir != w.dir {
		w.dir, w.seen = dir, nil
	}
	w.mu.Unlock()
}

// Reset forgets the files seen so far: the next poll takes the folder as it is and reports nothing.
func (w *Watcher) Reset() {
	w.mu.Lock()
	w.seen = nil
	w.mu.Unlock()
}

// Err is the last problem with the folder, or "".
func (w *Watcher) Err() string {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.err
}

// Poll lists the folder and returns the names that are new since the last poll.
func (w *Watcher) Poll() []string {
	w.mu.Lock()
	defer w.mu.Unlock()
	ents, err := os.ReadDir(w.dir)
	if err != nil {
		w.err = "Cannot list the screenshots folder: " + err.Error()
		return nil
	}
	w.err = ""
	first := w.seen == nil
	now := map[string]bool{}
	var out []string
	for _, e := range ents {
		if e.IsDir() {
			continue
		}
		now[e.Name()] = true
		if !first && !w.seen[e.Name()] {
			out = append(out, e.Name())
		}
	}
	w.seen = now
	return out
}

// Dir is the folder that Poll lists.
func (w *Watcher) Dir() string {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.dir
}

// DefaultDir is Documents\Escape from Tarkov\Screenshots.
func DefaultDir() string {
	docs := documentsDir()
	if docs == "" {
		return ""
	}
	return filepath.Join(docs, "Escape from Tarkov", "Screenshots")
}

// CheckDir checks a folder that the user chose as the screenshots folder. It lists the names only. note
// is a hint when the folder has no game screenshot yet; err is set when the folder does not exist.
func CheckDir(dir string) (note string, err error) {
	ents, err := os.ReadDir(dir)
	if err != nil {
		if fi, statErr := os.Stat(dir); statErr == nil && !fi.IsDir() {
			return "", fmt.Errorf("%s is a file, not a folder", dir)
		}
		return "", fmt.Errorf("the folder %s does not exist or cannot be listed", dir)
	}
	for _, e := range ents {
		if _, ok := ParseName(e.Name()); ok && !e.IsDir() {
			return "", nil
		}
	}
	return "This folder has no game screenshots with a position yet. That is fine if you have not taken one.", nil
}
