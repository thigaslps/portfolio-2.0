/**
 * Quanto cada camada da pilha está em foco (0 a 1) para uma posição contínua
 * do pin (0 = começo da primeira camada, `count` = fim da última). A camada fica
 * inteira em foco durante a maior parte da vez dela e divide o foco só na
 * passagem para a seguinte.
 */
export function layerWeights(position: number, count: number): number[] {
  const p = Math.min(Math.max(position, 0.5), count - 0.5);
  return Array.from({ length: count }, (_, index) => {
    const distance = Math.abs(p - (index + 0.5));
    const t = Math.min(Math.max((distance - 0.5) / 0.3 + 0.5, 0), 1);
    return 1 - t * t * (3 - 2 * t);
  });
}
