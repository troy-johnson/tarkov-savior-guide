// Package tasks knows the trader quest ids that the site tracks.
package tasks

//go:generate go run ./gen

import (
	_ "embed"
	"strings"
)

// ids.txt has one quest per line ("<id><TAB><name>"). "go generate" builds it from src/data/trader-tasks.json
// trader-tasks-pve.json and quest-game-ids.json (hand-kept quests).
//
//go:embed ids.txt
var idsText string

var known = func() map[string]string {
	m := map[string]string{}
	for _, line := range strings.Split(idsText, "\n") {
		id, name, _ := strings.Cut(strings.TrimSpace(line), "\t")
		if id != "" {
			m[id] = name
		}
	}
	return m
}()

// Known is true for a quest id in the site's quest list.
func Known(id string) bool { _, ok := known[id]; return ok }

// Name is the quest name, or the id when the name is not known.
func Name(id string) string {
	if n := known[id]; n != "" {
		return n
	}
	return id
}

// Count is the number of known quest ids.
func Count() int { return len(known) }
