// Command gen writes ids.txt from the site's quest data. Run it with "go generate ./..." in tray/.
package main

import (
	"encoding/json"
	"log"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

func main() {
	seen := map[string]string{}
	for _, f := range []string{"trader-tasks.json", "trader-tasks-pve.json", "quest-game-ids.json"} {
		b, err := os.ReadFile(filepath.Join("..", "..", "src", "data", f))
		if err != nil {
			log.Fatal(err)
		}
		var d struct {
			Tasks []struct {
				ID   string `json:"id"`
				Name string `json:"name"`
			} `json:"tasks"`
		}
		if err := json.Unmarshal(b, &d); err != nil {
			log.Fatalf("%s: %v", f, err)
		}
		for _, t := range d.Tasks {
			name := strings.Join(strings.Fields(t.Name), " ")
			if t.ID != "" && (seen[t.ID] == "" || name != "") {
				seen[t.ID] = name
			}
		}
	}
	if len(seen) < 100 {
		log.Fatalf("only %d quest ids: the data looks wrong", len(seen))
	}
	ids := make([]string, 0, len(seen))
	for id := range seen {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	var b strings.Builder
	for _, id := range ids {
		b.WriteString(id + "\t" + seen[id] + "\n")
	}
	if err := os.WriteFile("ids.txt", []byte(b.String()), 0o644); err != nil {
		log.Fatal(err)
	}
}
