import { useEffect, useRef } from 'react'

export function WinterFilm({ scene }: { scene: 'Lobby' | 'Loading' }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const video = ref.current!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => {
      if (document.hidden || reduced.matches) video.pause()
      else void video.play().catch(() => {})
    }
    sync()
    reduced.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      reduced.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
      video.pause()
    }
  }, [])
  return <video ref={ref} muted loop playsInline preload="auto" aria-hidden="true"
    poster={`/Winter-${scene}.webp`} src={`/Winter-${scene}.mp4`}
    className={scene === 'Lobby' ? 'winter-film' : 'absolute inset-0 size-full object-contain'} />
}
