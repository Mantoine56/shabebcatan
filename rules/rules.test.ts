import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, increment, setDoc, updateDoc } from 'firebase/firestore'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

const KEY = 'brick-wheat-sheep-1234'
const sha = (text: string) => createHash('sha256').update(text).digest('hex')
const stamp = (n: number) => `2026-12-18T03:00:0${n}.000Z`
const NEW_ID = 'Ab3dEf6hIj9lMn2pQr5t'
const game = { date: '2026-12-18T02:00:00.000Z', players: ['Antoine', 'Jeff', 'Nick'], winner: 'Jeff', secondPlaces: ['Nick'], secondRecorded: true }

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-shabeb', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(() => env.cleanup())

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (admin) => {
    const db = admin.firestore()
    await setDoc(doc(db, 'private/access'), { tableKeyHash: sha(KEY) })
    await setDoc(doc(db, 'games/existing'), game)
    // A copy of the one real game whose stored result lists its winner as second too.
    await setDoc(doc(db, 'games/doubled'), { date: '2024-12-28T04:28:36.830Z', players: ['Antoine', 'Roudy', 'Nick'], winner: 'Roudy', secondPlaces: ['Roudy', 'Nick'] })
    await setDoc(doc(db, 'config/roster'), { players: { Zed: { name: 'Zed' } } })
    await setDoc(doc(db, 'stats/aggregate'), { players: { Jeff: { totalGames: 1, totalWins: 1, totalSecondPlace: 0 } } })
    await setDoc(doc(db, 'devices/linked'), { keyHash: sha(KEY), linkedAt: 'x' })
    await setDoc(doc(db, 'devices/stale'), { keyHash: sha('an old key'), linkedAt: 'x' })
  })
})

const visitor = () => env.unauthenticatedContext().firestore()
const stranger = () => env.authenticatedContext('stranger').firestore()
const crew = () => env.authenticatedContext('linked').firestore()

describe('reading', () => {
  it('lets anyone read games, roster and totals', async () => {
    await assertSucceeds(getDoc(doc(visitor(), 'games/existing')))
    await assertSucceeds(getDoc(doc(visitor(), 'config/roster')))
    await assertSucceeds(getDoc(doc(visitor(), 'stats/aggregate')))
  })

  it('never reveals the crew key hash or other devices', async () => {
    await assertFails(getDoc(doc(visitor(), 'private/access')))
    await assertFails(getDoc(doc(crew(), 'private/access')))
    await assertFails(getDoc(doc(stranger(), 'devices/linked')))
  })
})

describe('linking a device', () => {
  it('accepts the right key and refuses a wrong one', async () => {
    await assertSucceeds(setDoc(doc(stranger(), 'devices/stranger'), { keyHash: sha(KEY), linkedAt: 'now' }))
    await assertFails(setDoc(doc(env.authenticatedContext('guesser').firestore(), 'devices/guesser'), { keyHash: sha('guess'), linkedAt: 'now' }))
  })

  it('refuses linking without sign-in, for someone else, or with extra fields', async () => {
    await assertFails(setDoc(doc(visitor(), 'devices/anyone'), { keyHash: sha(KEY), linkedAt: 'now' }))
    await assertFails(setDoc(doc(stranger(), 'devices/other'), { keyHash: sha(KEY), linkedAt: 'now' }))
    await assertFails(setDoc(doc(stranger(), 'devices/stranger'), { keyHash: sha(KEY), linkedAt: 'now', admin: true }))
  })
})

