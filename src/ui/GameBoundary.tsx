import { Component, type ReactNode } from 'react'
import { MAP } from '../map/theme'

function failureMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  if (/creat.*webgl.*context|webgl.*not supported/i.test(message)) {
    return {
      title: 'Graphics unavailable',
      detail: 'Cipher Gulch needs WebGL 2. Enable hardware acceleration and restart your browser, or try another supported browser.',
    }
  }
  if (/dynamic.*import|loading chunk|failed to fetch|could not load|networkerror|loading css/i.test(message)) {
    return {
      title: 'Download interrupted',
      detail: 'Check your connection and reload to get the latest game files.',
    }
  }
  return { title: 'Game interrupted', detail: 'Reload the game to return to the lobby.' }
}

// ContextNotice handles recoverable loss after a canvas exists. Initial
// renderer creation and rejected Suspense loads instead throw through React.
type BoundaryState = { failure: ReturnType<typeof failureMessage> | null }
export class GameBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { failure: null }

  static getDerivedStateFromError(error: unknown) {
    return { failure: failureMessage(error) }
  }

  render() {
    const { failure } = this.state
    if (!failure) return this.props.children
    const poster = MAP === 'sand' ? '/Dust.webp' : '/Winter-Loading.webp'
    return (
      <main className="grid h-full place-items-center overflow-auto bg-cover bg-center p-5 text-center font-ui text-white"
        style={{ backgroundImage: `linear-gradient(#08090ccc,#08090cf5),url(${poster})` }}>
        <section className="max-w-sm">
          <img alt="Cipher Gulch" src="/logo.svg" className="mx-auto mb-6 w-20" />
          <div role="alert">
            <h1 className="text-3xl font-bold uppercase">{failure.title}</h1>
            <p className="my-5 text-lg">{failure.detail}</p>
          </div>
          <button className="btn-primary w-full py-3" onClick={() => location.reload()}>Reload game</button>
        </section>
      </main>
    )
  }
}
