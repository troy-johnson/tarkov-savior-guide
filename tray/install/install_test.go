package install

import (
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func testPaths() (Paths, string, string) {
	local, roaming := filepath.FromSlash("/u/AppData/Local"), filepath.FromSlash("/u/AppData/Roaming")
	programs := filepath.Join(roaming, "Microsoft", "Windows", "Start Menu", "Programs")
	return NewPaths(local, programs, filepath.Join(roaming, "Exfil")), local, roaming
}

func TestPaths(t *testing.T) {
	p, _, _ := testPaths()
	if p.Exe != filepath.FromSlash("/u/AppData/Local/Programs/Exfil/exfil-tray.exe") ||
		p.Shortcut != filepath.FromSlash("/u/AppData/Roaming/Microsoft/Windows/Start Menu/Programs/Exfil.lnk") {
		t.Fatalf("%+v", p)
	}
}

func TestUninstallEntry(t *testing.T) {
	p, _, _ := testPaths()
	e := UninstallEntry(p, "0.3.0", 12000, time.Date(2026, 12, 11, 0, 0, 0, 0, time.UTC))
	if e.Strings["UninstallString"] != `"`+p.Exe+`" --uninstall` || e.Strings["DisplayName"] != "Exfil" ||
		e.Strings["DisplayIcon"] != p.Exe+",0" || e.Strings["InstallLocation"] != p.Dir ||
		e.Strings["Publisher"] != Publisher || e.Strings["InstallDate"] != "20261211" ||
		e.DWords["NoModify"] != 1 || e.DWords["NoRepair"] != 1 || e.DWords["EstimatedSize"] != 12000 {
		t.Fatalf("%+v", e)
	}
}

func TestPlan(t *testing.T) {
	p, local, roaming := testPaths()
	plan, err := Plan(p, local, roaming, p.Exe, true)
	if err != nil {
		t.Fatal(err)
	}
	var kinds []string
	for _, a := range plan {
		kinds = append(kinds, a.Kind)
		// Every target is one of Exfil's own places.
		if !strings.Contains(a.Target, "Exfil") {
			t.Errorf("target %q", a.Target)
		}
	}
	if strings.Join(kinds, ",") != "run-value,shortcut,uninstall-key,folder-after-exit" {
		t.Fatalf("keep settings, run from the install folder: %v", kinds)
	}
	plan, _ = Plan(p, local, roaming, filepath.FromSlash("/u/Downloads/exfil-tray.exe"), false)
	if plan[3] != (Action{"settings", p.Settings}) || plan[4] != (Action{"folder", p.Dir}) {
		t.Fatalf("remove settings, run from Downloads: %v", plan)
	}
	// Folders that are not Exfil's are refused.
	bad := p
	bad.Dir = filepath.FromSlash("/u/AppData/Local/Programs")
	if _, err := Plan(bad, local, roaming, p.Exe, true); err == nil {
		t.Fatal("accepted the Programs folder")
	}
	bad = p
	bad.Settings = roaming
	if _, err := Plan(bad, local, roaming, p.Exe, false); err == nil {
		t.Fatal("accepted the AppData folder")
	}
}

func TestRemoveLaterCommand(t *testing.T) {
	dir := filepath.FromSlash("/u/AppData/Local/Programs/Exfil")
	c, err := RemoveLaterCommand(`C:\Windows\System32\cmd.exe`, dir)
	if err != nil || !strings.HasSuffix(c, `rmdir /s /q "`+dir+`"`) || !strings.Contains(c, "ping -n 4 127.0.0.1") {
		t.Fatalf("%q, %v", c, err)
	}
	for _, d := range []string{filepath.FromSlash(`/u/A&B/Exfil`), filepath.FromSlash(`/u/%X%/Exfil`), "relative"} {
		if _, err := RemoveLaterCommand("cmd.exe", d); err == nil {
			t.Errorf("accepted %q", d)
		}
	}
}
