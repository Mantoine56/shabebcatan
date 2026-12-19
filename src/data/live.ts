import type { FirebaseOptions } from 'firebase/app'
import type { Auth } from 'firebase/auth'
import type { Firestore } from 'firebase/firestore'
import type { PlayerKey, StoredGame } from '../engine/types'
import { readGame } from '../engine/unify'
import type { RosterDoc } from './roster'
import { BaseStore, changedFields, gameFields, readSaved, writeSaved, type NewGame, type SaveResult, type Store } from './store'

const CACHE_KEY = 'shabeb.cache.v1'
/** How long to wait for the server before saying this is an offline copy. */
const OFFLINE_AFTER_MS = 4000
/** How long a brand-new device waits for its first download before explaining why nothing shows. */
const FIRST_LOAD_PATIENCE_MS = 10_000
/** How long a save may take before the user is told it did not go through. */
const SAVE_TIMEOUT_MS = 15_000

type Firebase = typeof import('firebase/firestore') & { db: Firestore; auth: Auth; signIn: () => Promise<boolean> }

/** Someone else changed the game between this device reading it and writing to it. */
class Conflict extends Error {}
class TimedOut extends Error {}

const isGame = (g: StoredGame | null): g is StoredGame => g !== null

async function loadConfig(): Promise<FirebaseOptions> {
  // Firebase Hosting serves the project's web config at this reserved URL, so none is kept in the repo.
  const hosted = await fetch('/__/firebase/init.json').catch(() => null)
  if (hosted?.ok && hosted.headers.get('content-type')?.includes('json')) return (await hosted.json()) as FirebaseOptions
  const local = import.meta.env.VITE_FIREBASE_CONFIG as string | undefined
  if (local) return JSON.parse(local) as FirebaseOptions
  throw new Error('No Firebase config: not on Firebase Hosting and VITE_FIREBASE_CONFIG is not set.')
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** A revision stamp that always moves forward, even if this device's clock is behind the last writer's. */
function nextStamp(previous: string | undefined): string {
  const now = new Date().toISOString()
  return previous && previous >= now ? new Date(Date.parse(previous) + 1).toISOString() : now
}

function within<T>(ms: number, work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimedOut()), ms)
    work.then(
      (value) => (clearTimeout(timer), resolve(value)),
      (err) => (clearTimeout(timer), reject(err)),
    )
  })
}

/**
 * The real league, in the same Firestore `games` collection the old app used.
 *
 * One rule keeps this simple: nothing counts as saved until the server says so. There is no queue
 * of changes waiting on the device and no early display of a change that might not land. Every save
 * is a transaction that reads the stored document first and reports back; if it cannot be done now,
 * the caller is told and the user still has what they entered.
 *
 * What is on screen is the game list exactly as the server last sent it, or this device's saved
 * copy of that when the server cannot be reached.
 */
export class LiveStore extends BaseStore implements Store {
  private firebase: Promise<Firebase> | null = null
  private server: StoredGame[]
  private serverRoster: RosterDoc
  private skipped = 0
  /** The game list has been loaded, from this device's saved copy or from the server. */
  private haveGames = false
  private heardFromServer = false
  private offlineTimer: number | undefined
  /** Games and roster entries with a save in progress. A second save for the same one is turned away. */
  private busy = new Set<string>()

  constructor() {
    const saved = readSaved<{ games: unknown[]; roster: RosterDoc }>(CACHE_KEY)
    const games = Array.isArray(saved?.games) && saved.games.length > 0 ? saved.games.map(readGame).filter(isGame) : null
    const roster = saved?.roster && typeof saved.roster === 'object' ? saved.roster : {}
    super({ games: [], roster, ready: false, mode: 'live', synced: true, skipped: 0, needsCrewKey: false, error: null })
    this.server = games ?? []
    this.serverRoster = roster
    if (games !== null) {
      this.haveGames = true
      this.publish()
    }

    void this.connected().catch(() => undefined)
    addEventListener('online', () => void this.connected().catch(() => undefined))
    this.offlineTimer = window.setTimeout(() => !this.heardFromServer && this.set({ synced: false }), OFFLINE_AFTER_MS)
    setTimeout(() => {
      if (!this.data.ready && !this.data.error) this.set({ error: 'This phone has not downloaded the league yet and cannot reach it. It will appear as soon as there is a connection.' })
    }, FIRST_LOAD_PATIENCE_MS)
  }

