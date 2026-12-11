//go:build windows

package watcher

import "golang.org/x/sys/windows/registry"

// Uninstall keys of the launcher and the Steam version (app 3932890).
var uninstallKeys = []string{
	`SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\EscapeFromTarkov`,
	`SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\EscapeFromTarkov`,
	`SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\Steam App 3932890`,
	`SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\Steam App 3932890`,
}

// installLocations reads InstallLocation from the uninstall keys. It only reads the registry.
func installLocations() []string {
	var out []string
	seen := map[string]bool{}
	for _, root := range []registry.Key{registry.CURRENT_USER, registry.LOCAL_MACHINE} {
		for _, view := range []uint32{0, registry.WOW64_64KEY, registry.WOW64_32KEY} {
			for _, path := range uninstallKeys {
				k, err := registry.OpenKey(root, path, registry.QUERY_VALUE|view)
				if err != nil {
					continue
				}
				v, _, err := k.GetStringValue("InstallLocation")
				k.Close()
				if err == nil && v != "" && !seen[v] {
					seen[v] = true
					out = append(out, v)
				}
			}
		}
	}
	return out
}
