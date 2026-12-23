# athelete_app

A training and health dashboard for Apple Watch. It reads the `export.zip` that Apple's Health app makes, in the browser, and draws eleven screens from it: today, health, tennis, workouts, a workout analyzer, a plan calendar, races, year in review, nutrition, goals and notes, and wearables.

The export is opened in the browser and never uploaded. There is no account and no tracking. If you want the dashboard to update itself, it can keep your daily numbers in a small private store of your own.

Live at **https://athelete-app.vercel.app**

![The Today screen, showing a made-up athlete](docs/today.jpg)

## Use it

1. On the iPhone, open **Health**, tap your picture, then **Export All Health Data**.
2. Open the site and choose the `export.zip`.
3. Your numbers stay in that browser. To carry them to another device, use **Setup > Save a copy** and open that file there.

On an iPhone, add the site to the Home Screen first and load the export inside that app. Safari clears a site's saved data after a week without a visit, but keeps it for Home Screen apps.

## Keep it up to date by itself

A website can't read Apple Health. An iPhone app can, so [Health Auto Export](https://apps.apple.com/app/id1115567069) sends new numbers to this site a few times a day. Sending by itself is part of that app's paid plan.

```
Apple Watch → Health → Health Auto Export → /api/health → private store → dashboard
```

Set up the store once, from this folder:

```sh
vercel blob create-store dashboard --access private --region bom1
vercel env add DASHBOARD_KEY production    # paste a long random key
vercel deploy --prod
```

Then, on each device, open **Setup > Connect this device** and enter the key. On the iPhone, **Setup > Daily pickup** has two buttons that fill in the app for you.

- Every request for private data needs the key. Without it the site shows the public tennis page and nothing more.
- Only numbers a screen uses are kept. Routes, device names and every other metric are dropped on arrival.
- The phone sends the last seven days each time, so a missed run mends itself. After a longer gap, load a new export.
- iOS only lets the app read Health while the iPhone is unlocked, so numbers arrive through the day, not at a fixed time.
- Shot counts don't pass through Apple Health. They still come from **Tennis > Update shots**.
- **Setup > Delete my health data** empties the store. Delete the two automations in the app as well, or new days keep arriving.

## What everyone can see

The site opens on one person's tennis, from `public/tennis.json`. That file holds when each session started, its minutes, shots, distance, energy and average heart rate, and nothing else. Delete it and the site opens on its start screen instead.

With daily pickup on, new tennis sessions join that page by themselves. **Setup > Daily pickup** has a switch for it.

## Tennis and SwingVision

Apple Health knows how long a session lasted and how hard the heart worked. SwingVision knows how many shots were hit, but its free plan has no export. A player's web profile does list every session with its shot count, so the Tennis screen can read that page:

1. Log in at swing.vision, click your picture and choose **Profile**.
2. Scroll until no more sessions load, select the whole page and copy it.
3. Paste it into **Tennis > Update shots**.

Each line is matched to the session the watch logged at the same time.

![The Tennis screen, showing a made-up athlete](docs/tennis.jpg)

## Watch a session again

Every tennis session has a play button. It opens a 3D court, true to size, where a player hits the session's shots one after another, at real speed. In the player you can:

- choose any other session, or any shot from the list;
- play only the serves, the backhands or any other kind;
- slow it down to a quarter, or repeat one shot;
- look from five places, one of them through the player's own eyes, and drag to look around;
- set your racket hand, height, shirt, doubles or singles, and the colour of the court under **Your game**.

The light is that of the hour and month of the session: the real height of the sun, dusk, or floodlights once it is dark. The players change ends as in a match.

![A filmed rally with the coach open. White: the ball that was played. Green: the better choice](docs/replay.jpg)

The watch gives totals for a session, not each shot, so this is a reconstruction:

- **From the session:** how many shots there were, how long it lasted, the time of day, and the heart rate at each moment if the watch kept it.
- **Filled in to fit:** which shot came when, its type, speed and direction. They follow the shares and speeds under **Your game** in the player.
- **Invented:** the other players. A session can be drawn as doubles or singles; **Your game** has the switch.
- A session without a shot count gets your usual number of shots an hour.

