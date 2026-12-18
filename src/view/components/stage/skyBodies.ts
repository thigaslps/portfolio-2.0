import * as THREE from "three";
import { LABEL_GAP, LABEL_HEIGHT, labelFragment, labelVertex, place } from "./celestialGlsl";
import { discFrame, toView, type Basis, type Vec3 } from "./celestialMath";
import { moonDirection, planetDirection, sunDirection, type PlanetId } from "./ephemeris";
import { palette, pointLens } from "./glsl";
import { additive, over } from "./sky";
import { glyphTexture } from "./stations/common";

const DEGREE = Math.PI / 180;
/**
 * Diâmetro da Lua desenhada. A de verdade tem 0,52°: um ponto de 7 px nesta vista, sem as
 * manchas nem a borda da sombra. Maior, ela continua no lugar certo e com a fase certa.
 */
const MOON_SIZE = 2.6 * DEGREE;
/** Brilho (canal vermelho) e relevo (verde) da Lua, NASA/SVS CGI Moon Kit (LRO). */
const MOON_TEXTURE = "/sky/moon.webp";
const OBLIQUITY = 23.43928 * DEGREE;
/** Polo norte da eclíptica em J2000: o eixo da Lua fica a 1,5° dele. */
const ECLIPTIC_NORTH: Vec3 = [0, -Math.sin(OBLIQUITY), Math.cos(OBLIQUITY)];

/** Os planetas que se veem a olho nu (Mercúrio fica fora: quase sempre no clarão do Sol). */
const PLANETS: { id: PlanetId; name: string; size: number; color: [number, number, number] }[] = [
  { id: "venus", name: "Vênus", size: 8, color: [1.0, 0.97, 0.9] },
  { id: "jupiter", name: "Júpiter", size: 7, color: [1.0, 0.92, 0.8] },
  { id: "mars", name: "Marte", size: 5.5, color: [1.0, 0.6, 0.4] },
  { id: "saturn", name: "Saturno", size: 5.5, color: [1.0, 0.87, 0.64] },
];

const planetVertex = /* glsl */ `
  ${palette}
  ${pointLens}
  uniform vec2 uViewport;
  ${place}
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uPixelRatio;
  uniform float uShow;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float seen;
    float gain;
    vec2 p = skyPoint(position, seen, gain);
    gl_Position = vec4(p / uViewport * 2.0 - 1.0, 0.0, 1.0);
    gl_PointSize = aSize * uPixelRatio * sqrt(gain);
    vAlpha = seen * uShow * gain;
    vColor = aColor;
  }
`;

/** Planeta: disco firme (não cintila, como as estrelas) com um halo curto. */
const planetFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float core = 1.0 - smoothstep(0.22, 0.5, d);
    float halo = exp(-d * d * 7.0) * 0.4;
    float a = (core * 1.6 + halo) * vAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vColor * a, a);
  }
`;

const moonVertex = /* glsl */ `
  ${pointLens}
  uniform vec2 uViewport;
  ${place}
  uniform vec3 uMoon;
  uniform float uRadius;
  uniform float uShow;
  varying vec2 vDisc;
  varying float vAlpha;

  void main() {
    float seen;
    float gain;
    vec2 center = skyPoint(uMoon, seen, gain);
    // O quad vai além do disco: o halo da parte acesa.
    vDisc = position.xy * 2.0 * 1.6;
    gl_Position = vec4((center + vDisc * uRadius) / uViewport * 2.0 - 1.0, 0.0, 1.0);
    vAlpha = seen * uShow;
  }
