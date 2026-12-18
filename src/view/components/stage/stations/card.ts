import * as THREE from "three";
import { profile } from "@/data/profile";
import { gsap } from "@/lib/gsap";
import { palette, roundBox } from "../glsl";
import { over } from "../sky";
import { CARD_ASPECT, FACE_HEIGHT, FACE_WIDTH, drawBack, drawFront, shortUrl, type CardText } from "./cardFace";
import { lines, smoothstep, type Station, type StationContext } from "./common";
import { createPulsar } from "./pulsar";

const WIDTH = 0.7;
const HEIGHT = WIDTH / CARD_ASPECT;
const RADIUS = 0.03;
/** Meia espessura: as duas faces e as bordas, separadas. */
const THICKNESS = 0.003;
/** O cartão um pouco para baixo e à esquerda; o pulsar atrás dele, espiando pelo canto de cima. */
const CARD_AT = new THREE.Vector2(-0.03, -0.04);
const PULSAR_AT = new THREE.Vector3(0.27, 0.19, -0.16);
const PULSAR_SCALE = 0.8;
/** Inclinação pelo ponteiro (rad): mais que a dos outros objetos, é um cartão na mão. */
const TILT_X = 0.32;
const TILT_Y = 0.46;
/** Pintado depois do pulsar inteiro (38 a 45): ele fica atrás. */
const ORDER = 46;
/** Quanto tempo o verso fica à mostra depois de virar (s). */
const BACK_HOLD = 1.5;

const faceVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vTilt;
  void main() {
    vUv = uv;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vec3 toEye = normalize(-view.xyz);
    // Para onde o olho está, no plano do cartão: muda com a inclinação e, pela perspectiva,
    // um pouco de uma ponta à outra (o brilho anda pela folha).
    vec3 across = normalize(mat3(modelViewMatrix) * vec3(1.0, 0.0, 0.0));
    vec3 up = normalize(mat3(modelViewMatrix) * vec3(0.0, 1.0, 0.0));
    vTilt = vec2(dot(toEye, across), dot(toEye, up));
    gl_Position = projectionMatrix * view;
  }
`;

/**
 * Face do cartão: vidro escuro, o texto e a folha holográfica. A cor da folha depende de
 * onde o olho está (`vTilt`): inclinar o cartão passa as cores e uma faixa de brilho por ela,
 * com purpurina que acende quando a faceta dela fica de frente.
 */
const faceFragment = /* glsl */ `
  ${palette}
  ${roundBox}
  uniform sampler2D uFace;
  uniform float uOpacity;
  uniform float uBack;
  uniform float uShift;
  uniform vec2 uHalf;
  uniform float uRadius;
  varying vec2 vUv;
  varying vec2 vTilt;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  // Iridescência de película fina, um pouco lavada de branco (como a folha de verdade).
  vec3 iridescence(float t) {
    vec3 spectrum = 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
    return mix(spectrum, vec3(1.0), 0.28);
  }

  void main() {
    vec2 p = (vUv - 0.5) * uHalf * 2.0;
    float d = roundBox(p, uHalf, vec4(uRadius));
    float aa = fwidth(d);
    float inside = 1.0 - smoothstep(-aa, aa, d);
    if (inside <= 0.0) discard;
    vec3 face = texture2D(uFace, vUv).rgb;

    float alpha = 0.9 * inside * uOpacity;
    vec3 color = mix(INK, DEEP, 0.3 + vUv.y * 0.3) * alpha;

    float t = vTilt.x * 1.7 + vTilt.y * 1.2 + (vUv.x * 0.55 - vUv.y * 0.35) + uShift;
    float sweep = vTilt.x * 2.4 - vTilt.y * 1.4 - (vUv.x - 0.5) * 1.1 + (vUv.y - 0.5) * 0.5;
    float band = exp(-sweep * sweep * 9.0);
    vec2 cell = floor(vUv * vec2(150.0, 95.0));
    float seed = hash(cell);
    float facet = hash(cell + 7.31) * 6.28318;
    float sparkle = pow(max(cos(dot(vTilt, vec2(cos(facet), sin(facet))) * 9.0 + seed * 6.28318), 0.0), 60.0);
    sparkle *= step(0.82, seed);
    float foil = face.b * (0.32 + band * (1.3 + uBack * 0.2) + sparkle * (0.6 + band * 2.4));
    color += iridescence(t) * foil * inside * uOpacity;

    color += (PAPER * face.r * 0.96 + vec3(0.6, 0.59, 0.55) * face.g * 0.9) * inside * uOpacity;
    gl_FragColor = vec4(color, alpha);
  }