The same session always replays the same way. The ball obeys gravity, drag, spin and the bounce of a hard court.

The strokes are recorded ones: the opponent's from two open motion-capture collections, the player's own forehand and backhand from a video of him, each the average of several of his swings.

## Rallies from a video

**From your video**, first in the player's list, is different: 27 rallies with 78 of his shots, read from an 11-minute phone video. Nothing in it is filled in from totals.

- The camera is worked out from the lines of the court, the ball from its place in each picture, and the flight between two hits by fitting gravity, drag, spin and the bounce to it.
- For 58 of the 78 shots the ball itself was measured. The rest were partly out of the picture and join what was seen before and after.
- Speeds are within about a tenth. The other player was out of the picture, so where he stands follows from the ball. Where the last ball of a rally came down was never in the picture.

## The shot coach

For every filmed ball he answered, the coach plays about ten possible shots at seven depths, each up to 240 times with an assumed scatter, and counts how often it goes in, how far the other player has to run and where it leaves him. The best one is set beside what he played: speed, angle, direction, depth, and why.

It is advice from a model, for one against one. How much his shots scatter, how fast people run and what a short ball costs are assumptions. `src/replay/sure.json` says for each ball how often the advice stays the same when they change. The other player in it is a typical club player.


## Filters

**Tennis**, **Health** and **Workouts** have a row of filters: all time, the last 3 or 12 months, or one year. Tennis and Workouts also filter by length, by day of the week or by sport. Every card follows, and a table at the bottom lists every session that matches. **Year > All years** shows every day of every year at once.

## Tennis history

SwingVision deleted most of the sessions from September 2020 to August 2024. **Setup > Tennis history** counts every day between two dates as a tennis day. A day without a recording borrows one played at the same time of year, keeps the length inside limits you set, and scales shots, distance and energy to match.

Those days are plausible, not measured, so:

- they count on your own dashboard only, never on the public page;
- the comparison of nights after tennis leaves them out;
- tables you download say which rows were recorded and which were estimated. Train a model on the recorded ones: the others were made from them.

## Tables for a model

**Setup > Your data > Download every day as a table** gives one row a day: tennis minutes and shots, load, sleep, heart rate variability, resting heart rate and everything else that was measured. **Download these**, under the list of sessions, gives one row a session. Both have a column that says whether the tennis was recorded or estimated.

## Run it

Needs Node 22 or later.

```sh
npm install      # the store's library for api/, and three.js and esbuild for the replay
npm start        # build, then serve on http://localhost:4173
npm test
npm run build    # writes dist/
npm run sample   # rebuilds the made-up athlete
```

To try the store without Vercel, use a folder instead: `DASHBOARD_KEY=TEST STORE_DIR=private/store npm start`.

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
| `src/fill.js` | Setup > Tennis history |
| `src/relive.js` | The play buttons |
| `src/replay/` | The 3D replay, fetched only when a session is opened: `flight.js` the ball, `rally.js` the shots and rallies, `strokes.js` how each shot is played, `track.js` the footsteps, `court.js` and `place.js` the courts and what stands round them, `light.js` the sky and the lamps, `film.js` the rallies from the video, `coach.js` the shot coach and `verdict.js` its summary, `stage.js` the cameras, `main.js` the player's window |
| `src/filters.js`, `src/periods.js` | Filters, and the screens over a longer stretch |
| `src/pickup.js` | The key, the private store and daily pickup |
| `src/tables.js` | The two tables |
| `src/app.js` | Start screen, loading, setup |
| `api/`, `lib/` | The receiver, the private store and the key check, on Vercel |
| `build.mjs` | Puts it all into one page |
| `tools/` | The made-up athlete, the public tennis file, a local server, the player model |

Credits: [photos](public/photos/CREDITS.md), [player model and 3D](public/replay/CREDITS.md).
