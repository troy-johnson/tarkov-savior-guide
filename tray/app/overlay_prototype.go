//go:build overlayprototype

package app

import (
	_ "embed"
	"encoding/json"
	"net/http"
	"strings"
)

//go:embed overlay_prototype.html
var previewHTML string

//go:embed overlay_prototype.js
var previewJS string

func init() {
	OverlayPrototype = func(a *App, w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "Read only", http.StatusMethodNotAllowed)
			return
		}
		switch r.URL.Path {
		case "/":
			w.Header().Set("Content-Security-Policy", "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; form-action 'none'; frame-ancestors 'none'")
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			// Listen generates a hexadecimal token. Do not expose the settings or squad data.
			_, _ = w.Write([]byte(strings.ReplaceAll(previewHTML, "TOKEN", r.URL.Query().Get("t"))))
		case "/preview.js":
			w.Header().Set("Content-Type", "text/javascript")
			_, _ = w.Write([]byte(previewJS))
		case "/raid":
			s := a.Status()
			var quests []string
			for _, e := range s.Events {
				if strings.HasPrefix(e.Text, "Quest ") {
					text, _, _ := strings.Cut(e.Text, " (not sent")
					quests = append(quests, text)
				}
			}
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]any{
				"state": s.RaidState, "map": s.Map, "mode": s.Mode, "quests": quests,
				"reading": s.Watcher.Session != "" && s.Watcher.Err == "",
			})
		default:
			http.NotFound(w, r)
		}
	}
}
