import { useWorldReady } from '../game/worldReady'
import { useEffect, useRef } from 'react'

export function WinterFilm({ scene, sand = false }: { scene: 'Lobby' | 'Loading'; sand?: boolean }) {
  const ready = useWorldReady()
  const visible = scene === 'Loading' || ready
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const video = ref.current!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => {
      if (!visible || document.hidden || reduced.matches) video.pause()
      else {
        if (video.getAttribute('src') !== video.dataset.film) video.src = video.dataset.film!
        if (visible) void video.play().catch(() => {})
      }
    }
    sync()
    reduced.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      reduced.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
      video.pause()
    }
  }, [visible, sand, scene])
  const film = sand ? '/Dust' : '/Winter-' + scene
  return (
    <video
      ref={ref}
      muted
      loop
      playsInline
      preload="metadata"
      aria-hidden="true"
      poster={`${film}.webp`}
      data-film={`${film}.mp4`}
      className={scene === 'Lobby' ? (sand ? 'dust-film' : 'winter-film') : 'loading-film'}
    />
  )
}
