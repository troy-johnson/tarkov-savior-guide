package app

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"html/template"
	"net"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/troy-johnson/tarkov-savior-guide/tray/squad"
)

// Server is the local settings page. It listens on 127.0.0.1 only, on a random port, and every request
// must carry a random token.
type Server struct {
	App   *App
	token string
	ln    net.Listener
	host  string
}

// Listen opens the settings page on a random loopback port.
func Listen(a *App) (*Server, error) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return nil, err
	}
	b := make([]byte, 24)
	if _, err := rand.Read(b); err != nil {
		ln.Close()
		return nil, err
	}
	s := &Server{App: a, token: hex.EncodeToString(b), ln: ln, host: ln.Addr().String()}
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
	switch {
	case r.URL.Path == "/" && r.Method == http.MethodGet:
		s.render(w, "settings", r.URL.Query().Get("msg"))
	case r.URL.Path == "/status" && r.Method == http.MethodGet:
		s.render(w, "status", "")
	case r.URL.Path == "/save" && r.Method == http.MethodPost:
		s.save(w, r)
	default:
		http.NotFound(w, r)
	}
}

func (s *Server) save(w http.ResponseWriter, r *http.Request) {
	c := s.App.Config()
	msg := "Saved."
	if v := strings.TrimSpace(r.PostFormValue("invite")); v == "" {
		c.Squad = ""
	} else if id, err := squad.ParseInvite(v); err != nil {
		msg = err.Error()
	} else {
		c.Squad = id
	}
	c.Player, c.PlayerName = "", ""
	if p := r.PostFormValue("player"); p != "" {
		for _, pl := range s.App.Status().Squad.Players {
			if pl.ID == p {
				c.Player, c.PlayerName = pl.ID, pl.Name
			}
		}
		if c.Player == "" {
			// The list has not loaded yet: keep the saved choice.
			old := s.App.Config()
			if old.Player == p {
				c.Player, c.PlayerName = old.Player, old.PlayerName
			}
		}
	}
	c.LogsDir = strings.TrimSpace(r.PostFormValue("logsDir"))
	c.SharePositions = r.PostFormValue("sharePositions") == "on"
	c.ScreenshotsDir = strings.TrimSpace(r.PostFormValue("screenshotsDir"))
	c.StartWithOS = r.PostFormValue("startWithWindows") == "on"
	c.Paused = r.PostFormValue("paused") == "on"
	if err := s.App.Apply(c); err != nil {
		msg = err.Error()
	}
	http.Redirect(w, r, "/?t="+s.token+"&msg="+url.QueryEscape(msg), http.StatusSeeOther)
}

type pageData struct {
	Token   string
	Msg     string
	Invite  string
	S       Status
	Summary string
	Site    string
	Page    string
}

func (s *Server) render(w http.ResponseWriter, page, msg string) {
	st := s.App.Status()
	d := pageData{Token: s.token, Msg: msg, S: st, Summary: s.App.Summary(), Site: SiteURL, Page: page}
	if st.Config.Squad != "" {
		d.Invite = SiteURL + "#/join/" + st.Config.Squad
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	if err := pages.ExecuteTemplate(w, page, d); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
	}
}

