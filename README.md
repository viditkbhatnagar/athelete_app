# athelete_app

A training and health dashboard for Apple Watch. It reads the `export.zip` that Apple's Health app makes, in the browser, and draws eleven screens from it: today, health, tennis, workouts, a workout analyzer, a plan calendar, races, year in review, nutrition, goals and notes, and wearables.

The export is opened in the browser and never uploaded. There is no server, no account and no tracking.

Live at **https://athelete-app.vercel.app**

![The Today screen, showing a made-up athlete](docs/today.jpg)

## Use it

1. On the iPhone, open **Health**, tap your picture, then **Export All Health Data**.
2. Open the site and choose the `export.zip`.
3. Your numbers stay in that browser. To carry them to another device, use **Setup > Save a copy** and open that file there.

On an iPhone, add the site to the Home Screen first and load the export inside that app. Safari clears a site's saved data after a week without a visit, but keeps it for Home Screen apps.

## What everyone can see

The site opens on one person's tennis, from `public/tennis.json`. That file holds when each session started, its minutes, shots, distance, energy and average heart rate, and nothing else. Delete it and the site opens on its start screen instead.

## Tennis and SwingVision

Apple Health knows how long a session lasted and how hard the heart worked. SwingVision knows how many shots were hit, but its free plan has no export. A player's web profile does list every session with its shot count, so the Tennis screen can read that page:

1. Log in at swing.vision, click your picture and choose **Profile**.
2. Scroll until no more sessions load, select the whole page and copy it.
3. Paste it into **Tennis > Update shots**.

Each line is matched to the session the watch logged at the same time.

![The Tennis screen, showing a made-up athlete](docs/tennis.jpg)

## Run it

Needs Node 22 or later. There is nothing to install.

```sh
npm start        # build, then serve on http://localhost:4173
npm test
npm run build    # writes dist/
npm run sample   # rebuilds the made-up athlete
```

To update the public tennis:

```sh
node tools/make-tennis.mjs export.zip --name Vidit --shots profile.txt
```

`profile.txt` is the text copied from the SwingVision profile page. Leave `--shots` out if there is nothing new.

## How the numbers are made

- **Heart rate zones** use heart rate reserve, with limits at 60, 70, 80 and 90%.
- **Load** is minutes multiplied by zone. Fitness is its 42-day average, fatigue its 7-day average.
- **Readiness** is this dashboard's own score, not Apple's: heart rate variability 35%, sleep 30%, resting heart rate 20%, load 15%, each against your own usual.
- **A recording left running** for over four hours, with the heart near rest for most of it, counts only its minutes with a raised heart rate.
- **Steps and distance** logged by both phone and watch are counted once.
- **Routes** are kept as outlines without coordinates, with the first and last 500 m left out.

It is insight only, not medical advice. A card without data is left out rather than filled in.

## Files

| Path | What it does |
| --- | --- |
| `src/reader.js` | Reads the export as a stream, in a worker |
| `src/core.js` | Settings, storage and the sums |
| `src/charts.js` | Charts, drawn as SVG |
| `src/screens.js`, `src/tennis.js` | The screens |
| `src/app.js` | Start screen, loading, setup |
| `build.mjs` | Puts it all into one page |
| `tools/` | The made-up athlete, the public tennis file, a local server |

Photo credits are in [public/photos/CREDITS.md](public/photos/CREDITS.md).
