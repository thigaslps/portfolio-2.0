import * as THREE from "three";
import type { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { visitorPlace } from "../celestialMath";
import { palette } from "../glsl";
import { additive, over } from "../sky";
import { COLORS, circle, damp, glowPoints, lines, polyline, smoothstep, type StationContext } from "./common";
import { arcPoint, facingPoint, northAt, replyOrigin, surfacePoint } from "./earthMath";

/** Black Marble 2016 (NASA Earth Observatory, domínio público), reduzida a 1024 x 512. */
const TEXTURE = "/earth/night.webp";
/** Pontos do arco da resposta: a cabeça e o caminho já feito atrás dela. */
const ARC_POINTS = 32;
/** A cabeça da resposta: maior e com o miolo branco, como a da requisição. */
const HEAD = 2.2;
/** O arco passa um pouco acima do chão nas pontas: rente a ele, o teste de profundidade o cortaria. */
const ARC_FLOOR = 1.015;
/** Até onde vai a atmosfera fora da borda, em raios da Terra. */
const ATMOSPHERE = 1.12;
/** Giro sozinho (rad/s) enquanto a requisição não chega. */
const SPIN = 0.5;

const earthVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocal;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vUv = uv;
    vLocal = position;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = -view.xyz;
    gl_Position = projectionMatrix * view;
  }
`;

/**
 * A Terra à noite: a terra em azul fraco e as cidades acesas (a imagem da NASA tingida de
 * âmbar), a atmosfera fria por dentro da borda e a cidade de quem visita com um ponto e um
 * anel que pulsa. A borda some em ~1,5 px (o palco não tem antisserrilhado no nível baixo).
 */
const earthFragment = /* glsl */ `
  ${palette}
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform float uLights;
  uniform vec3 uHere;
  uniform float uHereGlow;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vLocal;
  varying vec3 vNormal;
  varying vec3 vView;

  void main() {
    float facing = max(dot(normalize(vNormal), normalize(vView)), 0.0);
    float edge = smoothstep(0.0, fwidth(facing) * 1.5 + 1e-4, facing);
    vec3 night = texture2D(uMap, vUv).rgb;
    // As luzes são brancas e a terra e o gelo, azulados: 2r - b separa os dois mesmo na imagem
    // reduzida (mip), em que a cidade se mistura com a terra em volta. Linear, para manter a
    // diferença entre metrópole e cidade pequena.
    float glow = max(2.0 * night.r - night.b - 0.04, 0.0);
    float lights = min(glow * 4.0, 1.0);
    vec3 color = night * 0.6 * (1.0 - lights) + AMBER * glow * (2.0 + uLights * 4.0);
    float rim = 1.0 - facing;
    color += COOL * rim * rim * rim * (0.45 + uLights * 0.25);
    float away = acos(clamp(dot(normalize(vLocal), uHere), -1.0, 1.0));
    float spot = 1.0 - smoothstep(0.035, 0.06, away);
    float wave = fract(uTime * 0.5);
    float ring = (1.0 - smoothstep(0.0, 0.018, abs(away - 0.07 - wave * 0.24))) * (1.0 - wave);
    color += SIGNAL * (spot * 2.0 + ring * 1.2) * uHereGlow;
    float alpha = uOpacity * edge;
    gl_FragColor = vec4(color * alpha, alpha);
  }
