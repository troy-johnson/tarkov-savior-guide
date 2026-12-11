# Exfil tray app (Windows)

Exfil is a small tray app for Windows. It reads the game's log files while you play. It sends parsed events
to your private squad on the Exfil site:

- your raid state (queuing, loading, in raid, raid over) and the map,
- trader quests that you start or finish,
- your position from a screenshot file name (only if you turn this on).

Exfil is not affiliated with or approved by Battlestate Games. Use it at your own risk.

## Install

1. Download `exfil-tray-windows.zip` from the newest `tray-v…` release on GitHub.
2. Unzip it. Double-click `exfil-tray.exe`.
3. Windows SmartScreen can show "Windows protected your PC", because the app is new and not signed.
   Click **More info**, then **Run anyway**.
4. Exfil asks to install itself to `%LocalAppData%\Programs\Exfil`. Click **Yes**.
   Exfil copies itself there and starts from there. You can then delete the downloaded file.
5. The settings page opens in your browser:
   1. On the Exfil site, open Squad and copy the invite link. Paste it in "Squad invite link". Click **Save**.
   2. Choose your player in "You are". Click **Save**.
   3. If "Game Logs folder" shows a problem, enter your folder, for example
      `C:\Battlestate Games\Escape from Tarkov\Logs`. Click **Save**.
6. Find the Exfil icon in the tray, next to the clock. Right-click it for Status, settings, Pause and Quit.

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

To update: quit Exfil from the tray icon, then run the new `exfil-tray.exe` and click **Yes**.

To remove: quit Exfil. Turn off "Start with Windows" first if you turned it on. Delete
`%LocalAppData%\Programs\Exfil` and `%AppData%\Exfil`.

## What Exfil reads

- The newest session folder in the game's `Logs` folder: the `application` and `notifications` log files.
  Exfil opens them read-only, with shared access, every 2 seconds, and reads only the new lines.
- The registry uninstall entry of the game, only to find the `Logs` folder.
- Only if you turn on "Share my position from screenshots": the **names** of new files in
  `Documents\Escape from Tarkov\Screenshots`. Exfil never opens the image files.
- Its own settings in `%AppData%\Exfil\config.json`.

## What Exfil sends

Exfil connects only to the Exfil squad server (`tarkov-savior-sync.troyjohnson.workers.dev`). It writes only
to your own player in your private squad:

- `live-raid`: raid state, map id, game mode, raid start and end time, and your position if you turned it on.
- `task-<quest id>`: a quest moves to "in progress" or "done". A failed quest becomes "blocked" (the site's
  status for failed), but only when it was "in progress". Exfil never changes a quest that is "done".

Exfil does not send your player level. The game logs have no line with your own level.

Exfil never sends raw log lines, profile ids, account ids, tokens, or server addresses.

## What Exfil never does

- It never opens the game process, reads its memory, or looks at its modules.
- It never injects code, hooks the game or DirectX, or puts files in the game folder.
- It never presses keys, takes screenshots, or runs macros.
- It never writes, renames, moves, or deletes game logs or screenshots.
- It never shows a window over the game. It has a tray icon, and its pages open in your browser.
- It never asks for admin rights, and installs no driver and no service.
- It never asks for your game login, and never automates traders, the flea market, or the hideout.

## The rules Exfil follows

1. Do not open a handle to the game. Find out if the game runs only from new lines in its log files.
2. Do not inject code or hook anything. Put nothing in the game folder.
3. Do not send key presses or mouse input. Take no screenshots.
4. Open files read-only and let the game keep writing them. Never change game files.
5. Read screenshot file names only, never the images. This is off by default. You take the screenshot yourself.
6. Use a tray icon only. Show settings and status in the browser. No window on top of the game.
7. Run as a normal user. No admin rights, no driver, no service.
8. Run from `%LocalAppData%\Programs\Exfil`, with the plain name `exfil-tray.exe`. No packers.
9. Send only parsed events. Never send raw log lines, profile ids, account ids, or tokens.
10. Connect only to the Exfil squad server, and share only with your private squad.
11. If a log format changes, skip what Exfil cannot read and show it on the Status page. Never work around a
    BattlEye block.
12. No game login, no trader or flea or hideout automation, and no "Tarkov" in the app name.

No one can promise that a third-party tool is safe to use with the game. Exfil makes no such claim.

## What the exe imports

You can check this with any PE viewer. The import table of `exfil-tray.exe` lists only `kernel32.dll`, with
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
`golang.org/x/sys/windows`, which the tray library `fyne.io/systray` needs. A plain Go "hello world" for
Windows already holds `OpenProcess` and `Process32First`. Exfil never calls any of these functions. To
check, search the source in `tray/` for them: only this README names them.

The functions that Exfil itself calls are: `CreateFileW` (read-only, shared), `ReadFile`, `RegOpenKeyExW` and
`RegQueryValueExW` (uninstall keys), `RegCreateKeyExW`, `RegSetValueExW` and `RegDeleteValueW` (only the
`Exfil` value in the current user's Run key), `CreateMutexW`, `MessageBoxW`, `ShellExecuteW`,
`SHGetKnownFolderPath` (the Documents folder, for screenshot positions), and, through the tray library, the `Shell_NotifyIconW` and menu and window
functions of `user32.dll` for a hidden message window.

## Build from source

Exfil is written in Go and needs no C compiler.

```sh
cd tray
go test ./...
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -ldflags "-H windowsgui -s -w" -o exfil-tray.exe ./cmd/exfil-tray
```

`go generate ./...` refreshes the quest list (`tasks/ids.txt`) from `src/data/trader-tasks*.json`.

On macOS and Linux, `go run ./cmd/exfil-tray` runs the app without a tray icon and prints the settings URL.
That is only for development.

To test against a squad server on your own computer, run `cd worker && npx wrangler dev`, then run
`EXFIL_E2E_SERVER=http://127.0.0.1:8787 go test -run TestLocalWorker ./app/`. The test makes a throwaway squad.

The log formats were learned by reading the source of TarkovMonitor (GPL-3.0). Exfil copies no code from it.
