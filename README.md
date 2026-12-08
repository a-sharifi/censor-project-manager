# Roto Manager

Desktop app (Ubuntu / Windows) for video editors who receive projects as `.rar` / `.zip` archives.

- **Project = archive.** Drop `From Lost Heiress to Royal Highness roto 323s.rar` onto the window → the file name becomes the project name, every video inside is listed with its real duration (read automatically).
- **Rate per minute (Toman).** Cost of every clip = duration ÷ 60 × rate.
- **Mark clips done** (click a row, Shift‑click for ranges, bulk mode). Per project and overall you get: done seconds, remaining seconds, earned amount, remaining amount, remaining files.
- **Dates are Jalali.** Start date = date the project was added, finish date is recorded automatically when the last clip is done (both editable). Optional deadline.
- **Extras:** payments / outstanding balance, client, notes, per-clip notes, CSV (Excel) export, backup & restore, daily goal, light/dark theme, Persian or Latin digits.
- **Statistics page:** period filter, daily trend, monthly performance, cumulative earnings, activity heat‑map & streaks, weekday / hour distribution, clip‑length histogram, project share, finance breakdown, pace & finish forecasts, deadline risk, records.

Data is stored locally (`data.json` + 20 rolling backups) in the app's user-data folder.

## Develop

```bash
npm install
node node_modules/electron/install.js   # only if the Electron binary was not downloaded
npm run dev          # Vite + Electron
npm run web          # UI only in a browser (mock storage). Add ?demo=1 for demo data
npm run test:importer -- "path/to/project.rar"
```

## Build installers

```bash
npm run dist:linux   # release/*.deb  and  release/*.AppImage   (Ubuntu)
npm run dist:win     # release/Roto-Manager-Setup-<ver>.exe     (Windows, NSIS installer)
npm run dist:all     # both, from Linux
```

Install on Ubuntu: `sudo apt install ./release/Roto-Manager-1.0.0-linux-amd64.deb`
(or `chmod +x *.AppImage && ./Roto-Manager-*.AppImage`).

A GitHub Actions workflow (`.github/workflows/build.yml`) builds both installers natively as well.

Supported inputs: `.rar`, `.zip`, a folder, or video files directly (mp4, mov, mkv, avi, webm, …).
Password‑protected archives and `.7z` are not supported.
