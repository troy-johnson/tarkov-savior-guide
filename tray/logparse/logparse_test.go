package logparse

import (
	"strings"
	"testing"
	"time"
)

// Sample lines written from the published log formats. Ids are made up.
const appLog = `2026-12-08 19:02:11.402|1.1.2.0.47010|Info|application|Application awaken, updateQueue:'Update'
2026-12-08 19:02:40.118|1.1.2.0.47010|Info|application|Session mode: Regular
2026-12-08 19:03:02.517|1.1.2.0.47010|Info|application|PrepareSelectedProfileLocally ProfileId:aaaaaaaaaaaaaaaaaaaaaaaa AccountId:1111111
2026-12-08 19:05:10.020|1.1.2.0.47010|Debug|application|Matching with group id: 
2026-12-08 19:05:11.300|1.1.2.0.47010|Info|application|scene preset path:maps/woods_preset.bundle rcid:woods.scenespreset.asset
2026-12-08 19:05:24.871|1.1.2.0.47010|Info|application|LocationLoaded:8.11 real:13.57 diff:5.46
2026-12-08 19:06:01.004|1.1.2.0.47010|Info|application|MatchingCompleted:36.20 real:50.70 diff:5.40
2026-12-08 19:06:01.390|1.1.2.0.47010|Debug|application|TRACE-NetworkGameCreate profileStatus: 'Profileid: aaaaaaaaaaaaaaaaaaaaaaaa, Status: Busy, RaidMode: Online, Ip: 10.0.0.1, Port: 17010, Location: Woods, Sid: EU-FRA01G001_bbbbbbbbbbbbbbbbbbbbbbbb_08.12.26_18-06-00, GameMode: deathmatch, shortId: ABC123'
2026-12-08 19:06:40.552|1.1.2.0.47010|Info|application|GameStarting:71.30(13.70) real:80.20(14.30) diff:8.90
2026-12-08 19:06:52.611|1.1.2.0.47010|Info|application|GameStarted:82.70(11.30) real:92.30(12.00) diff:9.60
2026-12-08 19:40:03.910|1.1.2.0.47010|Info|application|Init: pstrGameVersion: Escape from Tarkov 1.1.2.0.47010
2026-12-08 19:41:00.000|1.1.2.0.47010|Info|application|Network game matching aborted
`

const notifLog = `2026-12-08 19:05:58.210|1.1.2.0.47010|Info|push-notifications|Got notification | UserConfirmed
{
  "type": "userConfirmed",
  "eventId": "cccccccccccccccccccccccc",
  "profileid": "aaaaaaaaaaaaaaaaaaaaaaaa",
  "profileToken": "dddddddddddddddddddddddddddddddd",
  "status": "Busy",
  "location": "woods",
  "raidMode": "Online",
  "shortId": "ABC123"
}
2026-12-08 19:12:44.001|1.1.2.0.47010|Info|push-notifications|Got notification | ChatMessageReceived
{
  "type": "new_message",
  "eventId": "eeeeeeeeeeeeeeeeeeeeeeee",
  "dialogId": "5935c25fb3acc3127c3d8cd9",
  "message": {
    "_id": "ffffffffffffffffffffffff",
    "uid": "5935c25fb3acc3127c3d8cd9",
    "type": 12,
    "dt": 1797000000,
    "text": "quest started",
    "templateId": "5ae449c386f7744bde357697 successMessageText",
    "hasRewards": true
  }
}
2026-12-08 19:12:44.002|1.1.2.0.47010|Info|push-notifications|NotificationManager.ProcessMessage | Received notification: Type: ChatMessageReceived, Time: 0, Duration: Default, ShowNotification: False
2026-12-08 19:39:40.133|1.1.2.0.47010|Info|push-notifications|Got notification | UserMatchOver
{
  "type": "userMatchOver",
  "eventId": "999999999999999999999999",
  "profileid": "aaaaaaaaaaaaaaaaaaaaaaaa",
  "status": "Free",
  "location": "Woods",
  "raidMode": "Online",
  "shortId": "ABC123",
  "additional_info": []
}
`

func kinds(evs []Event) string {
	var s []string
	for _, e := range evs {
		s = append(s, string(e.Kind))
	}
	return strings.Join(s, ",")
}

func parseAll(text string) []Event {
	var out []Event
	for _, e := range Split(text) {
		out = append(out, Parse(e)...)
	}
	return out
}

