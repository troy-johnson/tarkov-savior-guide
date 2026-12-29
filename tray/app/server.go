package app

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/troy-johnson/tarkov-savior-guide/tray/config"
	"github.com/troy-johnson/tarkov-savior-guide/tray/screenshots"
	"github.com/troy-johnson/tarkov-savior-guide/tray/squad"
	"github.com/troy-johnson/tarkov-savior-guide/tray/watcher"
)

// Server is the local settings page. It listens on 127.0.0.1 only, on a random port, and every request
// must carry a random token.
type Server struct {
	App     *App
	token   string
	ln      net.Listener
	host    string
	preview func(*App, http.ResponseWriter, *http.Request)
	saveMu  sync.Mutex
}

// Listen opens the settings page on a random loopback port.
func Listen(a *App) (*Server, error) {
	return listen(a, nil)
}

func ListenPreview(a *App) (*Server, error) {
	return listen(a, OverlayPrototype)
}

func listen(a *App, preview func(*App, http.ResponseWriter, *http.Request)) (*Server, error) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return nil, err
	}
	b := make([]byte, 24)
	if _, err := rand.Read(b); err != nil {
		ln.Close()
		return nil, err
	}
	s := &Server{App: a, token: hex.EncodeToString(b), ln: ln, host: ln.Addr().String(), preview: preview}
	go (&http.Server{Handler: s, ReadHeaderTimeout: 10 * time.Second}).Serve(ln)
	return s, nil
}

// URL is the address of a page, with the token.
func (s *Server) URL(page string) string {
	return "http://" + s.host + page + "?t=" + s.token
}

// Close stops the server.
func (s *Server) Close() error { return s.ln.Close() }

func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("Cache-Control", "no-store")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("X-Frame-Options", "DENY")
	h.Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'")
	// The Host check stops DNS rebinding: a web page cannot reach this server under another name.
	if r.Host != s.host {
		http.Error(w, "wrong host", http.StatusForbidden)
		return
	}
	tok := r.URL.Query().Get("t")
	if r.Method == http.MethodPost {
		tok = r.PostFormValue("t")
	}
	if subtle.ConstantTimeCompare([]byte(tok), []byte(s.token)) != 1 {
		http.Error(w, "This link has expired. Open the settings from the Exfil tray icon.", http.StatusForbidden)
		return
	}
	if s.preview != nil {
		s.preview(s.App, w, r)
		return
	}
	switch {
	case r.Method == http.MethodGet && (r.URL.Path == "/" || r.URL.Path == "/setup" || r.URL.Path == "/status" || r.URL.Path == "/settings"):
		s.page(w, r)
	case r.URL.Path == "/save" && r.Method == http.MethodPost:
		s.save(w, r)
	case r.URL.Path == "/open-site" && r.Method == http.MethodGet:
		// The site opens in the default browser, not in the settings window. 204 keeps the page as it is.
		dest := SiteURL
		switch r.URL.Query().Get("destination") {
		case "":
		case "catch-up":
			dest = CatchUpURL
		default:
			http.NotFound(w, r)
			return
		}
		if s.App.OpenURL != nil {
			s.App.OpenURL(dest)
		}
		w.WriteHeader(http.StatusNoContent)
	default:
		http.NotFound(w, r)
	}
}

// Only the overlayprototype build replaces the settings server with a read-only preview.
var OverlayPrototype func(*App, http.ResponseWriter, *http.Request)

func (s *Server) save(w http.ResponseWriter, r *http.Request) {
	s.saveMu.Lock()
	defer s.saveMu.Unlock()
	st := s.App.Status()
	c := st.Config
	switch r.PostFormValue("form") {
	case "connect":
		if st.configured() {
			s.redirect(w, r, "/settings", "", nil)
			return
		}
		id, err := squad.ParseInvite(r.PostFormValue("invite"))
		if err != nil {
			s.redirect(w, r, "/setup", "Paste the invite link from the Exfil site.", url.Values{"step": {"squad"}})
			return
		}
		c.Squad = id
		s.apply(w, r, c, "/setup", "/setup", "", "", nil)
	case "player":
		if c.Squad == "" || c.Player != "" || r.PostFormValue("squad") != c.Squad {
			s.redirect(w, r, "/", "", nil)
			return
		}
		p, ok := st.player(r.PostFormValue("player"))
		if !ok || !st.Connected {
			s.redirect(w, r, "/setup", "Choose a player from the squad list.", nil)
			return
		}
		c.Player, c.PlayerName = p.ID, p.Name
		if c.FirstSetup {
			c.StartWithOS = r.PostFormValue("startWithWindows") == "on"
			c.FirstSetup = false
		}
		step := "done"
		if st.logsUnavailable() {
			step = "logs"
		}
		err := s.App.Apply(c)
		if err != nil {
			s.redirect(w, r, "/setup", err.Error(), nil)
			return
		}
		s.redirect(w, r, "/setup", "", url.Values{"step": {step}})
	case "logs":
		if !st.configured() {
			s.redirect(w, r, "/setup", "", nil)
			return
		}
		dir, note := s.logsField(r)
		step := url.Values{"step": {"logs"}}
		if dir == "" {
			s.redirect(w, r, "/setup", note, step)
			return
		}
		c.LogsDir = dir
		if err := s.App.Apply(c); err != nil {
			s.redirect(w, r, "/setup", err.Error(), step)
			return
		}
		s.redirect(w, r, "/setup", "", url.Values{"step": {"done"}})
	case "resume":
		c.Paused = false
		s.apply(w, r, c, "/status", "/status", "", "", nil)
	case "settings":
		if !st.configured() {
			s.redirect(w, r, "/setup", "", nil)
			return
		}
		s.saveSettings(w, r, st)
	default:
		http.Error(w, "Unknown form.", http.StatusBadRequest)
	}
}

