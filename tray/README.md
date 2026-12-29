# Exfil tray app (Windows)

Exfil is a small tray app for Windows. It reads the game's log files while you play. It sends parsed events
to your private squad on the Exfil site:

- your raid state (queuing, loading, in raid, raid over) and the map,
- trader quests that you start, finish, or fail,
- your position from a screenshot file name (only if you turn this on).

Exfil is not affiliated with or approved by Battlestate Games. Use it at your own risk.

## Install

1. Download `exfil-tray-windows.zip` from the newest `tray-v…` release on GitHub.
2. Unzip it. Double-click `exfil-tray.exe`.
3. Windows SmartScreen can show "Windows protected your PC", because the app is new and not signed.
   Click **More info**, then **Run anyway**.
4. Exfil asks to install itself to `%LocalAppData%\Programs\Exfil`. Click **Yes**.
   Exfil copies itself there, adds **Exfil** to the Start Menu, adds an entry in Settings > Apps, and
   starts from there. You can then delete the downloaded file. This is for your user only and needs no
   admin rights.
5. The Exfil setup window opens:
   1. On the Exfil site, open the profile menu and click **Copy invite link**. Paste it into Exfil.
      Click **Connect squad**.
   2. Choose your player. For a new install, **Start with Windows** starts checked. Clear it if you
      want to start Exfil yourself. Click **Save setup** to apply the setting.
   3. Exfil looks for the Logs folder. If it cannot find the folder, click **Browse…** and choose
      it, for example `C:\Battlestate Games\Escape from Tarkov\Logs`. Exfil checks that it holds the
      game's log folders (`log_…`). Start the game first if it has not created any logs yet.
   4. At **You're set**, click **View Status**.
6. Find the Exfil icon in the tray, next to the clock. Right-click it for **Status**, **Settings…**,
   **Open Exfil**, **Catch up missed quests**, **Check for updates…**, **Pause** and **Quit**.
   The icon is green when Exfil is connected to your squad and reads the game logs. It is grey otherwise.
   The tooltip shows the reason.

Status shows your player, squad, current raid and recent quest results. It marks quests recovered from
the current session's logs. Open **Advanced** in Settings to change the squad, player or game folders.
Updates keep your **Start with Windows** choice.

The settings window needs the Microsoft Edge WebView2 Runtime. Windows 10 and 11 usually have it. If it
is missing, Exfil opens the same pages in your default browser and says so at the top of the page.

## Share my position from screenshots (optional)

This setting is off by default. When you turn it on:

1. In a raid, press the game's screenshot key yourself. The game saves a file whose name holds your
   position, for example `2026-12-10[14-05]_123.45, 6.78, -90.12_… (0).png`.
2. Every 2 seconds Exfil lists the names in `Documents\Escape from Tarkov\Screenshots` (or the folder that you
   enter in the settings). For a new name, it reads the x, y, z numbers from the name.
3. Only while a raid is in progress, Exfil puts that position into your `live-raid` record. Your squad sees
   you on the map. At the end of the raid, or when you turn the setting off, Exfil clears the position.

Exfil never opens, changes, renames, or deletes a screenshot. Screenshots from before you turned the setting
on do not count. Exfil never takes a screenshot for you.

To open the window again, start Exfil from the Start Menu. If Exfil is already running, it opens
Status or resumes setup. It does not start a second copy.

To update an installed copy, click **Check for updates…** in the tray menu. Check the version and click **Yes**.
Exfil verifies the ZIP against the SHA-256 checksum from GitHub, replaces the program and restarts. It keeps your settings.
If your version has no update command, quit Exfil and run the new `exfil-tray.exe` once. Click **Yes** to install it.

To remove:

1. Open Windows Settings > Apps > Installed apps (or "Apps & features"). Find **Exfil** and click
   **Uninstall**. You can also run `"%LocalAppData%\Programs\Exfil\exfil-tray.exe" --uninstall`.
2. Click **Yes**. Exfil quits the running copy. Then it removes the Start Menu shortcut, the
   "Start with Windows" value, the Apps entry, and `%LocalAppData%\Programs\Exfil`. The folder is
   deleted a few seconds after the uninstaller closes, by a short hidden `cmd` command.
3. Exfil asks if you want to keep your settings in `%AppData%\Exfil`. Click **No** to delete them.

The uninstaller removes only these places. It never touches the game or its folders.

## What Exfil reads

- The newest session folder in the game's `Logs` folder: the `application` and `notifications` log files.
  Exfil opens them read-only, with shared access, and polls for new lines every 2 seconds.
  It reads this session from the beginning to recover quests, including from rotated files.
  It does this on start, on resume, and when you choose a player or Exfil connects to your squad.
- While paused, Exfil reads and sends no game data. When you resume, it recovers quests from the current session.
  It does not replay earlier raids, map selections, or positions. For older sessions, use **Catch up missed quests**.
  The link opens the site in your default browser.
- The registry uninstall entry of the game, only to find the `Logs` folder.
- Only if you turn on "Share my position from screenshots": the **names** of new files in
  `Documents\Escape from Tarkov\Screenshots`. Exfil never opens the image files.
