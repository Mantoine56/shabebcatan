// Rebuilds the old app's totals document (stats/aggregate) from the games, by the old app's rules.
// The new app never touches that document, so run this before rolling back to the old site.
//
//   npm run recount              shows what would change, writes nothing
//   npm run recount -- --write   writes the rebuilt totals
//
// Writing goes through the public REST API with no login, so it only works while the database has
// the old open rules. After the access rules are locked down, restore the old rules first.
import { readFileSync } from 'node:fs'
import { readGame } from '../src/engine/unify.ts'

const BASE = process.env.FIRESTORE_BASE ?? 'https://firestore.googleapis.com/v1/projects/shabebcatan/databases/(default)/documents'
const HEADERS = process.env.FIRESTORE_BEARER ? { Authorization: `Bearer ${process.env.FIRESTORE_BEARER}` } : {}

const plain = (v) =>
  v.stringValue ?? (v.integerValue !== undefined ? Number(v.integerValue) : v.doubleValue ?? v.booleanValue ?? (v.arrayValue ? (v.arrayValue.values ?? []).map(plain) : v.mapValue ? Object.fromEntries(Object.entries(v.mapValue.fields ?? {}).map(([k, x]) => [k, plain(x)])) : null))

const games = []
let pageToken = ''
do {
  const res = await fetch(`${BASE}/games?pageSize=300${pageToken ? `&pageToken=${pageToken}` : ''}`, { headers: HEADERS })
  if (!res.ok) throw new Error(`games: HTTP ${res.status} ${await res.text()}`)
  const page = await res.json()
  for (const doc of page.documents ?? []) games.push({ id: doc.name.split('/').pop(), ...Object.fromEntries(Object.entries(doc.fields ?? {}).map(([k, v]) => [k, plain(v)])) })
  pageToken = page.nextPageToken ?? ''
} while (pageToken)

// Counted exactly the way the old app counted: every stored game that is not removed, whatever its
// shape, one appearance per listed player, a win for the winner, a second for anyone listed second.
const legacy = JSON.parse(readFileSync(new URL('../src/data/legacy.json', import.meta.url), 'utf8')).games
const rebuilt = {}
const row = (p) => (rebuilt[p] ??= { totalGames: 0, totalWins: 0, totalSecondPlace: 0 })
for (const g of legacy) {
  for (const [p, rank] of Object.entries(g.ranks)) {
    row(p).totalGames++
    if (rank === 1) row(p).totalWins++
    if (rank === 2) row(p).totalSecondPlace++
  }
}
const kept = games.filter((g) => !g.deletedAt)
for (const g of kept) {
  for (const p of Array.isArray(g.players) ? g.players : []) {
    row(p).totalGames++
    if (p === g.winner) row(p).totalWins++
    if (Array.isArray(g.secondPlaces) && g.secondPlaces.includes(p)) row(p).totalSecondPlace++
  }
}
const unreadable = kept.filter((g) => readGame(g) === null)

const storedRes = await fetch(`${BASE}/stats/aggregate`, { headers: HEADERS })
const stored = storedRes.ok ? plain((await storedRes.json()).fields?.players ?? { mapValue: {} }) : {}

const FIELDS = ['totalGames', 'totalWins', 'totalSecondPlace']
const differences = []
for (const player of [...new Set([...Object.keys(rebuilt), ...Object.keys(stored)])].sort()) {
  const was = FIELDS.map((f) => stored[player]?.[f] ?? '-')
  const now = FIELDS.map((f) => rebuilt[player]?.[f] ?? '-')
  if (was.join() !== now.join()) differences.push(`  ${player.padEnd(14)} games/wins/seconds  ${was.join('/')}  ->  ${now.join('/')}`)
}

console.log(`${games.length} stored games: ${kept.length} counted, ${games.length - kept.length} removed in the new app.`)
if (unreadable.length > 0) {
  console.log(`\n${unreadable.length} of the counted games cannot be read by the new app (it leaves them out; the old app counts them):`)
  for (const g of unreadable) console.log(`  ${g.id}  ${g.date ?? 'no date'}  winner ${g.winner ?? '?'}  players ${JSON.stringify(g.players ?? null)}`)
  console.log('Fix or delete these in the Firestore console so both apps agree.')
}
if (differences.length === 0) {
  console.log('The old totals already match the games. Nothing to do.')
  process.exit(0)
}
console.log(`The old totals differ for ${differences.length} player(s):\n${differences.join('\n')}`)
if (!process.argv.includes('--write')) {
  console.log('\nNothing written. Run again with  -- --write  to save the rebuilt totals.')
  process.exit(0)
}

const toValue = (n) => ({ integerValue: String(n) })
const body = { fields: { players: { mapValue: { fields: Object.fromEntries(Object.entries(rebuilt).map(([p, t]) => [p, { mapValue: { fields: Object.fromEntries(FIELDS.map((f) => [f, toValue(t[f])])) } }])) } } } }
const res = await fetch(`${BASE}/stats/aggregate`, { method: 'PATCH', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
if (res.status === 403) {
  console.error('\nRefused: the access rules are locked down. Restore the old rules (Firestore console, Rules, history), then run this again.')
  process.exit(1)
}
if (!res.ok) throw new Error(`write failed: HTTP ${res.status} ${await res.text()}`)
console.log('\nOld totals rebuilt and saved.')
