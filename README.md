# FitApp

Personal fitness tracker built as an installable web app for iPhone. React, TypeScript and Vite, with all data stored on the device in IndexedDB.

## Run locally

```bash
npm install
npm run dev
```

## Deploy

Pushing to `main` builds and publishes to GitHub Pages through `.github/workflows/deploy.yml`. In the repo settings, set Pages > Source to "GitHub Actions". The base path follows the repository name automatically.

## Install on iPhone

Open the Pages URL in Safari, tap Share, then Add to Home Screen. Data entered in a Safari tab is kept separately from the installed app, so install before logging anything.

## Exercise data

`scripts/curate.py` builds `src/data/exercises.json` and the images in `public/exercises` from a local clone of [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain).

```bash
python3 scripts/curate.py path/to/free-exercise-db
```

## Project layout

```
src/app          shell, router, tab bar, update prompt
src/design       tokens and base styles
src/components   shared UI and charts
src/db           Dexie schema, types, seed routines, workout logic
src/features     today, train, progress, settings
src/lib          dates, stats, settings, backup
```
