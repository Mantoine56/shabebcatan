import '@fontsource-variable/fraunces/opsz.css'
import '@fontsource-variable/fraunces/opsz-italic.css'
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/jetbrains-mono'
import './index.css'
import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { LeagueProvider } from './app/league'

/** Last line of defence: if the app cannot start at all, say so and offer a clean restart. */
class RootBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    const restart = () => {
      // The saved copy of the league is only a cache; the server still has everything.
      try {
        localStorage.removeItem('shabeb.cache.v1')
      } catch {
        // Nothing to clear.
      }
      location.reload()
    }
    return (
      <div className="card mx-auto mt-24 max-w-sm p-8 text-center">
        <div className="display text-xl font-semibold">Shabeb Catan could not start</div>
        <p className="mt-2 text-sm text-mute">Something in the saved copy on this phone tripped it up. Reloading fetches a fresh one; no games are lost.</p>
        <button className="btn btn-gold mt-5" onClick={restart}>
          Reload
        </button>
      </div>
    )
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootBoundary>
      <LeagueProvider>
        <App />
      </LeagueProvider>
    </RootBoundary>
  </StrictMode>,
)
