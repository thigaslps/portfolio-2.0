import * as THREE from "three";
import { gsap } from "@/lib/gsap";
import { onRing, shapeOf } from "../shapes";
import { additive, over } from "../sky";
import { damp, disposeTree, smoothstep, type Station, type StationContext } from "./common";

/** O quadro do raymarching é maior que o espaço: o brilho e a lente passam da borda. */
const QUAD = 1.9;
/** Raios do disco em raios de Schwarzschild. */
const R_IN = 2.6;
const R_OUT = 9;
const CAMERA_DISTANCE = 24;
/** Meia abertura da câmera virtual: o disco ocupa o lado do espaço reservado. */
const TAN_HALF = (R_OUT * QUAD) / CAMERA_DISTANCE;
const STEPS = [110, 76, 52];
/** Raio da sombra em fração do espaço: o raio crítico (3√3/2) visto pela câmera virtual. */
const SHADOW = ((1.5 * Math.sqrt(3)) / (CAMERA_DISTANCE * TAN_HALF)) * (QUAD / 2);

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Buraco negro de Schwarzschild em raymarching: cada pixel lança um raio que
 * curva em volta do horizonte. O disco de acreção aparece por cima e por baixo
 * da sombra (a parte de trás, dobrada pela lente), com o lado que vem em nossa
 * direção mais claro (Doppler) e um anel de fótons fino na borda da sombra.
 */
const fragment = /* glsl */ `
  uniform sampler2D uNoise;
  uniform float uTime;
  uniform float uIncl;
  uniform float uAzimuth;
  uniform float uFeed;
  uniform float uFlare;
  uniform float uPresence;
  uniform float uSteps;
  uniform float uParty;
  /** Abertura: ponto de luz, horizonte, alcance do disco (0 a 1), giro extra e clarão. */
  uniform float uStar;
  uniform float uHorizon;
  uniform float uReach;
  uniform float uSwirl;
  uniform float uFlash;
  varying vec2 vUv;

  const float R_IN = ${R_IN.toFixed(2)};
  const float R_OUT = ${R_OUT.toFixed(2)};
  const float DIST = ${CAMERA_DISTANCE.toFixed(2)};
  const float TAN_HALF = ${TAN_HALF.toFixed(4)};

  vec3 heat(float x) {
    vec3 hot = vec3(1.0, 0.96, 0.9);
    vec3 mid = vec3(1.0, 0.55, 0.22);
    vec3 cool = vec3(0.55, 0.12, 0.035);
    vec3 c = mix(hot, mid, smoothstep(0.0, 0.3, x));
    return mix(c, cool, smoothstep(0.3, 1.0, x));
  }

  vec4 disk(vec3 hit, vec3 dir) {
    float r = length(hit.xz);
    float x = (r - R_IN) / (R_OUT - R_IN);
    float angle = atan(hit.z, hit.x);
    // Kepler: o de dentro gira mais rápido.
    float a = angle + uTime * (0.55 + uFeed * 1.6 + uParty) * 7.0 / pow(r, 1.5) + uSwirl * 3.0 / r;
    float turn = a / 6.2831853;
    float n1 = texture2D(uNoise, vec2(turn * 2.0, r * 0.085)).r;
    float n2 = texture2D(uNoise, vec2(turn * 6.0 + 0.37, r * 0.33)).r;
    float rings = 0.6 + 0.4 * sin(r * 7.0 + n1 * 5.0);
    float detail = mix(n1, n2, 0.5) * rings;
    float profile = smoothstep(0.0, 0.04, x) * pow(clamp(1.0 - x, 0.0, 1.0), 1.5) * (1.0 + 0.7 * exp(-x * 9.0));

    vec3 orbit = normalize(vec3(-hit.z, 0.0, hit.x));
    float beta = clamp(sqrt(0.5 / r), 0.0, 0.6);
    float doppler = min(pow(1.0 / (1.0 - beta * dot(orbit, -normalize(dir))), 2.2), 2.6);

    vec3 color = heat(x * (1.0 - uFeed * 0.35));
    color = mix(color, vec3(1.0, 0.97, 0.93), clamp((doppler - 1.0) * 0.3, 0.0, 0.6));
    float glow = 0.95 + uFeed * 1.8 + uFlare * 2.6;
    float intensity = profile * (0.12 + 1.55 * detail) * doppler * glow;
    float alpha = clamp(profile * (0.5 + detail) * 1.15, 0.0, 0.96);
    return vec4(color * intensity, alpha);
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float edge = max(abs(p.x), abs(p.y));
    float fade = smoothstep(1.0, 0.8, edge) * uPresence;

    // Abertura: antes do buraco existe só um ponto de luz, que colapsa num clarão.
    float d2 = dot(p, p);
    vec3 glow = vec3(1.0, 0.93, 0.85) * (
      uStar * (exp(-d2 * 2200.0) * 3.0 + exp(-d2 * 140.0) * 0.4) +
      uFlash * (exp(-d2 * 400.0) * 3.0 + exp(-d2 * 22.0) * 0.8)
    );

    float ci = cos(uIncl);
    float si = sin(uIncl);
    vec3 ro = vec3(0.0, si, -ci) * DIST;
    float ca = cos(uAzimuth);
    float sa = sin(uAzimuth);
    ro = vec3(ca * ro.x + sa * ro.z, ro.y, -sa * ro.x + ca * ro.z);
    vec3 forward = normalize(-ro);
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), forward));
    vec3 up = cross(forward, right);
    vec3 dir = normalize(forward + (p.x * right + p.y * up) * TAN_HALF);

    vec3 pos = ro;
    vec3 h = cross(pos, dir);
    float h2 = dot(h, h);
    // Raio que passa longe demais: nem toca o disco nem curva o bastante. Só céu.
    if (h2 > (R_OUT + 1.6) * (R_OUT + 1.6)) {
      if (uStar + uFlash <= 0.0) discard;
      gl_FragColor = vec4(glow * fade, 0.0);
      return;
    }
    // O disco nasce de dentro para fora, com a borda da frente mais quente.
    float reach = R_IN + (R_OUT - R_IN) * uReach;
    float born = smoothstep(0.0, 0.08, uReach);

    vec3 color = vec3(0.0);
    float trans = 1.0;
    bool captured = false;
    float minR = 1000.0;

    for (int i = 0; i < 140; i++) {
      if (float(i) >= uSteps) break;
      float r2 = dot(pos, pos);
      float r = sqrt(r2);
      if (r < 1.0) {
        captured = true;
        break;
      }
      minR = min(minR, r);
      float dt = clamp(0.085 * r, 0.035, 1.5);
      vec3 prev = pos;
      dir += -1.5 * h2 * pos / (r2 * r2 * r) * dt;
      pos += dir * dt;

      if (prev.y * pos.y < 0.0) {
        vec3 hit = mix(prev, pos, prev.y / (prev.y - pos.y));
        float hr = length(hit.xz);
        if (hr > R_IN && hr < min(R_OUT, reach + 0.7)) {
          vec4 d = disk(hit, dir) * born * smoothstep(reach + 0.7, reach - 0.7, hr);
          d.rgb *= 1.0 + (1.0 - uReach) * 2.5 * smoothstep(reach - 1.6, reach, hr);
          color += trans * d.rgb;
          trans *= 1.0 - d.a;
          if (trans < 0.02) break;
        }
      }
      if (r > DIST * 1.25 && dot(pos, dir) > 0.0) break;
    }

    // Anel de fótons: raios que passaram rente à esfera de fótons e escaparam.
    if (!captured) {
      float near = (minR - 1.52) * 7.0;
      float ring = exp(-near * near);
      color += trans * vec3(1.0, 0.86, 0.7) * ring * (0.7 + uFeed * 1.2 + uFlare * 2.0 + uFlash * 5.0) * uHorizon;
    }

    float alpha = captured ? uHorizon : 1.0 - trans;
    gl_FragColor = vec4((color + glow) * fade, alpha * fade);
  }
`;

