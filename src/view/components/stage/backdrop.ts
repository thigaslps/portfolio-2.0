import * as THREE from "three";

/** Camada das peças do fundo (o céu): a câmera vê só ela ao desenhar o que fica atrás do vidro. */
export const BACKDROP_LAYER = 1;

export type Backdrop = {
  texture: THREE.Texture;
  setSize(width: number, height: number): void;
  render(scene: THREE.Scene, camera: THREE.Camera, objects: THREE.Object3D[]): void;
  dispose(): void;
};

/**
 * O céu sozinho, em meia resolução, para o vidro refratar (só na qualidade alta): as peças do
 * fundo desenhadas de novo, antes da cena, com a câmera vendo só a camada delas. Meia
 * resolução basta: atrás do vidro as estrelas ficam um pouco macias, como no vidro de verdade.
 */
export function createBackdrop(renderer: THREE.WebGLRenderer): Backdrop {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });

  return {
    texture: target.texture,
    setSize(width, height) {
      target.setSize(Math.max(1, Math.round(width / 2)), Math.max(1, Math.round(height / 2)));
    },
    render(scene, camera, objects) {
      // Peças que nascem depois (a Lua, os rastros) entram sozinhas: a camada é posta a cada vez.
      for (const object of objects) object.traverse((child) => child.layers.enable(BACKDROP_LAYER));
      const mask = camera.layers.mask;
      const previous = renderer.getRenderTarget();
      camera.layers.set(BACKDROP_LAYER);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(previous);
      camera.layers.mask = mask;
    },
    dispose() {
      target.dispose();
    },
  };
}
