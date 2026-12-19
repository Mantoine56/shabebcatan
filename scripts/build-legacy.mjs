// Turns stats.csv (the pre-app history) into src/data/legacy.json.
// One row per game, one column per player, cell = finishing rank, blank = did not play.
// Rows with fewer than three players are not games and are skipped (two trailing rows today).
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const csv = readFileSync(new URL('../stats.csv', import.meta.url), 'utf8').replace(/^﻿/, '')
const [header, ...lines] = csv.split(/\r?\n/).filter((l) => l.trim() !== '')
const names = header.split(',').map((n) => n.trim())

const games = []
const skipped = []
lines.forEach((line, i) => {
  const cells = line.split(',')
  const ranks = {}
  names.forEach((name, col) => {
    const v = (cells[col] ?? '').trim()
    if (v !== '') ranks[name] = Number(v)
  })
  const csvLine = i + 2
  if (Object.keys(ranks).length < 3) return skipped.push(csvLine)
  games.push({ id: `scroll-${String(games.length + 1).padStart(3, '0')}`, line: csvLine, ranks })
})

const checksum = createHash('sha256').update(JSON.stringify(games)).digest('hex')
const out = { source: 'stats.csv', players: names, skippedLines: skipped, checksum, games }
writeFileSync(new URL('../src/data/legacy.json', import.meta.url), JSON.stringify(out) + '\n')
console.log(`legacy.json: ${games.length} games, skipped CSV lines ${skipped.join(', ') || 'none'}, sha256 ${checksum.slice(0, 12)}…`)
