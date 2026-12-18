// Cores em sRGB, gravadas direto na tela (o palco desliga a conversão de cor do three).
export const palette = /* glsl */ `
  const vec3 INK = vec3(0.043, 0.043, 0.039);
  const vec3 PAPER = vec3(0.929, 0.918, 0.890);
  const vec3 SIGNAL = vec3(1.0, 0.353, 0.122);
  const vec3 AMBER = vec3(1.0, 0.725, 0.56);
  const vec3 COOL = vec3(0.74, 0.82, 1.0);
  const vec3 EMBER = vec3(0.42, 0.11, 0.035);
  const vec3 DEEP = vec3(0.10, 0.15, 0.26);
`;

/** Distância até um retângulo com um raio por canto (x: cima-dir., y: baixo-dir., z: cima-esq., w: baixo-esq.), y para cima. */
export const roundBox = /* glsl */ `
  float roundBox(vec2 p, vec2 extent, vec4 r) {
    r.xy = p.x > 0.0 ? r.xy : r.zw;
    r.x = p.y > 0.0 ? r.x : r.y;
    vec2 q = abs(p) - extent + r.x;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r.x;
  }
`;

/** Estrela redonda ou rastro: distância até um segmento, com borda nítida. */
export const capsuleFragment = /* glsl */ `
  varying vec2 vLocal;
  varying float vLen;
  varying float vRadius;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    float along = clamp(vLocal.x, 0.0, vLen);
    float d = length(vec2(vLocal.x - along, vLocal.y));
    float core = 1.0 - smoothstep(vRadius * 0.3, vRadius, d);
    // O rastro espalha a mesma luz por mais pixels.
    float energy = vRadius / (vRadius + vLen * 0.22);
    float a = core * vAlpha * energy;
    if (a < 0.002) discard;
    gl_FragColor = vec4(vColor * a, a);
  }
`;

/**
 * Lente gravitacional de ponto (o buraco negro), em px da tela com y para cima: `uLens` =
 * centro, raio de Einstein e força. A imagem de fora fica sempre além do anel de Einstein;
 * `gain` é o quanto ela acende.
 */
export const pointLens = /* glsl */ `
  uniform vec4 uLens;

  vec2 lens(vec2 p, out float gain) {
    vec2 d = p - uLens.xy;
    float r = max(length(d), 0.001);
    float re = uLens.z;
    float outer = 0.5 * (r + sqrt(r * r + 4.0 * re * re));
    gain = 1.0 + uLens.w * clamp(re * re / (r * outer), 0.0, 2.5) * 0.8;
    return uLens.xy + d / r * mix(r, outer, uLens.w);
  }
`;
