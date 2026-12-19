import { LiveStore } from './live'
import { SandboxStore } from './sandbox'
import type { Store } from './store'

/** The only addresses that open the real league by default. */
const LIVE_HOSTS = ['shabebcatan.web.app', 'shabebcatan.firebaseapp.com']

/**
 * The real league opens only on the live site, or anywhere with ?live in the URL. Everything else
 * (local development, Firebase preview links) starts in the sandbox, so trying a build out never
 * writes a test result into the real record. ?sandbox forces the sandbox on the live site too.
 */
function createStore(): Store {
  const params = new URLSearchParams(location.search)
  // ?sandbox always wins, so adding it to any link is a safe way to try things out.
  const live = !params.has('sandbox') && (params.has('live') || LIVE_HOSTS.includes(location.hostname))
  return live ? new LiveStore() : new SandboxStore()
}

let store: Store | undefined

/** The one store for this page load. Firebase may only be initialised once, so this is never rebuilt. */
export const getStore = (): Store => (store ??= createStore())