var pages = template.Must(template.New("").Funcs(template.FuncMap{
	"clock": func(t time.Time) string { return t.Local().Format("15:04:05") },
	"ago": func(t time.Time) string {
		if t.IsZero() {
			return "never"
		}
		return time.Since(t).Round(time.Second).String() + " ago"
	},
}).Parse(`
{{define "head"}}<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Exfil</title>{{if eq .Page "status"}}<meta http-equiv="refresh" content="5">{{end}}
<style>
body{font:15px/1.45 system-ui,sans-serif;max-width:720px;margin:24px auto;padding:0 16px;color:#1d1f21;background:#f6f5f2}
h1{font-size:22px;margin:0 0 4px}h2{font-size:17px;margin:24px 0 8px}
nav a{margin-right:14px}.card{background:#fff;border:1px solid #ddd;border-radius:8px;padding:14px 16px;margin:12px 0}
label{display:block;margin:10px 0 4px;font-weight:600}input[type=text],select{width:100%;box-sizing:border-box;padding:7px;font:inherit}
.check{font-weight:400;display:flex;gap:8px;align-items:flex-start}.hint{color:#555;font-size:13px;margin:2px 0}
.msg{background:#eef6ee;border:1px solid #9c9;padding:8px 12px;border-radius:6px}.warn{background:#fff4e0;border-color:#e8b860}
button{font:inherit;padding:8px 18px;margin-top:14px}table{border-collapse:collapse;width:100%}td{padding:3px 8px 3px 0;vertical-align:top}
td.t{color:#666;white-space:nowrap;width:1%}
</style></head><body><h1>Exfil tray app</h1><p class="hint">{{.Summary}}</p>
<nav><a href="/?t={{.Token}}">Settings</a><a href="/status?t={{.Token}}">Status</a><a href="{{.Site}}" target="_blank" rel="noreferrer noopener">Open Exfil</a></nav>{{end}}

{{define "settings"}}{{template "head" .}}
{{if .Msg}}<p class="msg">{{.Msg}}</p>{{end}}
<form method="post" action="/save" class="card"><input type="hidden" name="t" value="{{.Token}}">
<label for="invite">Squad invite link</label>
<input type="text" id="invite" name="invite" value="{{.Invite}}" placeholder="https://.../#/join/..." autocomplete="off">
<p class="hint">Copy it on the Exfil site: Squad, then "Copy invite link".</p>
<label for="player">You are</label>
{{if .S.Squad.Players}}<select id="player" name="player"><option value="">Choose your player</option>
{{range .S.Squad.Players}}<option value="{{.ID}}"{{if eq .ID $.S.Config.Player}} selected{{end}}>{{.Name}}</option>{{end}}</select>
{{else if .S.Config.Squad}}<p class="hint">Connecting to the squad ({{.S.Squad.State}}{{if .S.Squad.Err}}: {{.S.Squad.Err}}{{end}}). <a href="/?t={{.Token}}">Reload</a> to see the players.</p>
{{if .S.Config.Player}}<input type="hidden" name="player" value="{{.S.Config.Player}}">{{end}}
{{else}}<p class="hint">Paste the invite link and save first.</p>{{end}}
<label for="logsDir">Game Logs folder</label>
<input type="text" id="logsDir" name="logsDir" value="{{.S.Config.LogsDir}}" placeholder="C:\Battlestate Games\Escape from Tarkov\Logs">
<p class="hint">{{if .S.Watcher.Err}}Problem: {{.S.Watcher.Err}}{{else if .S.Watcher.Session}}Reading {{.S.Watcher.Session}}.{{end}}</p>
<label class="check"><input type="checkbox" name="sharePositions"{{if .S.Config.SharePositions}} checked{{end}}>
<span>Share my position from screenshots<br><span class="hint">Off by default. When on, and only during a raid, the app reads the
<b>file name</b> of a screenshot that you take yourself, and sends your position to your squad. It never opens the image.</span></span></label>
<label for="screenshotsDir">Screenshots folder (optional)</label>
<input type="text" id="screenshotsDir" name="screenshotsDir" value="{{.S.Config.ScreenshotsDir}}" placeholder="{{.S.ShotsDir}}">
<p class="hint">{{if .S.ShotsErr}}Problem: {{.S.ShotsErr}}{{else}}Empty means {{.S.ShotsDir}}.{{end}}</p>
<label class="check"><input type="checkbox" name="startWithWindows"{{if .S.Config.StartWithOS}} checked{{end}}><span>Start with Windows</span></label>
<label class="check"><input type="checkbox" name="paused"{{if .S.Config.Paused}} checked{{end}}><span>Pause (read and send nothing)</span></label>
<button type="submit">Save</button></form>
<p class="hint">Exfil reads the game's log files and, if you turn it on, screenshot file names. It never touches the game process, its
memory or its files. Not affiliated with or approved by Battlestate Games. Use at your own risk.</p>
</body></html>{{end}}

{{define "status"}}{{template "head" .}}
<div class="card"><table>
<tr><td class="t">Squad</td><td>{{if .S.Config.Squad}}{{.S.Squad.State}}{{if .S.Squad.Err}} ({{.S.Squad.Err}}){{end}}{{else}}not set{{end}}</td></tr>
<tr><td class="t">Player</td><td>{{if .S.Config.PlayerName}}{{.S.Config.PlayerName}}{{else}}not chosen{{end}}</td></tr>
<tr><td class="t">Last write</td><td>{{ago .S.Squad.LastWrite}}{{if .S.Squad.Pending}}, {{.S.Squad.Pending}} waiting{{end}}</td></tr>
<tr><td class="t">Logs</td><td>{{if .S.Watcher.Err}}{{.S.Watcher.Err}}{{else}}{{.S.Watcher.Session}}{{end}}</td></tr>
<tr><td class="t">Game</td><td>{{if .S.GameActive}}active (log written {{ago .S.Watcher.LastActivity}}){{else}}no recent log activity{{end}}</td></tr>
<tr><td class="t">Mode</td><td>{{if .S.Mode}}{{.S.Mode}}{{else}}not known yet{{end}}</td></tr>
<tr><td class="t">Positions</td><td>{{if .S.Config.SharePositions}}on{{if .S.ShotsErr}} ({{.S.ShotsErr}}){{end}}{{else}}off{{end}}</td></tr>
<tr><td class="t">Raid</td><td>{{if .S.RaidState}}{{.S.RaidState}} {{.S.Map}}{{else}}none{{end}}</td></tr>
</table></div>
{{if .S.FormatErrors}}<p class="msg warn">{{.S.FormatErrors}} log entries had an unknown format and were skipped. A game update may have
changed the logs. Exfil does not try to work around this.</p>{{end}}
<h2>Recent events (newest first, up to 20)</h2>
<div class="card">{{if .S.Events}}<table>{{range .S.Events}}<tr><td class="t">{{clock .Time}}</td><td>{{.Text}}</td></tr>{{end}}</table>
{{else}}<p class="hint">No events yet. Events show here when you play.</p>{{end}}</div>
</body></html>{{end}}
`))
