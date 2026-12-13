import { useEffect, useState, type RefObject } from 'react'

/** Context events do not bubble. Capture on the canvas host, including during startup. */
export function ContextNotice({ host }: { host: RefObject<HTMLDivElement | null> }) {
  const [lost, setLost] = useState(false)
  useEffect(() => {
    const root = host.current!
    const onLost = (event: Event) => {
      event.preventDefault()
      setLost(true)
    }
    const onRestore = () => setLost(false)
    root.addEventListener('webglcontextlost', onLost, true)
    root.addEventListener('webglcontextrestored', onRestore, true)
    return () => {
      root.removeEventListener('webglcontextlost', onLost, true)
      root.removeEventListener('webglcontextrestored', onRestore, true)
    }
  }, [host])
  if (!lost) return null
  return (
    <div className="absolute inset-0 z-[200] grid place-items-center bg-black/85 p-5 text-center font-ui text-ink">
      <section className="glass max-w-sm p-6">
        <h2 role="alert" className="text-2xl font-bold uppercase">Graphics interrupted</h2>
        <p className="my-4">Waiting for the display to recover. Reloading will leave the current match.</p>
        <button className="btn-primary w-full py-3" onClick={() => location.reload()}>Reload game</button>
      </section>
    </div>
  )
}
