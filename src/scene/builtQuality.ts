import { getSettings, type QualitySetting } from '../ui/settings'
import { detectQuality, needsReload } from './atmosphereConfig'

const resolve = (choice: QualitySetting) => (choice === 'auto' ? detectQuality() : choice)

/** The quality the town's textures and shadows were built with (read once, at start-up). */
export const builtQuality = resolve(getSettings().quality)

export const qualityNeedsReload = (choice: QualitySetting): boolean => needsReload(builtQuality, resolve(choice))