`;

const haloVertex = /* glsl */ `
  varying vec3 vPosition;
  varying vec3 vCenter;
  varying float vRadius;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vPosition = view.xyz;
    vCenter = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vRadius = length((modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
    gl_Position = projectionMatrix * view;
  }
`;

/**
 * A atmosfera fora da borda: pela distância entre o raio de visão e o centro da Terra
 * (em raios), cai da borda até o fim da casca. Por dentro, a Terra cobre.
 */
const haloFragment = /* glsl */ `
  ${palette}
  uniform float uOpacity;
  uniform float uLights;
  varying vec3 vPosition;
  varying vec3 vCenter;
  varying float vRadius;

  void main() {
    vec3 ray = normalize(vPosition);
    float distance = length(vCenter - dot(vCenter, ray) * ray) / vRadius;
    float glow = exp(-max(distance - 1.0, 0.0) * 30.0) * (1.0 - smoothstep(${(ATMOSPHERE - 0.05).toFixed(2)}, ${ATMOSPHERE.toFixed(2)}, distance));
    float a = glow * uOpacity * (0.5 + uLights * 0.3);
    gl_FragColor = vec4(COOL * a, a);
  }
`;

/** Globo em linhas (raio 1), enquanto a imagem não chega ou se ela não vier. */
function wireArt(): number[] {
  const out: number[] = [];
  const ring = (rotate: (p: THREE.Vector3) => THREE.Vector3) => polyline(circle(0, 0, 1, 0, 36).map(rotate));
  out.push(...ring((p) => p));
  out.push(...ring((p) => new THREE.Vector3(p.x, p.z, 0)));
  out.push(...ring((p) => new THREE.Vector3(0, p.z, p.x)));
  out.push(...ring((p) => new THREE.Vector3(p.x * 0.7, p.z, p.x * 0.7)));
  out.push(...polyline(circle(0, 0, 0.75, 0.66, 30)));
  out.push(...polyline(circle(0, 0, 0.75, -0.66, 30)));
  return out;
}

export type EarthFrame = {
  time: number;
  delta: number;
  /** Opacidade (a placa do deploy na vez dela, a pilha montada). */
  opacity: number;
  /** 0 a 1: a requisição subindo até a Terra (as cidades acendem). */
  lift: number;
  /** 0 a 1: a Terra vira para mostrar a cidade de quem visita. */
  focus: number;
  /** 0 a 1: a resposta indo pelo arco até a cidade. */
  reply: number;
};

export type Earth = {
  /** Raio 1: o tamanho vem da escala. */
  object: THREE.Group;
  update(frame: EarthFrame): void;
  /** Só a imagem: as malhas vão junto com a árvore da estação (`disposeTree`). */
  dispose(): void;
};

/**
 * A Terra do deploy. Começa em linhas e, com a imagem carregada, vira a Terra à noite. Gira
 * sozinha; na vez da resposta, vira para a cidade de quem visita (pelo fuso, como o céu),
 * com o norte para cima, e a resposta chega num arco de luz que vem de trás do horizonte.
 * Ela escreve profundidade: o arco e a requisição (`depthTest`) somem atrás dela.
 */
export function createEarth(context: StationContext, renderOrder: number): Earth {
  const group = new THREE.Group();
  const spin = new THREE.Group();

  // Criados nesta ordem para serem pintados nela (mesma ordem e mesma distância).
  const haloMaterial = additive(
    new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 0 }, uLights: { value: 0 } },
      vertexShader: haloVertex,
      fragmentShader: haloFragment,
      side: THREE.BackSide,
    }),
  );
  const halo = new THREE.Mesh(new THREE.SphereGeometry(ATMOSPHERE, 48, 24), haloMaterial);
  halo.renderOrder = renderOrder;
  halo.visible = false;

  const wire = lines(context, wireArt(), { width: 1 });
  wire.renderOrder = renderOrder;
  const wireMaterial = wire.material as LineMaterial;
  const wireColor = wireMaterial.color.clone();

  const place = visitorPlace();
  const city = surfacePoint(place.lat, place.lon);
  const origin = replyOrigin(city);
  const uniforms = {
    uMap: { value: null as THREE.Texture | null },
    uOpacity: { value: 0 },
    uLights: { value: 0 },
    uHere: { value: new THREE.Vector3(...city) },
    uHereGlow: { value: 0 },
    uTime: { value: 0 },
  };
  const material = over(new THREE.ShaderMaterial({ uniforms, vertexShader: earthVertex, fragmentShader: earthFragment }));
  material.depthTest = true;
  material.depthWrite = true;
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), material);
  sphere.renderOrder = renderOrder;
  sphere.visible = false;

  const arc = glowPoints(context, ARC_POINTS, COLORS.signal, 12);
  arc.material.depthTest = true;
  arc.points.renderOrder = renderOrder + 1;
  // Aparece só na vez dela: fora da forma que a matéria entre as seções amostra.
  arc.points.userData.shape = false;

  spin.add(wire, sphere, arc.points);
  group.add(halo, spin);

  // Onde a câmera está, guardado do último desenho (a estação não a recebe). Pelo arco, que é
  // desenhado sempre (as linhas já usam este gancho para a resolução).
  const camera = new THREE.Vector3(0, 0, 1e5);
  arc.points.onBeforeRender = (_renderer, _scene, view) => {
    camera.setFromMatrixPosition(view.matrixWorld);
  };

  let disposed = false;
  new THREE.TextureLoader()
    .loadAsync(TEXTURE)
    .then((texture) => {
      if (disposed) {
        texture.dispose();
        return;
      }
      // Cores cruas, como o resto do palco.
      texture.colorSpace = THREE.NoColorSpace;
      uniforms.uMap.value = texture;
      sphere.visible = true;
      halo.visible = true;
    })
    .catch(() => {
      // Sem a imagem, fica o globo em linhas.
    });

  // O ponto de frente (um pouco ao norte da cidade, que fica abaixo do meio), o norte dele e
  // o lado: a base da Terra que vai ficar de frente.
  const front = facingPoint(city);
  const north = northAt(front);
  const local = new THREE.Matrix4()
    .makeBasis(
      new THREE.Vector3(...front),
      new THREE.Vector3(...north),
      new THREE.Vector3(...front).cross(new THREE.Vector3(...north)),
    )
    .transpose();
  const toParent = new THREE.Matrix4();
  const toCamera = new THREE.Vector3();
  const up = new THREE.Vector3();
  const side = new THREE.Vector3();
  const facing = new THREE.Matrix4();
  const target = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);
  let angle = 0;
  let ready = 0;
  let drawn = -1;

  return {
    object: group,
    update(frame) {
      ready = uniforms.uMap.value ? (context.reduced ? 1 : damp(ready, 1, 3, frame.delta)) : 0;

      // A câmera e o alto da tela no espaço de quem segura a Terra (a placa do deploy).
      const parent = group.parent;
      if (parent) toParent.copy(parent.matrixWorld).invert();
      else toParent.identity();
      toCamera.copy(camera).applyMatrix4(toParent).sub(group.position).normalize();
      up.set(0, 1, 0).transformDirection(toParent);
      up.addScaledVector(toCamera, -up.dot(toCamera));
      if (up.lengthSq() < 1e-8) up.set(0, 0, -1);
      up.normalize();

      if (frame.focus > 0.5) {
        // A cidade virada para a câmera, com o norte para o alto da tela.
        side.crossVectors(toCamera, up);
        facing.makeBasis(toCamera, up, side).multiply(local);
        target.setFromRotationMatrix(facing);
      } else {
        if (!context.reduced) angle += frame.delta * SPIN;
        target.setFromAxisAngle(Y, angle);
      }
      if (context.reduced) spin.quaternion.copy(target);
      else spin.quaternion.slerp(target, 1 - Math.exp(-4 * frame.delta));

      wireMaterial.opacity = frame.opacity * (1 - ready);
      wireMaterial.color.copy(wireColor).multiplyScalar(1 + frame.lift * 0.9);
      wire.visible = wireMaterial.opacity > 0.002;
      uniforms.uOpacity.value = frame.opacity * ready;
      uniforms.uLights.value = frame.lift;
      uniforms.uHereGlow.value = smoothstep(0.4, 1, frame.focus) * (0.55 + 0.45 * smoothstep(0.9, 1, frame.reply));
      uniforms.uTime.value = frame.time;
      haloMaterial.uniforms.uOpacity.value = frame.opacity * ready;
      haloMaterial.uniforms.uLights.value = frame.lift;

      // O arco: a cabeça no ponto da rolagem e o caminho feito atrás dela, cada vez mais fraco.
      const shown = context.reduced ? 0 : frame.opacity * smoothstep(0, 0.04, frame.reply);
      if (frame.reply !== drawn) {
        drawn = frame.reply;
        for (let k = 0; k < ARC_POINTS; k++) {
          const [x, y, z] = arcPoint(origin, city, frame.reply * (1 - k / (ARC_POINTS - 1)));
          arc.positions.set([x * ARC_FLOOR, y * ARC_FLOOR, z * ARC_FLOOR], k * 3);
        }
        arc.points.geometry.attributes.position.needsUpdate = true;
      }
      for (let k = 0; k < ARC_POINTS; k++) {
        arc.strength[k] = (k === 0 ? HEAD : 0.6 * (1 - k / ARC_POINTS)) * shown;
      }
      arc.points.geometry.attributes.aStrength.needsUpdate = true;
    },
    dispose() {
      disposed = true;
      uniforms.uMap.value?.dispose();
    },
  };
}
