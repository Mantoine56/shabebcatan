# Shabeb Catan

The official record of the Shabeb Catan league: every game, a rating for every player, seasons,
belts, trophies, and a newspaper front page for each result.

Live at <https://shabebcatan.web.app>. A static site on Firebase Hosting that reads and writes
Firestore straight from the browser. No server, no functions, free tier.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173, in sandbox mode
```

Everywhere except the live site starts in **sandbox mode**: a private copy of the league kept in
your browser, seeded from `fixtures/live-2026-12-18.json`. That covers local development and
Firebase preview links, so trying a build out never writes a test result into the real record. The
live site has the same thing at `?sandbox`. Adding `?live` to any other address opens the real
league (a dev server also needs `VITE_FIREBASE_CONFIG` in `.env.local`, the project's web config as
JSON).

```bash
npm test           # engine tests, including the check against the real totals
npm run test:rules # security-rules tests (needs Java 25+ for the Firestore emulator)
npm run build      # typecheck and build into dist/
```

## Where the history comes from

| Era | Games | Source | Detail |
|---|---|---|---|
| The scrolls | 260 | `stats.csv` → `src/data/legacy.json` | Finishing rank per player, no dates. Bundled into the app, never edited by it. |
| App era | 202 and counting | Firestore `games` collection | Dated. Winner and second place(s). |

`npm run legacy` regenerates `legacy.json` from the CSV. The two trailing CSV rows with a single
player are not games and are skipped.

Every number in the app is computed in the browser from that full list on each load
(`src/engine/`). The old app's `stats/aggregate` totals document is neither read nor written by the
new app. If you ever roll back to the old site, `npm run recount` rebuilds it from the games first.

## How saving works

Nothing counts as saved until the server says so. There is no queue of changes waiting on the
phone and nothing is shown early.

- **A new game** is saved when you tap Print: the button reads "Saving…" for a moment, then the
  front page prints. If it cannot be saved (no connection, or the phone is not linked yet) the sheet
  stays open with everything in it and says why; tap again when ready. Tapping again can never make
  a second copy.
- **An edit** writes only the fields that were changed, after reading the stored game. If someone
  else changed the game after the edit was started, nothing is written and the sheet stays open
  with what was typed.
- **Removing a game** hides it (`deletedAt`); nothing is ever destroyed, and it can be put back.
- With no connection the app still opens and shows the copy saved on the phone, labelled "Offline
  copy". Saving needs a connection.

## Data in Firestore

| Path | Contents | Who can write |
|---|---|---|
| `games/{id}` | `date`, `players[]`, `winner`, `secondPlaces[]`, plus optional `secondRecorded`, `note`, `verified`, `updatedAt`, `deletedAt` | Linked devices. Never hard-deleted. |
| `config/roster` | `players.{key}`: `name`, `colour`, `glyph`, `nickname`, `retired` | Linked devices. Entries can be edited, not dropped. |
| `stats/aggregate` | The old app's totals | Nobody. Rebuilt by `npm run recount` before a rollback. |
| `devices/{uid}` | `keyHash`, `linkedAt` | That device only, and only with the right key |
| `private/access` | `tableKeyHash` | Nobody. Set by hand in the console. |

A player's key is the name stored in their games. Renaming changes only `config/roster`, so history
is never rewritten. New fields on games are optional, so games logged by the old app load unchanged.

## Access

Anyone with the link can read. Logging and editing needs a device linked with the **crew key**:

`npm run crew-key` prints a key, its hash, an invite link and these steps:

1. Enable **Anonymous** sign-in (Authentication → Sign-in method).
2. `npm run deploy:rules`.
3. Straight away, create `private/access` in the Firebase console with `tableKeyHash` set to the
   hash. The rules go first so that the hash is never readable by anyone. Between steps 2 and 3
   nobody can save, so do it when nobody is playing.
4. Post the invite link in the group chat. One tap links a phone.

Until step 2 the database keeps whatever rules it has today, and the app works either way. To lock
everyone out and start over, change the hash.

Do this a few days after the new site goes live, not on the same day: once the rules are locked
down, the old version of the site can no longer save anything (see Rolling back). In the meantime
anyone who still has the old site open can keep using it; both read and write the same games.

## Deploy

```bash
npx firebase login          # once
npm test                    # must pass
npm run backup              # dated copy of the live league into backups/
npm run deploy:preview      # a preview URL on the same project, for trying it on phones
npm run deploy              # the real site
```

The preview link opens in sandbox mode. Add `?live` to it to check it against the real league
before the real deploy; anything logged there is real.

`npm run deploy` publishes the site only. The access rules are a separate step (`npm run
deploy:rules`, see Access).

## Rolling back

Do this when nobody is playing.

1. If the access rules have been locked down, `npm run deploy:rollback-rules`. That reopens games
   and totals for the old site, which has no crew key, and keeps the crew-key hash and the list of
   linked devices shut.
2. `npm run recount` shows how far the old site's totals have drifted from the games, and
   `npm run recount -- --write` rebuilds them. Run it once more afterwards; it should say they match.
3. In the Firebase console: Hosting → release history → the previous release → **Rollback**. It
   takes effect at once and needs no rebuild. (There is no CLI command for this.)

What the old site does with data the new one has touched:

- **Totals** are right once step 1 has run.
- **Removed games reappear** in its recent list. The new app hides a removed game instead of
  destroying it, and the old site does not know about that. If you are going back for good, delete
  those games in the Firestore console; they are the ones with a `deletedAt` value.
- **Under the new access rules the old site is read-only.** It has no crew key, so its saves and
  deletes are refused. Step 1 is what lets it write again.

`npm run backup` before every deploy gives you a full copy of every game either way.

## Layout

```
src/engine/     Pure TypeScript: ratings, stats, seasons, belts, trophies, headlines. No React, no Firebase.
src/data/       Stores (live Firestore, sandbox), roster, bundled history.
src/features/   One folder per screen.
src/ui/         Crest, sheet, small shared pieces.
rules/          Security-rules tests.
scripts/        build-legacy, crew-key, backup, recount.
```