- Its own settings in `%AppData%\Exfil\config.json`, and its own Start Menu shortcut and Apps entry. The settings window keeps its WebView2 data in
  `%AppData%\Exfil\WebView2`.
- Only when you click **Browse…**: the folder that you choose, to check that it holds the game's log
  folders or screenshots (names only).

## What Exfil sends

When you check for updates, Exfil contacts GitHub for the latest public release. It downloads the ZIP only after you confirm.
Exfil sends game progress to the Exfil squad server (`tarkov-savior-sync.troyjohnson.workers.dev`). It writes only
to your own player in your private squad:

- `live-raid`: raid state, map id, game mode, raid start and end time, and your position if you turned it on.
- `task-<quest id>`: a quest moves to "in progress" or "done". A failed quest becomes "blocked" (the site's
  status for failed), but only when it was "in progress". Exfil never changes a quest that is "done".

Exfil checks recovered quests against current squad progress after it connects. It keeps newer site edits,
does not reopen a failed quest from a recovered start, and uses the play mode at the time of each event.
It sends no event if the mode is unknown. The Status page marks recovered quests and shows why it skipped a change.

The logs do not contain your player level. Set it under **Your levels** on the site's Quests page.

Exfil never sends raw log lines, profile ids, account ids, tokens, or server addresses.

## What Exfil never does

- It never opens the game process, reads its memory, or looks at its modules.
- It never injects code, hooks the game or DirectX, or puts files in the game folder.
- It never presses keys, takes screenshots, or runs macros.
- It never writes, renames, moves, or deletes game logs or screenshots.
- It never shows a window over the game. It has a tray icon and one normal window, "Exfil", for its
  settings and status. That window is never "always on top".
- It never asks for admin rights, and installs no driver and no service.
- It never asks for your game login, and never automates traders, the flea market, or the hideout.

## The rules Exfil follows

1. Do not open a handle to the game. Find out if the game runs only from new lines in its log files.
2. Do not inject code or hook anything. Put nothing in the game folder.
3. Do not send key presses or mouse input. Take no screenshots.
4. Open files read-only and let the game keep writing them. Never change game files.
5. Read screenshot file names only, never the images. This is off by default. You take the screenshot yourself.
6. Use a tray icon and one normal window for settings and status. No window on top of the game.
7. Run as a normal user. No admin rights, no driver, no service.
8. Run from `%LocalAppData%\Programs\Exfil`, with the plain name `exfil-tray.exe`. No packers.
9. Send only parsed events. Never send raw log lines, profile ids, account ids, or tokens.
10. Share progress only with your private squad. Contact GitHub only for updates you request.
11. If a log format changes, skip what Exfil cannot read and show it on the Status page. Never work around a
    BattlEye block.
12. No game login, no trader or flea or hideout automation, and no "Tarkov" in the app name.

No one can promise that a third-party tool is safe to use with the game. Exfil makes no such claim.

## What the exe imports

You can check this with any PE viewer. The settings window and the folder dialog did not change this list.
The import table of `exfil-tray.exe` lists only `kernel32.dll`, with
the functions that the Go runtime needs: `GetProcAddress`, `LoadLibraryExW`, `CreateThread`, `VirtualAlloc`,
`VirtualFree`, `VirtualQuery`, `CreateEventA`, `SetEvent`, `WaitForSingleObject`, `WaitForMultipleObjects`,
`CreateIoCompletionPort`, `GetQueuedCompletionStatusEx`, `PostQueuedCompletionStatus`, `CreateWaitableTimerExW`,
`SetWaitableTimer`, `SuspendThread`, `ResumeThread`, `GetThreadContext`, `SetThreadContext`, `DuplicateHandle`,
`CloseHandle`, `WriteFile`, `WriteConsoleW`, `GetStdHandle`, `GetConsoleMode`, `SetConsoleCtrlHandler`,
`GetSystemInfo`, `GetSystemDirectoryA`, `GetProcessAffinityMask`, `SetProcessPriorityBoost`,
`GetEnvironmentStringsW`, `FreeEnvironmentStringsW`, `GetCurrentThreadId`, `QueryPerformanceCounter`,
`SwitchToThread`, `TlsAlloc`, `SetErrorMode`, `GetErrorMode`, `WerGetFlags`, `WerSetFlags`,
`RaiseFailFastException`, `RtlLookupFunctionEntry`, `RtlVirtualUnwind`, `AddVectoredExceptionHandler`,
`AddVectoredContinueHandler`, and `ExitProcess`. The thread-context functions act only on the app's own threads.

Go loads every other Windows function by name when the code first calls it. The exe holds the names of many
Windows functions as text, for example `ReadProcessMemory`, `WriteProcessMemory`, `VirtualProtectEx`,
`OpenProcess`, and `Process32First`. These names come from the function tables of Go's `syscall` package and of
`golang.org/x/sys/windows`, which the tray library `fyne.io/systray` and the WebView2 library need. A plain Go "hello world" for
Windows already holds `OpenProcess` and `Process32First`. Exfil never calls any of these functions. To
check, search the source in `tray/` for them: only this README names them. The WebView2 library's
source does not name them either.