func TestApplicationLog(t *testing.T) {
	evs := parseAll(appLog)
	want := "session_mode,map_loading,location_loaded,raid_created,game_starting,game_started,back_to_menu,matching_aborted"
	if got := kinds(evs); got != want {
		t.Fatalf("kinds:\n got %s\nwant %s", got, want)
	}
	if evs[0].Mode != "regular" || evs[1].Map != "Woods" || evs[3].Map != "Woods" {
		t.Fatalf("fields: %+v %+v %+v", evs[0], evs[1], evs[3])
	}
	want0 := time.Date(2026, 12, 8, 19, 2, 40, 118e6, time.Local)
	if !evs[0].Time.Equal(want0) {
		t.Fatalf("time %v want %v", evs[0].Time, want0)
	}
}

func TestNotificationsLog(t *testing.T) {
	evs := parseAll(notifLog)
	if got := kinds(evs); got != "match_confirmed,task,match_over" {
		t.Fatalf("kinds %s", got)
	}
	if evs[0].Map != "Woods" {
		t.Fatalf("map %q", evs[0].Map)
	}
	if evs[1].TaskID != "5ae449c386f7744bde357697" || evs[1].Status != TaskFinished {
		t.Fatalf("task %+v", evs[1])
	}
	if evs[2].Map != "Woods" || evs[2].Exit != "" {
		t.Fatalf("match over %+v", evs[2])
	}
}

// The watcher gets bytes in any chunk size. The result must be the same.
func TestSplitterChunks(t *testing.T) {
	full := parseAll(notifLog + appLog)
	for _, size := range []int{1, 7, 64, 1000} {
		var s Splitter
		var evs []Event
		b := []byte(strings.ReplaceAll(notifLog+appLog, "\n", "\r\n"))
		for i := 0; i < len(b); i += size {
			j := min(i+size, len(b))
			for _, e := range s.Feed(b[i:j]) {
				evs = append(evs, Parse(e)...)
			}
		}
		for _, e := range s.Flush() {
			evs = append(evs, Parse(e)...)
		}
		if kinds(evs) != kinds(full) {
			t.Fatalf("size %d:\n got %s\nwant %s", size, kinds(evs), kinds(full))
		}
	}
}

// A notification header must wait for its body, even across an idle flush.
func TestSplitterWaitsForBody(t *testing.T) {
	var s Splitter
	lines := strings.SplitAfter(notifLog, "\n")
	if got := s.Feed([]byte(lines[0])); len(got) != 0 {
		t.Fatalf("emitted early: %v", got)
	}
	if got := s.Flush(); len(got) != 0 {
		t.Fatalf("flush emitted a notification without body")
	}
	got := s.Feed([]byte(strings.Join(lines[1:11], "")))
	if len(got) != 1 || Parse(got[0])[0].Kind != MatchConfirmed {
		t.Fatalf("got %+v", got)
	}
	// A header-only application line comes out on flush.
	s.Feed([]byte("2026-12-08 19:06:52.611|1.1.2.0.47010|Info|application|GameStarted:82.70 real:92.30 diff:9.60\n"))
	if got := s.Flush(); len(got) != 1 || Parse(got[0])[0].Kind != GameStarted {
		t.Fatalf("flush %+v", got)
	}
}

