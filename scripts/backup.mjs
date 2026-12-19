// Saves a dated copy of the live league (every game, the roster and the old totals) to backups/.
// Reads the public REST API, so it needs no login. Run it before any deploy:  npm run backup
import { mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const BASE = process.env.FIRESTORE_BASE ?? 'https://firestore.googleapis.com/v1/projects/shabebcatan/databases/(default)/documents'

async function allGames() {
  const docs = []
  let pageToken = ''
  do {
    const res = await fetch(`${BASE}/games?pageSize=300${pageToken ? `&pageToken=${pageToken}` : ''}`)
    if (!res.ok) throw new Error(`games: HTTP ${res.status} ${await res.text()}`)
    const page = await res.json()
    docs.push(...(page.documents ?? []))
    pageToken = page.nextPageToken ?? ''
  } while (pageToken)
  return docs
}

// The two single documents are read by name: the access rules allow that, but not listing their collections.
async function one(path) {
  const res = await fetch(`${BASE}/${path}`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${await res.text()}`)
  return res.json()
}

const backup = { takenAt: new Date().toISOString(), games: await allGames(), aggregate: await one('stats/aggregate'), roster: await one('config/roster') }
if (backup.games.length === 0) throw new Error('The league came back empty. Not saving an empty backup.')
const body = JSON.stringify(backup, null, 1)
const stamp = backup.takenAt.replace(/[:.]/g, '-')
mkdirSync(new URL('../backups/', import.meta.url), { recursive: true })
const file = new URL(`../backups/shabebcatan-${stamp}.json`, import.meta.url)
writeFileSync(file, body)
console.log(`${backup.games.length} games, old totals ${backup.aggregate ? 'saved' : 'absent'}, roster ${backup.roster ? 'saved' : 'not created yet'}`)
console.log(`sha256 ${createHash('sha256').update(body).digest('hex')}`)
console.log(`saved ${file.pathname}`)
