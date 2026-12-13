import * as THREE from 'three'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'

// Native BC1 with precomputed mips. No transcoder or workers on the client.
export class SurfaceLoader extends THREE.Loader<THREE.Texture> {
  private ktx?: KTX2Loader
  setup(gl: THREE.WebGLRenderer) {
    if (!this.ktx && gl.extensions.has('WEBGL_compressed_texture_s3tc') && gl.extensions.has('WEBGL_compressed_texture_s3tc_srgb')) {
      this.ktx = new KTX2Loader().detectSupport(gl)
    }
  }
  load(url: string, done: (texture: THREE.Texture) => void, progress?: (event: ProgressEvent) => void, fail?: (error: unknown) => void) {
    const fallback = () => new THREE.TextureLoader().load(url.replace(/\.ktx2$/, '.jpg'), done, progress, fail)
    if (this.ktx && url.endsWith('.ktx2')) this.ktx.load(url, done, progress, fallback)
    else fallback()
  }
}
