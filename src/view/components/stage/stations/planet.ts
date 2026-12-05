import * as THREE from "three";
import { palette } from "../glsl";
import { over } from "../sky";
import { clamp01, disposeTree, smoothstep, type Station, type StationContext } from "./common";

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Tudo num quadrado de -1 a 1: o disco escuro do planeta cobre o céu; o sol, um
 * pouco menor, passa atrás dele (o que sobra fora do disco é o anel de diamante),
 * com a coroa em volta; anéis em linha fina, com a metade de trás escondida pelo
 * disco. Sem `pow` de base negativa e sem `atan(0, 0)` (NaN espalha no bloom).
 */
const fragment = /* glsl */ `
  ${palette}
  uniform vec2 uSun;
  uniform float uPresence;
  uniform float uTime;
  /** 1 px da tela no espaço de -1 a 1. */
  uniform float uPixel;
  varying vec2 vUv;

  const float R = 0.42;
  const float RS = 0.405;
  const float TILT = -0.3;
  const float FLAT = 0.2;
  const vec3 SUN = vec3(1.0, 0.93, 0.84);

  float ring(float radius, float at, float width) {
    return 1.0 - smoothstep(0.0, width, abs(radius - at));
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float aa = uPixel * 1.2;
    float disk = 1.0 - smoothstep(R - aa, R + aa, r);
    float outside = 1.0 - disk;

    float sunAway = length(uSun);
    vec2 toSun = p - uSun;
    float ds = length(toSun);

    // Fotosfera: só a parte do sol que escapa do disco.
    float photosphere = (1.0 - smoothstep(RS - aa, RS + aa, ds)) * outside;

    // Coroa: em volta do sol, com raios que giram devagar.
    float angle = ds > 0.0001 ? atan(toSun.y, toSun.x) : 0.0;
    float streak = 0.72 + 0.28 * sin(angle * 5.0 + uTime * 0.08) * sin(angle * 3.0 - 1.3 - uTime * 0.05);
    float h = max(ds - RS, 0.0);
    float corona = (exp(-h * 8.0) * 0.32 + exp(-h * 30.0) * 0.45) * streak * outside;

    // Diamante: o ponto da borda mais perto do sol acende quando ele começa a escapar.
    vec2 sunDir = sunAway > 0.0001 ? uSun / sunAway : vec2(0.0, 1.0);
    vec2 bead = sunDir * R;
    float onset = smoothstep(R - RS - 0.004, R - RS + 0.012, sunAway) * (1.0 - smoothstep(0.05, 0.16, sunAway));
    vec2 toBead = p - bead;
    float diamond = exp(-dot(toBead, toBead) * 700.0) * onset;

    // Borda do planeta acesa por trás (atmosfera fina), mais forte do lado do sol.
    vec2 dir = r > 0.0001 ? p / r : vec2(0.0, 1.0);
    float facing = mix(1.0, 0.35 + 0.65 * max(dot(dir, sunDir), 0.0), smoothstep(0.0, 0.06, sunAway));
    float limb = exp(-abs(r - R) / (uPixel * 2.0 + 0.006)) * facing;

    // Corpo: quase preto, com um reflexo azul fraco perto da borda.
    float inner = smoothstep(R * 0.55, R, r);
    vec3 body = mix(INK * 0.7, DEEP * 0.55, inner * inner * facing) * disk;

    // Anéis no plano inclinado; a metade de baixo passa na frente do planeta.
    float c = cos(TILT);
    float s = sin(TILT);
    vec2 pr = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
    float rr = length(vec2(pr.x, pr.y / FLAT));
    float w = max(fwidth(rr), 0.0001) * 1.3;
    float bands = ring(rr, 0.6, w) * 0.9 + ring(rr, 0.655, w) * 0.5 + ring(rr, 0.74, w) * 0.75;
    float front = step(pr.y, 0.0);
    float backlit = 0.3 + 0.7 * exp(-length(p - uSun) * 2.2);
    vec3 rings = mix(PAPER * 0.55, AMBER, 0.35) * bands * backlit * max(front, outside);

    vec3 light =
      SUN * (photosphere * 2.2 + diamond * 2.6) +
      mix(PAPER, AMBER, 0.25) * corona +
      mix(COOL, AMBER, 0.4) * limb * 0.9 +
      rings;
    gl_FragColor = vec4((body + light) * uPresence, disk * uPresence);
  }
`;

/** Sobre: um planeta nascendo de trás da foto, com o sol em eclipse atrás dele. */
export function createPlanet(context: StationContext): Station {
  const group = new THREE.Group();
  const uniforms = {
    uSun: { value: new THREE.Vector2(0, 0.3) },
    uPresence: { value: 0 },
    uTime: { value: 0 },
    uPixel: { value: 0.004 },
  };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    over(new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment })),
  );
  mesh.renderOrder = 40;
  group.add(mesh);

  return {
    object: group,
    update(frame) {
      uniforms.uPresence.value = smoothstep(0, 1, context.reduced ? 1 : frame.presence);
      // O sol cruza por trás, sempre por cima: entra pela esquerda, eclipse total quando
      // o espaço passa pelo meio da tela, sai pela direita.
      const t = Math.min(Math.max(frame.progress, -1), 1);
      const angle = 2.5 - clamp01((t + 1) / 2) * 1.9;
      // Só um crescente fino escapa: com o sol todo de fora, o bloom estoura em mancha.
      const away = 0.01 + 0.17 * Math.abs(t) ** 1.2;
      uniforms.uSun.value.set(
        Math.cos(angle) * away + frame.pointer.x * 0.015,
        Math.sin(angle) * away + frame.pointer.y * 0.015,
      );
      uniforms.uTime.value = context.reduced ? 0 : frame.time;
      uniforms.uPixel.value = 2 / Math.max(1, frame.size * context.pixelRatio.value);
    },
    dispose() {
      disposeTree(group);
    },
  };
}