describe('writing games', () => {
  it('lets a linked device add, edit and soft-delete', async () => {
    await assertSucceeds(setDoc(doc(crew(), `games/${NEW_ID}`), game))
    await assertSucceeds(updateDoc(doc(crew(), 'games/existing'), { winner: 'Antoine', secondPlaces: ['Jeff'], updatedAt: stamp(1) }))
    await assertSucceeds(updateDoc(doc(crew(), 'games/existing'), { deletedAt: stamp(2), updatedAt: stamp(2) }))
    await assertSucceeds(setDoc(doc(crew(), 'config/roster'), { players: { Zed: { nickname: 'Zee' } } }, { merge: true }))
    await assertSucceeds(setDoc(doc(crew(), 'config/roster'), { players: { Amy: { name: 'Amy' } } }, { merge: true }))
  })

  it('refuses everyone else', async () => {
    await assertFails(setDoc(doc(visitor(), `games/${NEW_ID}`), game))
    await assertFails(setDoc(doc(stranger(), `games/${NEW_ID}`), game))
    await assertFails(updateDoc(doc(stranger(), 'games/existing'), { winner: 'Antoine', updatedAt: stamp(1) }))
    await assertFails(setDoc(doc(stranger(), 'config/roster'), { players: { Zed: { name: 'Zed' } } }))
    await assertFails(setDoc(doc(stranger(), 'stats/aggregate'), { players: {} }))
  })

  it('unlinks every device when the key is rotated', async () => {
    await assertFails(setDoc(doc(env.authenticatedContext('stale').firestore(), `games/${NEW_ID}`), game))
  })

  it('never allows a hard delete, even by the crew', async () => {
    await assertFails(deleteDoc(doc(crew(), 'games/existing')))
  })

  it('refuses malformed games', async () => {
    const db = crew()
    const create = (id: string, over: object) => setDoc(doc(db, `games/${id}`), { ...game, ...over })
    await assertFails(create('Aa000000000000000001', { players: ['Antoine', 'Jeff'] }))
    await assertFails(create('Aa000000000000000002', { players: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], winner: 'A', secondPlaces: [] }))
    await assertFails(create('Aa000000000000000003', { winner: 'Mario' }))
    await assertFails(create('Aa000000000000000004', { secondPlaces: ['Jeff'] }))
    await assertFails(create('Aa000000000000000005', { secondPlaces: ['Mario'] }))
    await assertFails(create('Aa000000000000000006', { note: 'x'.repeat(201) }))
    await assertFails(create('Aa000000000000000007', { date: 'last Tuesday' }))
    await assertFails(create('Aa000000000000000008', { date: '2026-99-99T99:99:99Z' }))
    await assertFails(create('Aa000000000000000009', { players: ['Antoine', 'Jeff', 'Jeff'] }))
    await assertFails(create('Aa000000000000000010', { players: ['Antoine', 'Jeff', 7] }))
    await assertFails(create('Aa000000000000000011', { players: ['Antoine', 'Jeff', 'Nick', 'Mario'], secondPlaces: ['Nick', 'Nick'] }))
    await assertFails(create('Aa000000000000000012', { secondRecorded: false }))
    await assertFails(create('Aa000000000000000013', { deletedAt: 'yes' }))
    await assertFails(create('Aa000000000000000014', { bonus: 'field' }))
    await assertFails(updateDoc(doc(db, 'games/existing'), { date: 'whenever', updatedAt: stamp(1) }))
  })

  it('refuses player names the app would not count', async () => {
    const db = crew()
    const seat = (id: string, name: string) => setDoc(doc(db, `games/${id}`), { ...game, players: ['Antoine', 'Jeff', name], secondPlaces: [], secondRecorded: false })
    await assertFails(seat('Bb000000000000000001', 'constructor'))
    await assertFails(seat('Bb000000000000000002', 'toString'))
    await assertFails(seat('Bb000000000000000003', '__proto__'))
    await assertFails(seat('Bb000000000000000004', '__guest__'))
    await assertFails(seat('Bb000000000000000005', '   '))
    await assertFails(seat('Bb000000000000000010', '\u00a0\u00a0'))
    await assertFails(seat('Bb000000000000000006', ''))
    await assertFails(seat('Bb000000000000000007', 'x'.repeat(61)))
    await assertSucceeds(seat('Bb000000000000000008', 'player constructor'))
    await assertSucceeds(seat('Bb000000000000000011', 'player __guest__'))
    await assertSucceeds(seat('Bb000000000000000009', 'Don Jon'))
  })

  it('only lets new games be created under a generated id', async () => {
    const db = crew()
    await assertFails(setDoc(doc(db, 'games/scroll-001'), game))
    await assertFails(setDoc(doc(db, 'games/short'), game))
    await assertFails(setDoc(doc(db, 'games/has-a-dash-in-it-0001'), game))
    await assertSucceeds(setDoc(doc(db, `games/${NEW_ID}`), game))
  })

  it('requires every change to a game to move its revision forward', async () => {
    const db = crew()
    await assertFails(updateDoc(doc(db, 'games/existing'), { winner: 'Antoine', secondPlaces: ['Jeff'] }))
    await assertSucceeds(updateDoc(doc(db, 'games/existing'), { winner: 'Antoine', secondPlaces: ['Jeff'], updatedAt: stamp(5) }))
    await assertFails(updateDoc(doc(db, 'games/existing'), { winner: 'Nick', secondPlaces: ['Jeff'], updatedAt: stamp(5) }))
    await assertFails(updateDoc(doc(db, 'games/existing'), { winner: 'Nick', secondPlaces: ['Jeff'], updatedAt: stamp(4) }))
    await assertFails(updateDoc(doc(db, 'games/existing'), { note: 'hello' }))
    // A stamp without milliseconds would sort after every later stamp, so it is refused.
    await assertFails(updateDoc(doc(db, 'games/existing'), { note: 'hello', updatedAt: '2099-01-01T00:00:00Z' }))
    // Sending the original game again (a replayed first save) cannot wipe the correction.
    await assertFails(setDoc(doc(db, 'games/existing'), game))
    await assertSucceeds(updateDoc(doc(db, 'games/existing'), { winner: 'Nick', secondPlaces: ['Jeff'], updatedAt: stamp(6) }))
  })

  it('lets the oddly-stored old game be removed, restored and confirmed without rewriting its result', async () => {
    const db = crew()
    await assertSucceeds(updateDoc(doc(db, 'games/doubled'), { deletedAt: stamp(1), updatedAt: stamp(1) }))
    await assertSucceeds(updateDoc(doc(db, 'games/doubled'), { deletedAt: null, updatedAt: stamp(2) }))
    await assertSucceeds(updateDoc(doc(db, 'games/doubled'), { verified: true, updatedAt: stamp(3) }))
    await assertSucceeds(updateDoc(doc(db, 'games/doubled'), { note: 'what a night', updatedAt: stamp(4) }))
    // Changing its result has to leave it valid: this one still lists the winner as second.
    await assertFails(updateDoc(doc(db, 'games/doubled'), { players: ['Antoine', 'Roudy', 'Nick', 'Jeff'], updatedAt: stamp(5) }))
    await assertSucceeds(updateDoc(doc(db, 'games/doubled'), { secondPlaces: ['Nick'], updatedAt: stamp(5) }))
  })

  it('protects the roster from being removed, emptied or reshaped', async () => {
    const db = crew()
    await assertFails(deleteDoc(doc(db, 'config/roster')))
    await assertFails(setDoc(doc(db, 'config/roster'), { players: {} }))
    await assertFails(setDoc(doc(db, 'config/roster'), { players: { Amy: { name: 'Amy' } } }))
    await assertFails(setDoc(doc(db, 'config/roster'), { players: 'nobody' }))
    await assertFails(setDoc(doc(db, 'config/roster'), { players: { Zed: { name: 'Zed' } }, extra: true }))
    await assertFails(setDoc(doc(db, 'config/anything-else'), { x: 1 }))
  })

  it('never lets the app write the old totals', async () => {
    const db = crew()
    await assertFails(setDoc(doc(db, 'stats/aggregate'), { players: {} }))
    await assertFails(setDoc(doc(db, 'stats/aggregate'), { players: { Jeff: { totalGames: increment(1) } } }, { merge: true }))
    await assertFails(deleteDoc(doc(db, 'stats/aggregate')))
  })
})
