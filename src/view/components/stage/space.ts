import * as THREE from "three";
import { createRng } from "./random";

/** Profundidade do campo de estrelas (z do mundo; a câmera fica em z positivo). */
export const STAR_Z_FAR = -3200;
export const STAR_Z_NEAR = 700;

/**
 * Ruído fractal que se repete nas bordas (dá para rolar a nebulosa sem fim).
 * Gerado uma vez, em CPU: a nebulosa só lê a textura.
 */
export function createNoiseTexture(size = 256, seed = 11): THREE.DataTexture {
  const rng = createRng(seed);
  const octaves = [4, 8, 16, 32, 64].map((cells, index) => ({
    cells,
    amplitude: 0.5 ** (index + 1),
    lattice: Float32Array.from({ length: cells * cells }, () => rng()),
  }));
  const totalAmplitude = octaves.reduce((sum, octave) => sum + octave.amplitude, 0);
  const smooth = (t: number) => t * t * (3 - 2 * t);

  const values = new Float32Array(size * size);
  let min = Infinity;
  let max = -Infinity;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let value = 0;
      for (const { cells, amplitude, lattice } of octaves) {
        const gx = (x / size) * cells;
        const gy = (y / size) * cells;
        const x0 = Math.floor(gx);
        const y0 = Math.floor(gy);
        const x1 = (x0 + 1) % cells;
        const y1 = (y0 + 1) % cells;
        const tx = smooth(gx - x0);
        const ty = smooth(gy - y0);
        const top = lattice[y0 * cells + x0] * (1 - tx) + lattice[y0 * cells + x1] * tx;
        const bottom = lattice[y1 * cells + x0] * (1 - tx) + lattice[y1 * cells + x1] * tx;
        value += (top * (1 - ty) + bottom * ty) * amplitude;
      }
      value /= totalAmplitude;
      values[y * size + x] = value;
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }

  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < values.length; i++) {
    const normalized = Math.round(((values[i] - min) / (max - min)) * 255);
    data.set([normalized, normalized, normalized, 255], i * 4);
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export type StarField = { positions: Float32Array; rand: Float32Array; halfHeight: number };

/**
 * Estrelas espalhadas por igual num volume do tamanho do que a câmera vê lá no
 * fundo. Como elas viajam em z, as de perto são poucas e as de longe, muitas.
 */
export function buildStarField(count: number, aspect: number, camDist: number, fov: number): StarField {
  const rng = createRng(1234);
  const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const halfHeight = (camDist - STAR_Z_FAR) * tan * 1.08;
  const halfWidth = halfHeight * Math.max(aspect, 0.5);
  const positions = new Float32Array(count * 3);
  const rand = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    positions.set(
      [
        (rng() * 2 - 1) * halfWidth,
        (rng() * 2 - 1) * halfHeight,
        STAR_Z_FAR + rng() * (STAR_Z_NEAR - STAR_Z_FAR),
      ],
      i * 3,
    );
    rand.set([rng(), rng(), rng() ** 1.6, rng()], i * 4);
  }
  return { positions, rand, halfHeight };
}
