import { useEffect, useRef } from 'react'
import { uiSound } from './uiSound'
import { builtQuality, qualityNeedsReload } from '../scene/builtQuality'
import { updateSettings, useSettings, type QualitySetting } from './settings'

const row = 'flex min-h-11 items-center justify-between gap-4 border-b border-white/10 py-1.5 short:min-h-9 short:py-0'

function Slider({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <label className={row}>
      <span>{label}</span>
      <span className="flex items-center gap-2">
        <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-36 max-[380px]:w-28" />
        <span className="w-10 text-right text-lg font-bold tabular-nums text-white">{value.toFixed(step < 1 ? 2 : 0)}</span>
      </span>
    </label>
  )
}

/** Pause-screen settings (Esc releases the mouse, which shows the menu). */
export function SettingsMenu({ onClose }: { onClose: () => void }) {
  const s = useSettings((x) => x)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog ref={dialog} {...uiSound} aria-label="Settings" onCancel={e => { e.preventDefault(); onClose() }}
      className="settings-dialog glass m-auto h-fit animate-[rise_0.35s_var(--ease-out)_backwards] w-[26rem] max-w-[92vw] shrink-0 p-5 text-left font-ui text-lg font-semibold text-ink short:w-[32rem] short:p-3 short:text-base">
      <h2 className="mb-2 text-3xl font-extrabold uppercase tracking-wide text-white short:mb-0 short:text-xl">Settings</h2>
      <Slider label="Mouse sensitivity" value={s.sensitivity} min={0.2} max={3} step={0.05} onChange={(v) => updateSettings({ sensitivity: v })} />
      <Slider label="Master volume" value={s.master} min={0} max={1} step={0.05} onChange={(v) => updateSettings({ master: v })} />
      <Slider label="SFX volume" value={s.sfx} min={0} max={1} step={0.05} onChange={(v) => updateSettings({ sfx: v })} />
      <label className={row}>
        <span>Quality</span>
        <select value={s.quality} onChange={(e) => updateSettings({ quality: e.target.value as QualitySetting })} className="rounded-[3px] border border-white/15 bg-[#171a20] px-3 py-1 uppercase text-white">
          <option value="auto">Auto</option>
          <option value="ultra">ultra</option>
          <option value="high">high</option>
          <option value="medium">medium</option>
          <option value="low">low</option>
        </select>
      </label>
      <p className="mt-2 text-sm leading-snug text-ink/80" role="status">
        {s.quality === 'auto' ? 'Auto can lower quality if frame times rise.' : 'Manual quality stays fixed during play.'}
      </p>
      {qualityNeedsReload(s.quality) && (
        <div className={`${row} text-sm font-medium text-white/70`}>
          <span>Resolution and effects changed. Textures and shadows change after a reload (this match restarts).</span>
          <button type="button" onClick={() => window.location.reload()} className="shrink-0 rounded-[3px] border border-accent px-3 py-1 font-bold uppercase text-accent" title={`Loaded now: ${builtQuality}`}>
            Reload
          </button>
        </div>
      )}
      <label className={row}>
        <span>Crosshair colour</span>
        <input type="color" value={s.crosshairColor} onChange={(e) => updateSettings({ crosshairColor: e.target.value })} className="h-8 w-14 rounded-[3px] border border-white/15 bg-transparent p-0.5" />
      </label>
      <Slider label="Crosshair size" value={s.crosshairSize} min={4} max={20} step={1} onChange={(v) => updateSettings({ crosshairSize: v })} />
      <button type="button" onClick={onClose} className="btn-primary mt-4 w-full py-2.5 text-xl tracking-[0.25em] short:mt-2 short:py-1.5">
        Done
      </button>
    </dialog>
  )
}
