/** Memeriksa apakah browser bisa membuat konteks WebGL 2 yang dibutuhkan Three.js. */
export function isWebglAvailable(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
