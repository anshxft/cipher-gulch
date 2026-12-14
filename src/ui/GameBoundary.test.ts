import { expect, it } from 'vitest'
import { GameBoundary } from './GameBoundary'

it.each([
  ['THREE.WebGLRenderer: Error creating WebGL context.', 'Graphics unavailable'],
  ['Failed to fetch dynamically imported module: /assets/App.js', 'Download interrupted'],
  ['Could not load /models/heritage.glb', 'Download interrupted'],
  ['unexpected exception', 'Game interrupted'],
])('presents a recovery action for %s', (message, title) => {
  const { failure } = GameBoundary.getDerivedStateFromError(new Error(message))
  expect(failure.title).toBe(title)
  expect(failure.detail).not.toContain(message)
})