`;

type Face = { mesh: THREE.Mesh; texture: THREE.CanvasTexture; context: CanvasRenderingContext2D | null };

/** Contornos de cantos redondos no plano do cartão (xy), em `z`. */
function outline(z: number, steps = 6): number[] {
  const out: number[] = [];
  const w = WIDTH / 2 - RADIUS;
  const h = HEIGHT / 2 - RADIUS;
  const corners: [number, number, number][] = [
    [w, h, 0],
    [-w, h, Math.PI / 2],
    [-w, -h, Math.PI],
    [w, -h, (Math.PI * 3) / 2],
  ];
  const points: THREE.Vector3[] = [];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= steps; i++) {
      const angle = start + (i / steps) * (Math.PI / 2);
      points.push(new THREE.Vector3(cx + Math.cos(angle) * RADIUS, cy + Math.sin(angle) * RADIUS, z));
    }
  }
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    out.push(a.x, a.y, a.z, b.x, b.y, b.z);
  }
  return out;
}

/** Um ponto no contorno do cartão (cantos como retos: a matéria não precisa de mais). */
function onOutline(value: number): [number, number] {
  const perimeter = 2 * (WIDTH + HEIGHT);
  let s = value * perimeter;
  if (s < WIDTH) return [-WIDTH / 2 + s, HEIGHT / 2];
  s -= WIDTH;
  if (s < HEIGHT) return [WIDTH / 2, HEIGHT / 2 - s];
  s -= HEIGHT;
  if (s < WIDTH) return [WIDTH / 2 - s, -HEIGHT / 2];
  s -= WIDTH;
  return [-WIDTH / 2, -HEIGHT / 2 + s];
}

/**
 * Contato: um cartão de vidro com o nome, a função e os contatos, e uma folha holográfica que
 * muda de cor com a inclinação (mouse ou giroscópio). O pulsar fica atrás dele, espiando pelo
 * canto: a luz e os anéis passam pelas bordas. Copiar o e-mail (ou soltar depois de segurar)
 * vira o cartão, mostra o verso em folha e a supernova acende por trás.
 */
export function createCard(context: StationContext): Station {
  const group = new THREE.Group();

  const pulsar = createPulsar(context);
  const holder = new THREE.Group();
  holder.position.copy(PULSAR_AT);
  holder.scale.setScalar(PULSAR_SCALE);
  holder.add(pulsar.object);
  group.add(holder);
  // A luz que ele joga na página sai de onde ele está.
  if (pulsar.light) {
    pulsar.light.x = PULSAR_AT.x;
    pulsar.light.y = PULSAR_AT.y;
  }

  const card = new THREE.Group();
  group.add(card);

  const text: CardText = {
    first: profile.name.split(" ")[0] ?? profile.name,
    last: profile.name.split(" ").slice(1).join(" "),
    role: profile.role,
    email: profile.email,
    links: [shortUrl(profile.linkedin), shortUrl(profile.github)],
    site: window.location.host,
  };

  const uniforms = {
    uOpacity: { value: 0 },
    uShift: { value: 0 },
    uHalf: { value: new THREE.Vector2(WIDTH / 2, HEIGHT / 2) },
    uRadius: { value: RADIUS },
  };
  const geometry = new THREE.PlaneGeometry(WIDTH, HEIGHT);
  const faces: Face[] = [false, true].map((back) => {
    const canvas = document.createElement("canvas");
    canvas.width = FACE_WIDTH;
    canvas.height = FACE_HEIGHT;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.NoColorSpace;
    texture.anisotropy = 4;
    const material = over(
      new THREE.ShaderMaterial({
        uniforms: { ...uniforms, uFace: { value: texture }, uBack: { value: back ? 1 : 0 } },
        vertexShader: faceVertex,
        fragmentShader: faceFragment,
      }),
    );
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.z = back ? -THICKNESS : THICKNESS;
    if (back) mesh.rotation.y = Math.PI;
    mesh.renderOrder = ORDER;
    card.add(mesh);
    return { mesh, texture, context: canvas.getContext("2d") };
  });

  function draw() {
    const [front, back] = faces;
    if (front.context) drawFront(front.context, context.fonts, text);
    if (back.context) drawBack(back.context, context.fonts, text);
    front.texture.needsUpdate = true;
    back.texture.needsUpdate = true;
  }
  draw();
  // As fontes do site podem chegar depois: redesenha com elas.
  let disposed = false;
  document.fonts?.ready.then(() => {
    if (!disposed) draw();
  });

  const edge = lines(context, [...outline(THICKNESS * 1.2), ...outline(-THICKNESS * 1.2)], { width: 1.1, opacity: 0 });
  edge.renderOrder = ORDER + 1;
  card.add(edge);
  const edgeMaterial = edge.material as THREE.Material & { opacity: number };

  const flip = { value: 0 };
  let flipping: gsap.core.Timeline | null = null;
  let float = 0;

  const station: Station = {
    object: group,
    light: pulsar.light,
    update(frame) {
      pulsar.update(frame);
      const enter = context.reduced ? 1 : frame.presence;
      const shown = smoothstep(0, 0.7, enter);
      if (!context.reduced) float += frame.delta;

      card.position.set(CARD_AT.x, CARD_AT.y + (1 - shown) * -0.06 + (context.reduced ? 0 : Math.sin(float * 0.7) * 0.006), 0);
      card.rotation.x = context.reduced ? 0.1 : 0.05 - frame.pointer.y * TILT_X + (1 - shown) * 0.5;
      card.rotation.y = (context.reduced ? -0.22 : frame.pointer.x * TILT_Y) + flip.value * Math.PI;
      card.rotation.z = context.reduced ? 0 : Math.sin(float * 0.4) * 0.015;
      card.scale.setScalar(0.88 + shown * 0.12);

      uniforms.uOpacity.value = shown;
      uniforms.uShift.value = context.reduced ? 0 : float * 0.03;
      // A borda acende mais com a luz do pulsar por trás (e com a supernova).
      edgeMaterial.opacity = shown * (0.5 + Math.min(pulsar.light?.power ?? 0, 2) * 0.2);
    },
    shape(count, rng) {
      // O contorno do cartão na pose de agora e a forma do pulsar, no lugar dele.
      group.updateMatrixWorld(true);
      const toGroup = group.matrixWorld.clone().invert();
      const cardMatrix = toGroup.clone().multiply(card.matrixWorld);
      const pulsarMatrix = toGroup.clone().multiply(pulsar.object.matrixWorld);
      const fromPulsar = pulsar.shape?.(count, rng);
      const out = new Float32Array(count * 3);
      const point = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        if (fromPulsar && rng() < 0.3) {
          point.fromArray(fromPulsar, i * 3).applyMatrix4(pulsarMatrix);
        } else {
          const [x, y] = onOutline(rng());
          point.set(x, y, 0).applyMatrix4(cardMatrix);
        }
        point.toArray(out, i * 3);
      }
      return out;
    },
    burst(strength) {
      pulsar.burst?.(strength);
      // Vira para o verso (sempre para a frente, mesmo no meio de uma volta) e, depois de um
      // tempo, continua até a frente de novo. Meia volta = 1.
      flipping?.kill();
      const turned = Math.floor(flip.value);
      const back = turned + (turned % 2 === 0 ? 1 : 2);
      flipping = gsap
        .timeline()
        .to(flip, { value: back, duration: 0.9, ease: "back.out(1.3)" })
        .to(flip, { value: back + 1, duration: 0.9, ease: "power3.inOut", delay: BACK_HOLD })
        .call(() => {
          flip.value = 0;
        });
    },
    dispose() {
      disposed = true;
      flipping?.kill();
      pulsar.dispose();
      for (const face of faces) {
        face.texture.dispose();
        (face.mesh.material as THREE.Material).dispose();
      }
      geometry.dispose();
      edge.geometry.dispose();
      edgeMaterial.dispose();
    },
  };
  return station;
}
