// Package update checks the public Exfil release and stages a verified Windows executable.
package update

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

const (
	repo    = "troy-johnson/tarkov-savior-guide"
	asset   = "exfil-tray-windows.zip"
	maxSize = 64 << 20
)

type Release struct {
	Version string
	digest  string
}

func parseVersion(s string) ([3]int, error) {
	var v [3]int
	parts := strings.Split(s, ".")
	if len(parts) == 3 {
		for i, part := range parts {
			n, err := strconv.Atoi(part)
			if err != nil || n < 0 || strconv.Itoa(n) != part {
				return v, errors.New("expected a stable release version")
			}
			v[i] = n
		}
		return v, nil
	}
	return v, errors.New("expected a stable release version")
}

func get(url string, limit int64) ([]byte, error) {
	client := http.Client{Timeout: 90 * time.Second, CheckRedirect: func(req *http.Request, via []*http.Request) error {
		if len(via) > 4 || req.URL.Scheme != "https" || req.URL.Host != "release-assets.githubusercontent.com" {
			return errors.New("unexpected release redirect")
		}
		return nil
	}}
	res, err := client.Get(url)
	if err != nil {
		return nil, errors.New("cannot reach GitHub. Check your connection and try again")
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("GitHub returned %s", res.Status)
	}
	return readLimit(res.Body, limit)
}

func readLimit(r io.Reader, limit int64) ([]byte, error) {
	data, err := io.ReadAll(io.LimitReader(r, limit+1))
	if int64(len(data)) > limit {
		return nil, errors.New("release file exceeds size limit")
	}
	return data, err
}

// Latest returns nil when the installed version is current or newer.
func Latest(current string) (*Release, error) {
	data, err := get("https://api.github.com/repos/"+repo+"/releases/latest", 1<<20)
	if err != nil {
		return nil, err
	}
	return latest(current, data)
}

func latest(current string, data []byte) (*Release, error) {
	var meta struct {
		Tag               string `json:"tag_name"`
		Draft, Prerelease bool
		Assets            []struct{ Name, Digest string }
	}
	if json.Unmarshal(data, &meta) != nil || meta.Draft || meta.Prerelease || !strings.HasPrefix(meta.Tag, "tray-v") {
		return nil, errors.New("no stable tray release found")
	}
	old, err := parseVersion(current)
	if err != nil {
		return nil, err
	}
	version := strings.TrimPrefix(meta.Tag, "tray-v")
	next, err := parseVersion(version)
	if err != nil {
		return nil, err
	}
	for i := range old {
		if next[i] < old[i] {
			return nil, nil
		}
		if next[i] > old[i] {
			break
		}
	}
	if old == next {
		return nil, nil
	}
	for _, a := range meta.Assets {
		if a.Name == asset && strings.HasPrefix(a.Digest, "sha256:") && len(a.Digest) == 71 {
			return &Release{Version: version, digest: a.Digest}, nil
		}
	}
	return nil, errors.New("the Windows ZIP or its checksum is missing")
}

func (r Release) Download() ([]byte, error) {
	data, err := get("https://github.com/"+repo+"/releases/download/tray-v"+r.Version+"/"+asset, maxSize)
	if err != nil {
		return nil, err
	}
	return unpack(data, r.digest)
}

func unpack(data []byte, digest string) ([]byte, error) {
	if fmt.Sprintf("sha256:%x", sha256.Sum256(data)) != digest {
		return nil, errors.New("the Windows ZIP failed verification")
	}
	z, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return nil, err
	}
	for _, f := range z.File {
		if f.Name != "Exfil/exfil-tray.exe" || !f.Mode().IsRegular() {
			continue
		}
		in, err := f.Open()
		if err != nil {
			return nil, err
		}
		defer in.Close()
		exe, err := readLimit(in, maxSize)
		if err != nil {
			return nil, err
		}
		if !bytes.HasPrefix(exe, []byte("MZ")) {
			return nil, errors.New("invalid Windows executable")
		}
		return exe, nil
	}
	return nil, errors.New("the release does not contain Exfil")
}

// Replace uses the same volume for both renames. Keep the old file until the new process starts.
func Replace(path string, exe []byte, start func() error) error {
	tmp, err := os.CreateTemp(filepath.Dir(path), "exfil-*.new")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	_, err = tmp.Write(exe)
	if closeErr := tmp.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	backup := path + ".previous"
	if err := os.Rename(path, backup); err != nil {
		return err
	}
	if err = os.Rename(tmp.Name(), path); err == nil {
		err = start()
	}
	if err != nil {
		if restore := os.Rename(backup, path); restore != nil {
			return fmt.Errorf("%w; restore %s manually: %v", err, backup, restore)
		}
	}
	return err
}