`;

/**
 * A Lua como uma esfera vista de frente: cada pixel do disco é um ponto da superfície,
 * levado para as coordenadas da Lua (longitude e latitude) para ler a textura e iluminado
 * pelo Sol de verdade (a fase sai disso). O relevo inclina a normal perto da sombra; o lado
 * escuro tem a luz cinzenta da Terra. Cobre as estrelas de trás.
 */
const moonFragment = /* glsl */ `
  ${palette}
  uniform sampler2D uMap;
  uniform mat3 uBody;
  uniform vec3 uLight;
  varying vec2 vDisc;
  varying float vAlpha;

  void main() {
    float r = length(vDisc);
    float aa = fwidth(r) * 1.2;
    float inside = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
    vec3 n = vec3(vDisc, sqrt(max(1.0 - r * r, 0.0)));
    vec3 body = uBody * n;
    // O halo só do lado aceso: a borda virada para o Sol.
    vec3 edge = uBody * vec3(vDisc / max(r, 0.001), 0.0);
    float litEdge = smoothstep(-0.1, 0.5, dot(edge, uLight));
    float glow = exp(-max(r - 1.0, 0.0) * 7.0) * (1.0 - inside) * 0.16 * litEdge;
    if (inside + glow < 0.002) discard;
    float lon = atan(body.y, body.x);
    float lat = asin(clamp(body.z, -1.0, 1.0));
    vec2 uv = vec2(0.5 + lon / 6.28318, 0.5 + lat / 3.14159);
    vec3 map = texture2D(uMap, uv).rgb;

    // Relevo: a altura vizinha inclina a normal (no sentido leste e norte do ponto).
    vec2 texel = vec2(1.0 / 256.0, 1.0 / 128.0);
    float east = texture2D(uMap, uv + vec2(texel.x, 0.0)).g - texture2D(uMap, uv - vec2(texel.x, 0.0)).g;
    float north = texture2D(uMap, uv + vec2(0.0, texel.y)).g - texture2D(uMap, uv - vec2(0.0, texel.y)).g;
    vec3 eastDir = vec3(-sin(lon), cos(lon), 0.0);
    vec3 northDir = vec3(-sin(lat) * cos(lon), -sin(lat) * sin(lon), cos(lat));
    vec3 bumped = normalize(body - (eastDir * east + northDir * north) * 3.0);

    float sun = max(dot(bumped, uLight), 0.0);
    float day = smoothstep(-0.04, 0.06, dot(body, uLight));
    // Cheia, ela passa do limiar do bloom só um pouco: os mares continuam à vista.
    float light = sun * day * 1.05 + 0.03;
    vec3 color = mix(PAPER, AMBER, 0.12) * (0.12 + map.r) * light;
    float alpha = inside * vAlpha;
    gl_FragColor = vec4((color * inside + mix(PAPER, AMBER, 0.2) * glow) * vAlpha, alpha);
  }
