/** Never round an uncertain near-one probability into a displayed certainty. */
export function hitChance(probability: number): string {
  if (probability === 1) return '100%';
  if (probability === 0) return '0%';
  if (probability > .99) return '>99%';
  if (probability < .01) return '<1%';
  return `${Math.round(probability * 100)}%`;
}
