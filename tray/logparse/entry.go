// Package logparse turns the game's log text into parsed events.
//
// A log entry is one header line, for example
//
//	2026-07-11 05:10:51.990|1.0.6.0.46010|Info|application|GameStarted:82.7(11.36) real:92.31(12.02) diff:9.61
//
// and, for some entries, a multi-line JSON body on the lines after the header.
package logparse

import (
	"bytes"
	"encoding/json"
	"regexp"
	"strings"
	"time"
)

// Entry is one log entry: the header fields and the optional body.
type Entry struct {
	Time    time.Time
	Level   string
	Channel string
	Message string
	Body    string
	// Historical marks an entry that started before the watcher began tailing a file.
	Historical bool
}

var headerRe = regexp.MustCompile(`^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3})( [+-]\d{2}:\d{2})?\|(.*)$`)

// Body lines longer than this are dropped. The game writes some very large settings blobs.
const maxBody = 1 << 20

func parseHeader(line string) (Entry, bool) {
	m := headerRe.FindStringSubmatch(line)
	if m == nil {
		return Entry{}, false
	}
	var t time.Time
	var err error
	if m[2] != "" {
		t, err = time.Parse("2006-01-02 15:04:05.000 -07:00", m[1]+m[2])
	} else {
		t, err = time.ParseInLocation("2006-01-02 15:04:05.000", m[1], time.Local)
	}
	if err != nil {
		return Entry{}, false
	}
	e := Entry{Time: t}
	// version|level|channel|message. The message itself can contain "|".
	parts := strings.SplitN(m[3], "|", 4)
	if len(parts) == 4 {
		e.Level, e.Channel, e.Message = parts[1], parts[2], parts[3]
	} else {
		e.Message = m[3]
	}
	return e, true
}

// Splitter cuts a stream of appended log bytes into entries. Feed it the bytes as they arrive.
// It keeps a partial last line, and an entry whose JSON body is not complete yet, until more bytes come.
type Splitter struct {
	partial        []byte
	historicalLine bool
	cur            *Entry
	body           strings.Builder
	tooBig         bool
}

// MarkHistory keeps a partial entry across the start of a live tail without reporting it as live.
func (s *Splitter) MarkHistory() {
	s.historicalLine = len(s.partial) > 0
	if s.cur != nil {
		s.cur.Historical = true
	}
}

// Feed adds bytes and returns the entries that are complete.
func (s *Splitter) Feed(b []byte) []Entry {
	s.partial = append(s.partial, b...)
	var out []Entry
	for {
		i := bytes.IndexByte(s.partial, '\n')
		if i < 0 {
			break
		}
		line := strings.TrimRight(string(s.partial[:i]), "\r")
		s.partial = s.partial[i+1:]
		out = s.line(line, out)
		s.historicalLine = false
	}
	// Do not keep a huge buffer when a file has no newlines.
	if len(s.partial) > maxBody {
		s.partial = s.partial[:0]
		s.historicalLine = false
	}
	return out
}

// Flush returns the held entry when the file has been idle, so a last header-only line is not held forever.
// A notification header waits for its JSON body.
func (s *Splitter) Flush() []Entry {
	if s.cur == nil || s.body.Len() > 0 || strings.HasPrefix(s.cur.Message, "Got notification") {
		return nil
	}
	return s.emit(nil)
}

func (s *Splitter) line(line string, out []Entry) []Entry {
	if e, ok := parseHeader(line); ok {
		out = s.emit(out)
		e.Historical = s.historicalLine
		s.cur = &e
		return out
	}
	if s.cur == nil {
		return out // text before the first header (for example after a rotation)
	}
	if s.body.Len()+len(line) > maxBody {
		s.tooBig = true
	}
	if !s.tooBig {
		if s.body.Len() > 0 {
			s.body.WriteByte('\n')
		}
		s.body.WriteString(line)
	}
	// The game closes a JSON body with "}" at the start of a line. Emit it at once so events are not delayed.
	if line == "}" && !s.tooBig && json.Valid([]byte(strings.TrimSpace(s.body.String()))) {
		out = s.emit(out)
	}
	return out
}

func (s *Splitter) emit(out []Entry) []Entry {
	if s.cur == nil {
		return out
	}
	e := *s.cur
	if !s.tooBig {
		e.Body = strings.TrimSpace(s.body.String())
	}
	s.cur = nil
	s.body.Reset()
	s.tooBig = false
	return append(out, e)
}

// Split parses a complete text at once. Use it for tests and whole files.
func Split(text string) []Entry {
	var s Splitter
	out := s.Feed([]byte(text))
	if !strings.HasSuffix(text, "\n") {
		out = append(out, s.Feed([]byte("\n"))...)
	}
	return append(out, s.emit(nil)...)
}