func TestParseTable(t *testing.T) {
	h := "2026-12-08 19:00:00.000|1.1.2.0.47010|Info|application|"
	n := "2026-12-08 19:00:00.000|1.1.2.0.47010|Info|push-notifications|Got notification | "
	chat := func(typ, tpl string) string {
		return n + "ChatMessageReceived\n{\n  \"type\": \"new_message\",\n  \"message\": {\n    \"type\": " + typ + ",\n    \"templateId\": \"" + tpl + "\"\n  }\n}\n"
	}
	tests := []struct {
		name, text string
		want       Event
		none       bool
	}{
		{name: "pvp", text: h + "Session mode: Regular", want: Event{Kind: SessionMode, Mode: "regular", RawMode: "Regular"}},
		{name: "seasonal", text: h + "Session mode: PvpSeason", want: Event{Kind: SessionMode, Mode: "seasonal", RawMode: "PvpSeason"}},
		{name: "pve", text: h + "Session mode: Pve", want: Event{Kind: SessionMode, Mode: "pve", RawMode: "Pve"}},
		{name: "odd mode", text: h + "Session mode: Arena", want: Event{Kind: SessionMode, Mode: "unknown", RawMode: "Arena"}},
		{name: "customs scene", text: h + "scene preset path:maps/customs_preset.bundle rcid:customs.scenespreset.asset", want: Event{Kind: MapLoading, Map: "bigmap"}},
		{name: "unknown scene", text: h + "scene preset path:maps/new_map_preset.bundle rcid:x", want: Event{Kind: MapLoading}},
		{name: "ground zero high", text: h + "TRACE-NetworkGameCreate profileStatus: 'Profileid: a, Status: Busy, RaidMode: Online, Location: Sandbox_high, Sid: x, shortId: ZZZ999'", want: Event{Kind: RaidCreated, Map: "Sandbox_high"}},
		{name: "cancelled", text: h + "Network game matching cancelled", want: Event{Kind: MatchingAborted}},
		{name: "quest started", text: chat("10", "5936d90786f7742b1420ba5b description"), want: Event{Kind: TaskChanged, TaskID: "5936d90786f7742b1420ba5b", Status: TaskStarted}},
		{name: "quest failed", text: chat("11", "5936d90786f7742b1420ba5b failMessageText"), want: Event{Kind: TaskChanged, TaskID: "5936d90786f7742b1420ba5b", Status: TaskFailed}},
		{name: "insurance", text: chat("2", "854f4e1f86f77426f0b0c4ba 0"), none: true},
		{name: "player chat", text: chat("1", ""), none: true},
		{name: "bad task id", text: chat("12", "not-an-id description"), want: Event{Kind: FormatError, Detail: "ChatMessageReceived"}},
		{name: "broken json", text: n + "ChatMessageReceived\n{\n  \"message\": {\n}\n", want: Event{Kind: FormatError, Detail: "ChatMessageReceived"}},
		{name: "raid ready", text: n + "GroupMatchRaidReady\n{\n  \"type\": \"groupMatchRaidReady\",\n  \"extendedProfile\": {\n    \"Info\": {\"Nickname\": \"Mate\", \"Side\": \"Usec\", \"Level\": 37}\n  }\n}\n", want: Event{Kind: MemberReady, Nickname: "Mate", Level: 37, Side: "Usec"}},
		{name: "raid ready visual", text: n + "GroupMatchRaidReady\n{\n  \"extendedProfile\": {\n    \"Info\": {\"Nickname\": \"Mate\"},\n    \"PlayerVisualRepresentation\": {\"Info\": {\"Level\": 12}}\n  }\n}\n", want: Event{Kind: MemberReady, Nickname: "Mate", Level: 12}},
		{name: "other notification", text: n + "GroupMatchInviteSend\n{\n  \"type\": \"groupMatchInviteSend\"\n}\n", none: true},
		{name: "other line", text: h + "driveType:SSD swapDriveType:SSD", none: true},
		{name: "timezone", text: "2026-12-08 19:00:00.000 +01:00|1.1.2.0.47010|Info|application|GameStarted:1 real:1 diff:0", want: Event{Kind: GameStarted}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			evs := parseAll(tc.text)
			if tc.none {
				if len(evs) != 0 {
					t.Fatalf("want no event, got %+v", evs)
				}
				return
			}
			if len(evs) != 1 {
				t.Fatalf("want 1 event, got %+v", evs)
			}
			got := evs[0]
			got.Time = time.Time{}
			if got != tc.want {
				t.Fatalf("got  %+v\nwant %+v", got, tc.want)
			}
			if got.String() == "" {
				t.Fatal("empty description")
			}
		})
	}
}

func TestTimezoneOffset(t *testing.T) {
	evs := parseAll("2026-12-08 19:00:00.000 +01:00|1.1.2.0.47010|Info|application|GameStarted:1 real:1 diff:0\n")
	if want := time.Date(2026, 12, 8, 18, 0, 0, 0, time.UTC); !evs[0].Time.Equal(want) {
		t.Fatalf("time %v want %v", evs[0].Time, want)
	}
}

func TestNormalizeMap(t *testing.T) {
	for in, want := range map[string]string{"interchange": "Interchange", "bigmap": "bigmap", "NewMap_2": "NewMap_2", "bad map!": "", "": ""} {
		if got := NormalizeMap(in); got != want {
			t.Errorf("NormalizeMap(%q) = %q, want %q", in, got, want)
		}
	}
}
