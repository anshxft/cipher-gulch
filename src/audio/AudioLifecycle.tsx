import { useEffect } from 'react'
import { useSettings } from '../ui/settings'
import { sfx } from './sfx'

export function AudioLifecycle({ lobby }: { lobby: boolean }) {
  const volume = useSettings(s => s.master * s.sfx)
  useEffect(() => {
    const sync = () => sfx.setOutput(document.hidden ? 0 : volume)
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [volume])
  useEffect(() => {
    if (lobby) sfx.stopWind()
    return () => sfx.stopWind()
  }, [lobby])
  return null
}
