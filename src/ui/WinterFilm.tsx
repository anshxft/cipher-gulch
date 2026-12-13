import { useEffect, useRef } from 'react'

export function WinterFilm({ scene, sand = false }: { scene: 'Lobby' | 'Loading'; sand?: boolean }) {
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
  const film = sand ? '/Dust' : '/Winter-' + scene
  return (
    <video
      ref={ref}
      muted
      loop
      playsInline
      preload="auto"
      aria-hidden="true"
      poster={`${film}.webp`}
      src={`${film}.mp4`}
      className={scene === 'Lobby' ? (sand ? 'dust-film' : 'winter-film') : 'loading-film'}
    />
  )
}