func (s *Server) saveSettings(w http.ResponseWriter, r *http.Request, st Status) {
	c := st.Config
	advanced := url.Values{}
	browse := r.PostFormValue("browse")
	logs := strings.TrimSpace(r.PostFormValue("logsDir"))
	shots := strings.TrimSpace(r.PostFormValue("screenshotsDir"))
	if browse != "" || logs != c.LogsDir || shots != c.ScreenshotsDir {
		advanced.Set("logs", "1")
	}
	invite := strings.TrimSpace(r.PostFormValue("invite"))
	if invite == "" {
		c.Squad = ""
	} else if id, err := squad.ParseInvite(invite); err == nil {
		c.Squad = id
	} else {
		s.redirect(w, r, "/settings", "Paste the invite link from the Exfil site.", advanced)
		return
	}
	if id := r.PostFormValue("player"); id != c.Player {
		if p, ok := st.player(id); ok {
			c.Player, c.PlayerName = p.ID, p.Name
		} else if id == "" {
			c.Player, c.PlayerName = "", ""
		}
	}
	c.LogsDir, c.ScreenshotsDir = logs, shots
	var note string
	if browse == "logs" || logs != "" {
		if dir, msg := s.logsField(r); dir != "" {
			c.LogsDir = dir
			if browse == "logs" {
				note = "Logs folder saved."
			}
		} else if msg != "" {
			note = msg
		}
	}
	if browse == "screenshots" {
		start := shots
		if start == "" {
			start = st.ShotsDir
		}
		if dir, msg := s.pick("Choose the game's Screenshots folder", start); dir != "" {
			if hint, err := screenshots.CheckDir(dir); err != nil {
				note = "Screenshots folder not changed: " + err.Error() + "."
			} else {
				c.ScreenshotsDir = dir
				note = "Screenshots folder saved. " + hint
			}
		} else if msg != "" {
			note = msg
		}
	}
	c.SharePositions = r.PostFormValue("sharePositions") == "on"
	c.StartWithOS = r.PostFormValue("startWithWindows") == "on"
	c.Paused = r.PostFormValue("paused") == "on"
	next := "/settings"
	if c.Squad != st.Config.Squad || c.Player == "" {
		next = "/setup"
	}
	s.apply(w, r, c, "/settings", next, "Saved.", note, advanced)
}

func (s *Server) logsField(r *http.Request) (string, string) {
	dir := strings.TrimSpace(r.PostFormValue("logsDir"))
	if r.PostFormValue("browse") == "logs" {
		start := dir
		if start == "" {
			start = watcher.DefaultLogsDir
		}
		dir, note := s.pick("Choose the game's Logs folder", start)
		if dir == "" {
			return "", note
		}
		if found, err := watcher.CheckLogsDir(dir); err == nil {
			return found, ""
		}
		return "", "Logs folder not changed. Choose the folder that holds the game's log folders."
	}
	if dir == "" {
		return "", "Choose the game's Logs folder."
	}
	found, err := watcher.CheckLogsDir(dir)
	if err != nil {
		return "", "Check the Logs folder: " + err.Error() + "."
	}
	return found, ""
}

func (s *Server) apply(w http.ResponseWriter, r *http.Request, c config.Config, onError, next, msg, note string, params url.Values) {
	if err := s.App.Apply(c); err != nil {
		s.redirect(w, r, onError, err.Error(), params)
		return
	}
	s.redirect(w, r, next, strings.TrimSpace(msg+" "+note), params)
}

func (s *Server) redirect(w http.ResponseWriter, r *http.Request, page, msg string, params url.Values) {
	if params == nil {
		params = url.Values{}
	}
	params.Set("t", s.token)
	if msg != "" {
		params.Set("msg", msg)
	}
	http.Redirect(w, r, page+"?"+params.Encode(), http.StatusSeeOther)
}

// pick shows the folder dialog. It returns the folder, or "" and a note when there is none.
func (s *Server) pick(title, start string) (string, string) {
	if s.App.PickFolder == nil {
		return "", "The folder dialog is only on Windows. Type the folder instead."
	}
	dir, err := s.App.PickFolder(title, start)
	if err != nil {
		return "", "The folder dialog did not open (" + err.Error() + "). Type the folder instead."
	}
	return dir, ""
}
