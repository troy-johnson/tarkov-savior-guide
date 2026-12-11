package screenshots

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestParseName(t *testing.T) {
	tests := []struct {
		name    string
		ok      bool
		x, y, z float64
	}{
		{"2026-12-10[14-05]_123.45, 6.78, -90.12_0.00000, 0.70711, 0.00000, 0.70711_12.34 (0).png", true, 123.45, 6.78, -90.12},
		{"2026-12-10[14-05]-185.40, 1.02, 107.20_0.0, -0.8, 0.0, 0.6_10.44 (1).png", true, -185.4, 1.02, 107.2},
		{"2026-12-10[09-59]_-5.10, -0.50, 3.00 (0).png", true, -5.1, -0.5, 3},
		{"2026-12-10[14-05]_12, 3, 4_0.1, 0.2, 0.3, 0.9 (0).JPG", true, 12, 3, 4},
		{"2026-12-10[14-05] (0).png", false, 0, 0, 0},               // no position (menu screenshot)
		{"2026-12-10[14-05]_1.0, 2.0 (0).png", false, 0, 0, 0},      // two numbers
		{"2026-12-10[14-05]_1.0, 2.0, 3.0 (0).txt", false, 0, 0, 0}, // not an image
		{"holiday.png", false, 0, 0, 0},
		{"2026-12-10[14-05]_99999.0, 2.0, 3.0 (0).png", false, 0, 0, 0}, // out of range
	}
	for _, tc := range tests {
		p, ok := ParseName(tc.name)
		if ok != tc.ok || (ok && (p.X != tc.x || p.Y != tc.y || p.Z != tc.z)) {
			t.Errorf("ParseName(%q) = %+v, %v", tc.name, p, ok)
		}
	}
	p, _ := ParseName(tests[0].name)
	if want := time.Date(2026, 12, 10, 14, 5, 0, 0, time.Local); !p.Taken.Equal(want) {
		t.Errorf("taken %v", p.Taken)
	}
}

func TestWatcherReportsOnlyNewNames(t *testing.T) {
	dir := t.TempDir()
	old := filepath.Join(dir, "2026-12-10[14-00]_1.00, 2.00, 3.00 (0).png")
	os.WriteFile(old, []byte("x"), 0o644)
	w := NewWatcher(dir)
	if got := w.Poll(); len(got) != 0 {
		t.Fatalf("first poll reported old files: %v", got)
	}
	name := "2026-12-10[14-05]_4.00, 5.00, 6.00 (0).png"
	os.WriteFile(filepath.Join(dir, name), []byte("x"), 0o644)
	if got := w.Poll(); len(got) != 1 || got[0] != name {
		t.Fatalf("got %v", got)
	}
	if got := w.Poll(); len(got) != 0 {
		t.Fatalf("reported twice: %v", got)
	}
	// The watcher never changes the folder.
	if _, err := os.Stat(old); err != nil {
		t.Fatal("old screenshot is gone")
	}
	w.Reset()
	os.WriteFile(filepath.Join(dir, "2026-12-10[14-06]_4.00, 5.00, 6.00 (0).png"), []byte("x"), 0o644)
	if got := w.Poll(); len(got) != 0 {
		t.Fatalf("after reset: %v", got)
	}
	w.SetDir(filepath.Join(dir, "missing"))
	w.Poll()
	if w.Err() == "" {
		t.Fatal("want an error for a missing folder")
	}
}

func TestCheckDir(t *testing.T) {
	dir := t.TempDir()
	if note, err := CheckDir(dir); err != nil || note == "" {
		t.Fatalf("empty folder: %q, %v", note, err)
	}
	os.WriteFile(filepath.Join(dir, "2026-12-10[14-05]_123.45, 6.78, -90.12_0.0, 0.7, 0.0, 0.7_12.34 (0).png"), nil, 0o644)
	if note, err := CheckDir(dir); err != nil || note != "" {
		t.Fatalf("folder with a screenshot: %q, %v", note, err)
	}
	if _, err := CheckDir(filepath.Join(dir, "missing")); err == nil {
		t.Fatal("missing folder")
	}
}
