package update

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestStableUpgradeOnly(t *testing.T) {
	meta := []byte(`{"tag_name":"tray-v0.10.1","assets":[{"name":"exfil-tray-windows.zip","digest":"sha256:` + strings.Repeat("a", 64) + `"}]}`)
	for _, v := range []string{"0.10.1", "0.10.2", "1.0.0"} {
		if r, err := latest(v, meta); err != nil || r != nil {
			t.Fatalf("%s: %v %v", v, r, err)
		}
	}
	if r, err := latest("0.9.9", meta); err != nil || r == nil || r.Version != "0.10.1" {
		t.Fatal(r, err)
	}
	for _, bad := range []string{
		`{"tag_name":"tray-v1.2.3"}`,
		strings.Replace(string(meta), "tray-v", "other-v", 1),
		strings.Replace(string(meta), "0.10.1", "0.10.1-rc1", 1),
		strings.Replace(string(meta), "sha256:", "", 1),
		strings.Replace(string(meta), `"assets"`, `"prerelease":true,"assets"`, 1),
	} {
		if _, err := latest("0.1.0", []byte(bad)); err == nil {
			t.Fatal(bad)
		}
	}
}

func TestVerifyBeforeExtracting(t *testing.T) {
	for _, name := range []string{"Exfil/exfil-tray.exe", "../exfil-tray.exe"} {
		var buf bytes.Buffer
		w := zip.NewWriter(&buf)
		f, err := w.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err = f.Write([]byte("MZtest")); err != nil {
			t.Fatal(err)
		}
		if err = w.Close(); err != nil {
			t.Fatal(err)
		}
		digest := fmt.Sprintf("sha256:%x", sha256.Sum256(buf.Bytes()))
		exe, err := unpack(buf.Bytes(), digest)
		if name[0] == '.' {
			if err == nil {
				t.Fatal("unexpected archive path accepted")
			}
		} else if err != nil || string(exe) != "MZtest" {
			t.Fatal(err)
		}
		if _, err := unpack(buf.Bytes(), "wrong"); err == nil {
			t.Fatal("checksum ignored")
		}
	}
	if _, err := readLimit(strings.NewReader("123"), 2); err == nil {
		t.Fatal("oversized file accepted")
	}
}

func TestReplaceAndRollback(t *testing.T) {
	for _, fail := range []bool{true, false} {
		dir := t.TempDir()
		path := filepath.Join(dir, "exfil-tray.exe")
		if err := os.WriteFile(path, []byte("old"), 0600); err != nil {
			t.Fatal(err)
		}
		check := func(file, want string) {
			t.Helper()
			if b, err := os.ReadFile(file); err != nil || string(b) != want {
				t.Fatal(file, string(b), err)
			}
		}
		err := Replace(path, []byte("new"), func() error {
			check(path, "new")
			check(path+".previous", "old")
			if fail {
				return errors.New("launch failed")
			}
			return nil
		})
		if fail != (err != nil) {
			t.Fatal(err)
		}
		if fail {
			check(path, "old")
		} else {
			check(path, "new")
		}
		if files, _ := filepath.Glob(filepath.Join(dir, "*.new")); len(files) > 0 {
			t.Fatal(files)
		}
	}
}

func TestPublicRelease(t *testing.T) {
	if os.Getenv("EXFIL_TEST_RELEASE") != "1" {
		t.Skip("requires GitHub access")
	}
	r, err := Latest("0.0.0")
	if err != nil || r == nil {
		t.Fatal(err)
	}
	exe, err := r.Download()
	if err != nil {
		t.Fatal(err)
	}
	t.Logf("Verified Exfil %s, %d bytes", r.Version, len(exe))
}
