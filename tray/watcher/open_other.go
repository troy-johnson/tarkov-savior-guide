//go:build !windows

package watcher

import "os"

// openShared opens a file read-only. Other systems do not lock files, so os.Open is enough.
func openShared(path string) (*os.File, error) { return os.Open(path) }
