import { useSyncExternalStore } from 'react'

/** Hash routes, so the app works from any static host with no rewrite rules: #/rankings, #/player/Jeff. */
export interface Route {
  page: string
  args: string[]
}

function parse(): Route {
  const [page = '', ...args] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent)
  return { page, args }
}

let current = parse()
const subscribe = (listener: () => void) => {
  const onChange = () => {
    current = parse()
    listener()
  }
  addEventListener('hashchange', onChange)
  return () => removeEventListener('hashchange', onChange)
}

export const useRoute = (): Route => useSyncExternalStore(subscribe, () => current)

export const href = (page: string, ...args: string[]) => `#/${[page, ...args].map(encodeURIComponent).join('/')}`

export function go(page: string, ...args: string[]): void {
  location.hash = href(page, ...args)
  scrollTo({ top: 0 })
}
