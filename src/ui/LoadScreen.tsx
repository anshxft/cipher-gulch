import { WinterFilm } from './WinterFilm'
import { MAP } from '../map/theme'

/**
 * The one full-screen wait, used by the first load and by deploying into a match: the town, the map name,
 * and one bar.
 * No transition on the bar: with the main thread busy it starts late and the bar lags far behind the number.
 */
export function LoadScreen({ mode, stage, pct, tip, still }: { still?: boolean; mode?: string; stage: string; pct: number; tip?: string }) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-black">
      <div className="film-bleed" style={{ backgroundImage: MAP === 'sand' ? 'url(/Dust.webp)' : 'url(/Winter-Loading.webp)' }} />
      {!still && <WinterFilm scene="Loading" sand={MAP === 'sand'} />}
      {MAP === 'sand' && (
        <div className="dust-title">
          Cipher Gulch<small>Dust Gulch</small>
        </div>
      )}
      <div className="film-progress">
        <div className="flex items-end justify-between">
          <span>
            {mode && mode + ' · '}{stage}
          </span>
          <strong>{pct}%</strong>
        </div>
        <div className="track">
          <i style={{ width: pct + '%' }} />
        </div>
        {tip && <p>{tip}</p>}
      </div>
    </div>
  )
}