  /** Firebase, started once. A failed start is forgotten so the next call (or coming back online) tries again. */
  private connected(): Promise<Firebase> {
    this.firebase ??= this.connect().catch((err: unknown) => {
      this.firebase = null
      if (this.data.ready) this.set({ synced: false })
      else this.set({ error: err instanceof Error ? err.message : String(err) })
      throw err
    })
    return this.firebase
  }

  private async connect(): Promise<Firebase> {
    const [{ initializeApp, getApps }, authLib, fs, config] = await Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
      import('firebase/firestore'),
      loadConfig(),
    ])
    const app = getApps()[0] ?? initializeApp(config)
    // Firestore's own offline cache is left off on purpose. This device's saved copy (below) covers
    // reading offline, and with no Firestore cache there is no hidden queue of unsent writes.
    const db = fs.getFirestore(app)
    const auth = authLib.getAuth(app)
    // Development only: `VITE_EMULATORS=1` points the live store at local emulators for end-to-end tests.
    if (import.meta.env.DEV && import.meta.env.VITE_EMULATORS) {
      fs.connectFirestoreEmulator(db, '127.0.0.1', 8789)
      authLib.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    }
    await auth.authStateReady()
    // Viewing needs no sign-in, so none happens on load. A device gets its anonymous identity the
    // first time it is linked with the crew key, and Firebase remembers it from then on.
    const signIn = async () => {
      if (auth.currentUser) return true
      return authLib.signInAnonymously(auth).then(() => true, () => false)
    }

    fs.onSnapshot(
      fs.collection(db, 'games'),
      { includeMetadataChanges: true },
      (snapshot) => {
        // Only a list the server has confirmed is ever shown or saved. Anything else just means "offline".
        const confirmed = !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites
        this.noteSync(confirmed)
        if (!confirmed) return
        const docs = snapshot.docs.map((d) => readGame({ ...d.data(), id: d.id }))
        this.server = docs.filter(isGame)
        this.skipped = docs.length - this.server.length
        this.haveGames = true
        this.publish()
        this.saveCache()
      },
      (err) => {
        if (this.data.ready) this.set({ synced: false })
        else this.set({ error: err.message })
      },
    )
    fs.onSnapshot(
      fs.doc(db, 'config', 'roster'),
      { includeMetadataChanges: true },
      (snapshot) => {
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return
        const players: unknown = snapshot.data()?.players
        this.serverRoster = typeof players === 'object' && players !== null ? (players as RosterDoc) : {}
        this.set({ roster: this.serverRoster })
        this.saveCache()
      },
      () => undefined,
    )

    return { ...fs, db, auth, signIn }
  }

  private noteSync(fromServer: boolean): void {
    clearTimeout(this.offlineTimer)
    if (fromServer) {
      this.heardFromServer = true
      if (!this.data.synced) this.set({ synced: true })
    } else {
      this.offlineTimer = window.setTimeout(() => this.data.synced && this.set({ synced: false }), navigator.onLine ? OFFLINE_AFTER_MS : 0)
    }
  }

  private publish(): void {
    if (!this.haveGames) return
    this.set({ games: this.server, skipped: this.skipped, ready: true, error: null })
  }

  private saveCache(): void {
    // Never save a copy before the game list has actually been loaded: an empty list written early
    // would later be mistaken for the whole league.
    if (!this.haveGames) return
    writeSaved(CACHE_KEY, { games: this.server, roster: this.serverRoster })
  }

  /** Shows a game the server has just confirmed, without waiting for the listener to deliver it. */
  private confirm(game: StoredGame): void {
    const held = this.server.find((g) => g.id === game.id)
    if (held && (held.updatedAt ?? '') > (game.updatedAt ?? '')) return
    this.server = held ? this.server.map((g) => (g.id === game.id ? game : g)) : [...this.server, game]
    this.publish()
    this.saveCache()
  }

  /**
   * Runs one save and turns whatever happens into a plain result. Only one save per game (or roster
   * entry) runs at a time, nothing is attempted without a connection, and a save that takes too long
   * is reported as not done. It may still land later; every save is written so that trying again is safe.
   */
  private async attempt(key: string, work: (fb: Firebase) => Promise<SaveResult>): Promise<SaveResult> {
    if (this.busy.has(key)) return 'busy'
    if (!navigator.onLine) return 'offline'
    this.busy.add(key)
    try {
      return await within(SAVE_TIMEOUT_MS, this.connected().then(work))
    } catch (err) {
      if (err instanceof Conflict) return 'conflict'
      if (err instanceof TimedOut) return 'offline'
      const code = (err as { code?: string }).code
      if (code === 'permission-denied') {
        this.set({ needsCrewKey: true })
        return 'needs-key'
      }
      // No code at all means Firebase itself could not start, which is a connection problem too.
      return code === undefined || code === 'unavailable' || code === 'failed-precondition' || code === 'deadline-exceeded' ? 'offline' : 'failed'
    } finally {
      this.busy.delete(key)
    }
  }

  addGame(id: string, game: NewGame): Promise<SaveResult> {
    return this.attempt(id, async (fb) => {
      const fields = gameFields(game)
      const stored = await fb.runTransaction(fb.db, async (tx) => {
        const ref = fb.doc(fb.db, 'games', id)
        const existing = await tx.get(ref)
        // Already there: an earlier attempt got through. Leave it exactly as the server has it.
        if (existing.exists()) return readGame({ ...existing.data(), id })
        tx.set(ref, fields)
        return { id, ...fields }
      })
      if (stored) this.confirm(stored)
      return 'saved'
    })
  }

  /**
   * Changes one stored game: read it, refuse if it is no longer the version this change was based
   * on, then write only the changed fields with a newer revision stamp.
   */
  private change(id: string, fieldsFor: (base: StoredGame) => Partial<StoredGame>, seen?: StoredGame): Promise<SaveResult> {
    // The version on screen at the moment the user acted is captured here, before anything is awaited.
    const base = seen ?? this.server.find((g) => g.id === id)
    if (!base) return Promise.resolve('failed')
    const fields = fieldsFor(base)
    if (Object.keys(fields).length === 0) return Promise.resolve('unchanged')
    return this.attempt(id, async (fb) => {
      const after = await fb.runTransaction(fb.db, async (tx) => {
        const ref = fb.doc(fb.db, 'games', id)
        const snapshot = await tx.get(ref)
        const before = snapshot.exists() ? readGame({ ...snapshot.data(), id }) : null
        if (!before) throw new Conflict()
        if ((before.updatedAt ?? null) !== (base.updatedAt ?? null) || Boolean(before.deletedAt) !== Boolean(base.deletedAt)) throw new Conflict()
        const write = { ...fields, updatedAt: nextStamp(before.updatedAt) }
        tx.update(ref, write)
        return { ...before, ...write }
      })
      this.confirm(after)
      return 'saved'
    })
  }

  updateGame(id: string, patch: Partial<NewGame>, seen?: StoredGame): Promise<SaveResult> {
    return this.change(id, (base) => changedFields(base, patch), seen)
  }

  removeGame(id: string): Promise<SaveResult> {
    return this.change(id, (base) => (base.deletedAt ? {} : { deletedAt: new Date().toISOString() }))
  }

  restoreGame(id: string): Promise<SaveResult> {
    return this.change(id, (base) => (base.deletedAt ? { deletedAt: null } : {}))
  }

  savePlayer(key: PlayerKey, changed: RosterDoc[PlayerKey]): Promise<SaveResult> {
    const fields = Object.fromEntries(Object.entries(changed).filter(([, value]) => value !== undefined))
    if (Object.keys(fields).length === 0) return Promise.resolve('unchanged')
    return this.attempt(`roster:${key}`, async (fb) => {
      const ref = fb.doc(fb.db, 'config', 'roster')
      await fb.runTransaction(fb.db, async (tx) => {
        // The read makes this a real round trip to the server; the merge writes only these fields of this one player.
        await tx.get(ref)
        tx.set(ref, { players: { [key]: fields } }, { merge: true })
      })
      this.serverRoster = { ...this.serverRoster, [key]: { ...this.serverRoster[key], ...fields } }
      this.set({ roster: this.serverRoster })
      this.saveCache()
      return 'saved'
    })
  }

  async claimCrewKey(key: string): Promise<boolean> {
    let fb: Firebase
    try {
      fb = await this.connected()
    } catch {
      return false
    }
    if (!(await fb.signIn()) || !fb.auth.currentUser) return false
    const keyHash = await sha256(key.trim())
    try {
      await within(SAVE_TIMEOUT_MS, fb.setDoc(fb.doc(fb.db, 'devices', fb.auth.currentUser.uid), { keyHash, linkedAt: new Date().toISOString() }))
    } catch {
      return false
    }
    this.set({ needsCrewKey: false })
    return true
  }
}