/** Jatos relativísticos: saem dos polos quando o clique segurado é solto. */
const jetFragment = /* glsl */ `
  uniform sampler2D uNoise;
  uniform float uTime;
  uniform float uJet;
  uniform float uReach;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv - 0.5;
    float y = abs(p.y) * 2.0;
    float width = mix(0.05, 0.22, y);
    float across = p.x / (width * 0.32);
    float core = exp(-across * across);
    float flow = texture2D(uNoise, vec2(p.x * 1.5 + 0.5, y * 1.2 - uTime * 2.2)).r;
    float along = smoothstep(uReach, uReach - 0.35, y) * smoothstep(0.03, 0.12, y);
    float a = core * along * (0.35 + flow) * uJet;
    vec3 color = mix(vec3(0.7, 0.82, 1.0), vec3(1.0), core * 0.6) * a * 2.4;
    gl_FragColor = vec4(color, 0.0);
  }
`;

export function createBlackHole(context: StationContext): Station {
  const group = new THREE.Group();
  const uniforms = {
    uNoise: { value: context.noise },
    uTime: { value: 0 },
    uIncl: { value: 0.12 },
    uAzimuth: { value: 0 },
    uFeed: { value: 0 },
    uFlare: { value: 0 },
    uPresence: { value: 0 },
    uSteps: { value: STEPS[context.tier] ?? 52 },
    uParty: { value: 0 },
    uStar: { value: 0 },
    uHorizon: { value: 1 },
    uReach: { value: 1 },
    uSwirl: { value: 0 },
    uFlash: { value: 0 },
  };
  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    over(new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment })),
  );
  quad.scale.setScalar(QUAD);
  quad.renderOrder = 12;
  quad.frustumCulled = false;

  const jetUniforms = {
    uNoise: { value: context.noise },
    uTime: uniforms.uTime,
    uJet: { value: 0 },
    uReach: { value: 0 },
  };
  const jets = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    additive(new THREE.ShaderMaterial({ uniforms: jetUniforms, vertexShader: vertex, fragmentShader: jetFragment })),
  );
  jets.scale.set(0.5, 3.2, 1);
  jets.renderOrder = 11;
  jets.frustumCulled = false;
  group.add(jets, quad);

  const state = { feed: 0, incl: 0.12, azimuth: 0, zoom: 0 };
  // O disco ilumina como uma faixa as bordas por perto; o clarão do colapso acende tudo de uma vez.
  const light = { x: 0, y: -0.02, span: 0.36, power: 0, reach: 0.7, wave: -1 };
  const station: Station = {
    object: group,
    lens: { radius: 0, strength: 0 },
    light,
    update(frame) {
      uniforms.uSteps.value = STEPS[context.tier] ?? 52;
      uniforms.uTime.value = frame.time;
      uniforms.uParty.value = frame.party;
      uniforms.uPresence.value = frame.presence;

      // Abertura (0 a 1): ponto de luz, colapso com clarão e o disco desenrolando.
      const born = context.reduced ? 1 : context.intro.value;
      const reach = smoothstep(0.33, 1, born);
      const flash = (born - 0.35) / 0.08;
      uniforms.uStar.value = smoothstep(0, 0.14, born) * (1 - smoothstep(0.28, 0.36, born));
      uniforms.uHorizon.value = smoothstep(0.3, 0.42, born);
      uniforms.uReach.value = reach;
      uniforms.uSwirl.value = (1 - reach) * (1 - reach) * 5;
      uniforms.uFlash.value = born < 1 ? Math.exp(-flash * flash) : 0;

      // Ao sair da tela por cima, a câmera mergulha: o buraco cresce e inclina.
      const dive = smoothstep(0.02, 0.85, frame.progress);
      state.zoom = context.reduced ? dive : damp(state.zoom, dive, 8, frame.delta);
      state.feed = damp(state.feed, frame.hold, 4, frame.delta);
      const targetIncl = 0.15 + frame.pointer.y * 0.07 + state.zoom * 0.28;
      state.incl = context.reduced ? targetIncl : damp(state.incl, targetIncl, 3, frame.delta);
      state.azimuth = context.reduced ? 0 : damp(state.azimuth, frame.pointer.x * 0.35, 3, frame.delta);
      uniforms.uIncl.value = state.incl;
      uniforms.uAzimuth.value = state.azimuth;
      uniforms.uFeed.value = state.feed;

      light.power =
        frame.presence * uniforms.uHorizon.value * (1 + state.feed * 0.8 + uniforms.uFlash.value * 2.5);

      const grow = 1 + state.zoom * 1.1 + state.feed * 0.08;
      quad.scale.setScalar(QUAD * grow);
      jets.scale.set(0.5 * grow, 3.2 * grow, 1);

      // Anel de Einstein das estrelas: um pouco além da sombra, maior quando ele come.
      station.lens = {
        radius: 0.17 * grow * (1 + state.feed * 0.5),
        strength: frame.presence * (1 - state.zoom * 0.6) * uniforms.uHorizon.value,
        shadow: SHADOW * grow,
      };
    },
    shape(count, rng) {
      // Disco quase de perfil, a parte de trás dobrada em volta da sombra e o anel de fótons.
      // Um pouco maior que em repouso: a matéria sai enquanto ele mergulha (cresce) ao sair.
      return shapeOf(count, rng, [
        {
          weight: 0.6,
          at: (r) => {
            const radius = (0.15 + 0.35 * r() ** 1.4) * 1.25;
            const angle = r() * Math.PI * 2;
            return [Math.cos(angle) * radius, Math.sin(angle) * radius * 0.16, Math.sin(angle) * radius * 0.4];
          },
        },
        { weight: 0.25, at: (r) => onRing(r, 0.25, 0.06) },
        { weight: 0.15, at: (r) => onRing(r, 0.19, 0.01) },
      ]);
    },
    burst(strength) {
      const power = 0.4 + strength * 0.6;
      gsap.killTweensOf([jetUniforms.uJet, jetUniforms.uReach, uniforms.uFlare]);
      jetUniforms.uReach.value = 0;
      jetUniforms.uJet.value = power;
      gsap.to(jetUniforms.uReach, { value: 1, duration: 0.45, ease: "power2.out" });
      gsap.to(jetUniforms.uJet, { value: 0, duration: 1.9, delay: 0.25, ease: "power2.in" });
      uniforms.uFlare.value = power;
      gsap.to(uniforms.uFlare, { value: 0, duration: 1.4, ease: "power2.out" });
    },
    dispose() {
      gsap.killTweensOf([jetUniforms.uJet, jetUniforms.uReach, uniforms.uFlare]);
      disposeTree(group);
    },
  };
  return station;
}