`;

export type SkyBodiesFrame = {
  /** Agora (ms), já com o deslocamento de `?sky-time`. */
  now: number;
  basis: Basis;
  /** px por unidade da projeção (a mesma do céu). */
  scale: number;
  viewport: THREE.Vector2;
  parallax: THREE.Vector2;
};

export type SkyBodies = {
  object: THREE.Group;
  update(frame: SkyBodiesFrame): void;
  dispose(): void;
};

/**
 * A Lua e os planetas no céu real, nas posições de agora (`ephemeris.ts`). Os nomes aparecem
 * com os das constelações.
 */
export function createSkyBodies({
  shared,
  pixelRatio,
  show,
  figures,
  font,
  onLoad,
}: {
  shared: Record<string, THREE.IUniform>;
  pixelRatio: { value: number };
  /** As estrelas chegando (0 a 1). */
  show: { value: number };
  /** As constelações (os nomes vêm junto). */
  figures: { value: number };
  font: string;
  /** A Lua chegou (o palco parado redesenha). */
  onLoad: () => void;
}): SkyBodies {
  const group = new THREE.Group();
  const disposables: { dispose(): void }[] = [];

  const directions = new Float32Array(PLANETS.length * 3);
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(directions, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", positions);
  geometry.setAttribute("aSize", new THREE.BufferAttribute(Float32Array.from(PLANETS, (planet) => planet.size), 1));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(Float32Array.from(PLANETS.flatMap((planet) => planet.color)), 3));
  const planetMaterial = additive(
    new THREE.ShaderMaterial({
      uniforms: { ...shared, uPixelRatio: pixelRatio, uShow: show },
      vertexShader: planetVertex,
      fragmentShader: planetFragment,
    }),
  );
  const planets = new THREE.Points(geometry, planetMaterial);
  planets.frustumCulled = false;
  planets.renderOrder = 1;
  group.add(planets);
  disposables.push(geometry, planetMaterial);

  const moonUniforms = {
    uMoon: { value: new THREE.Vector3() },
    uRadius: { value: 1 },
    uMap: { value: null as THREE.Texture | null },
    uBody: { value: new THREE.Matrix3() },
    uLight: { value: new THREE.Vector3() },
    // O mesmo objeto das estrelas: muda junto, mesmo sem um novo update (palco parado).
    uShow: show,
  };
  const moonMaterial = over(
    new THREE.ShaderMaterial({ uniforms: { ...shared, ...moonUniforms }, vertexShader: moonVertex, fragmentShader: moonFragment }),
  );
  const moonGeometry = new THREE.PlaneGeometry(1, 1);
  const moon = new THREE.Mesh(moonGeometry, moonMaterial);
  moon.frustumCulled = false;
  moon.renderOrder = 2;
  moon.visible = false;
  group.add(moon);
  disposables.push(moonGeometry, moonMaterial);

  let disposed = false;
  new THREE.TextureLoader()
    .loadAsync(MOON_TEXTURE)
    .then((texture) => {
      if (disposed) {
        texture.dispose();
        return;
      }
      texture.colorSpace = THREE.NoColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      moonUniforms.uMap.value = texture;
      moon.visible = true;
      disposables.push(texture);
      onLoad();
    })
    .catch(() => {
      // Sem a imagem, fica sem a Lua.
    });

  // Nomes: logo abaixo de cada um, com os das constelações.
  const labelGeometry = new THREE.PlaneGeometry(1, 1);
  disposables.push(labelGeometry);
  const names = [...PLANETS.map((planet) => planet.name), "Lua"].map((name) => {
    const { texture, aspect } = glyphTexture(name.toUpperCase(), font, { size: 96, weight: 500, scale: 0.42 });
    const point = new THREE.Vector2();
    const anchor = new THREE.Vector3();
    const material = additive(
      new THREE.ShaderMaterial({
        uniforms: {
          ...shared,
          uAnchor: { value: anchor },
          uPoint: { value: point },
          uSize: { value: new THREE.Vector2(LABEL_HEIGHT * aspect, LABEL_HEIGHT) },
          uShow: figures,
          uMap: { value: texture },
          uColor: { value: new THREE.Color(0.6, 0.59, 0.55) },
        },
        vertexShader: labelVertex,
        fragmentShader: labelFragment,
      }),
    );
    const mesh = new THREE.Mesh(labelGeometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    group.add(mesh);
    disposables.push(material, texture);
    return { point, anchor };
  });

  const body = new THREE.Matrix3();
  /** Ponto na tela (px, y para cima), como no shader (sem a lente). */
  function screenOf(view: Vec3, frame: SkyBodiesFrame) {
    const k = (2 * frame.scale) / Math.max(1 + view[2], 0.05);
    return [frame.viewport.x / 2 + view[0] * k + frame.parallax.x * 4, frame.viewport.y / 2 + view[1] * k + frame.parallax.y * 4];
  }

  return {
    object: group,
    update(frame) {
      PLANETS.forEach((planet, index) => {
        const direction = planetDirection(planet.id, frame.now);
        directions.set(direction, index * 3);
        if (figures.value > 0.001) {
          const [x, y] = screenOf(toView(direction, frame.basis), frame);
          names[index].anchor.set(...direction);
          names[index].point.set(x, y - planet.size / 2 - LABEL_GAP - LABEL_HEIGHT / 2);
        }
      });
      positions.needsUpdate = true;

      // A Lua: onde está, de que lado o Sol a ilumina e para onde fica o norte dela, na tela.
      const moonAt = moonDirection(frame.now);
      const { light, rows } = discFrame(moonAt, sunDirection(frame.now), ECLIPTIC_NORTH, frame.basis);
      body.set(...rows[0], ...rows[1], ...rows[2]);
      moonUniforms.uMoon.value.set(...moonAt);
      moonUniforms.uBody.value.copy(body);
      // A luz no quadro da Lua (o relevo é calculado lá).
      moonUniforms.uLight.value.set(...light).applyMatrix3(body);
      // A estereográfica aumenta longe do centro (2 / (1 + z)): a Lua cresce junto, como as figuras.
      const moonView = toView(moonAt, frame.basis);
      const radius = (frame.scale * MOON_SIZE) / Math.max(1 + moonView[2], 0.05);
      moonUniforms.uRadius.value = radius;
      if (figures.value > 0.001) {
        const [x, y] = screenOf(moonView, frame);
        names[PLANETS.length].anchor.set(...moonAt);
        names[PLANETS.length].point.set(x, y - radius - LABEL_GAP - LABEL_HEIGHT / 2);
      }
    },
    dispose() {
      disposed = true;
      for (const item of disposables) item.dispose();
      group.clear();
    },
  };
}
