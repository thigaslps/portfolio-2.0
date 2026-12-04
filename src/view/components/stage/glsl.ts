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
