//go:build windows

package screenshots

import "golang.org/x/sys/windows"

// documentsDir is the user's Documents folder, also when it is moved (for example to OneDrive).
func documentsDir() string {
	p, err := windows.KnownFolderPath(windows.FOLDERID_Documents, 0)
	if err != nil {
		return ""
	}
	return p
}