The functions that Exfil itself calls are:

- Files and registry: `CreateFileW` (read-only, shared), `ReadFile`, `RegOpenKeyExW` and `RegQueryValueExW`
  (uninstall keys), `RegCreateKeyExW`, `RegSetValueExW` and `RegDeleteValueW` (only the `Exfil` value in
  the current user's Run key), `SHGetKnownFolderPath` (the Documents folder, for screenshot positions).
- App: `CreateMutexW`, `MessageBoxW`, `ShellExecuteW` (opens the site in your browser).
- One copy at a time: `CreateEventW` (the named events `Local\ExfilTrayShow` and `Local\ExfilTrayQuit`),
  `WaitForMultipleObjects`, and, in a second start or the uninstaller, `OpenEventW`, `SetEvent`,
  `OpenMutexW`, and `AllowSetForegroundWindow` (so that the running copy can bring its window to the
  front).
- Install and uninstall: `CoCreateInstance` (the Windows `ShellLink` object) with `IShellLinkW` and
  `IPersistFile` for the Start Menu shortcut, `SHGetKnownFolderPath` (the Start Menu and AppData folders),
  `RegCreateKeyExW`, `RegSetValueExW`, and `RegDeleteKeyW` (only the current user's
  `Software\Microsoft\Windows\CurrentVersion\Uninstall\Exfil` key), `CreateProcessW` (starts the installed
  copy, and the hidden `cmd.exe /c ping … & rmdir` that deletes the install folder after the uninstaller
  ends), and the file functions that copy the exe and delete Exfil's own folders.
- Tray, through the tray library: `Shell_NotifyIconW` and the menu and window functions of `user32.dll`
  for a hidden message window.
- Settings window: `RegisterClassExW`, `CreateWindowExW`, `DefWindowProcW`, `ShowWindow`, `UpdateWindow`,
  `SetForegroundWindow`, `IsIconic`, `SetWindowPos`, `GetDpiForWindow`, `GetSystemMetrics`, `LoadImageW`
  (the app's own icon), `LoadCursorW`, `GetMessageW`, `TranslateMessage`, `DispatchMessageW`,
  `PostMessageW`, `PostQuitMessage`, `DestroyWindow`, `GetModuleHandleW`, `CoInitializeEx`, and
  `CoUninitialize`. The WebView2 library `github.com/wailsapp/go-webview2` finds the installed WebView2
  Runtime in the registry, reads the version of its DLL (`GetFileVersionInfoW`, `VerQueryValueW`), loads
  `EmbeddedBrowserWebView.dll` from the Runtime folder with `LoadLibraryExW`, and talks to it with COM
  calls. It loads no DLL from memory. Exfil turns off the developer tools, the context menu, and web
  messages in that window.
- Folder dialog: `CoCreateInstance` (the Windows `FileOpenDialog`, in folder mode),
  `SHCreateItemFromParsingName` (the start folder), and `CoTaskMemFree`.

The exe has resources: the Exfil icon, version information ("Exfil tray app"), and a manifest. The manifest
asks for the normal user level (`asInvoker`, no admin rights) and marks the app as DPI aware.

## Build from source

Exfil is written in Go and needs no C compiler.

```sh
cd tray
go test ./...
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -ldflags "-H windowsgui -s -w -X main.version=0.0.0-dev" -o exfil-tray.exe ./cmd/exfil-tray
```

`go generate ./...` refreshes the quest list (`tasks/ids.txt`) from `src/data/trader-tasks*.json`, the
tray map names from `src/data/location-ids.json`, and the icon files (see below).

### Change the logo

The logo art is in `tray/icon`: `exfil-green.svg`, `exfil-grey.svg`, and
`png/exfil-<green|grey>-<size>.png` for the sizes 16, 20, 24, 32, 40, 48, 64, 128, 256, and 512 (square,
with transparency). Green means "connected and reading the logs"; grey is every other state.

1. Replace the files, or copy them in: `cd tray/icon && go run ./gen -from <folder with the same names>`.
2. Run `cd tray/icon && go generate`. It checks the sizes and writes:
   - `tray/cmd/exfil-tray/rsrc_windows_amd64.syso`: the exe icon (16 to 256 px), the manifest, and the
     version information,
   - `public/favicon.svg` (also the site's header logo), `public/favicon.png` (32 px), and
     `public/apple-touch-icon.png` (180 px, on the dark tile colour).
3. Commit the changed files. The tray icon needs no extra step: the app embeds `png/` and builds its
   `.ico` (16 to 48 px) at start.

On macOS and Linux, `go run ./cmd/exfil-tray` runs the app without a tray icon and prints the window URL.
That is only for development.

To test against a squad server on your own computer, run `cd worker && npx wrangler dev`, then run
`EXFIL_E2E_SERVER=http://127.0.0.1:8787 go test -run TestLocalWorker ./app/`. The test makes a throwaway squad.

The log formats were learned by reading the source of TarkovMonitor (GPL-3.0). Exfil copies no code from it.
