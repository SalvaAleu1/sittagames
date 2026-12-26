/** The mark: an S drawn through the six pips of a die. "Sitta" is Arabic for six. */
export function Mark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="#1D1A39" />
      <path d="M43 15H21v17h22v17H21" fill="none" stroke="#FFC42E" strokeWidth="12" strokeLinejoin="round" strokeLinecap="round" />
      {[15, 32, 49].flatMap((y) => [21, 43].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="3.6" fill="#1D1A39" />))}
    </svg>
  );
}
const PIPS: Record<number, [number, number][]> = {
  1: [[32, 32]], 2: [[18, 18], [46, 46]], 3: [[18, 18], [32, 32], [46, 46]], 4: [[18, 18], [46, 18], [18, 46], [46, 46]],
  5: [[18, 18], [46, 18], [32, 32], [18, 46], [46, 46]], 6: [[20, 14], [44, 14], [20, 32], [44, 32], [20, 50], [44, 50]],
};
export function DieFace({ value }: { value: number }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <rect x="1" y="1" width="62" height="62" rx="14" className="die-body" />
      {value === 6 && <path d="M44 14H20v18h24v18H20" fill="none" className="die-s" strokeWidth="5" strokeLinejoin="round" />}
      {PIPS[value].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="6.2" className="die-pip" />)}
    </svg>
  );
}
/** A plain football, drawn for Sitta. */
export const Football = () => (
  <svg viewBox="-1.1 -1.1 2.2 2.2" aria-hidden="true"><circle r="1" fill="#fff" stroke="#16142b" strokeWidth=".05" /><g fill="#16142b" stroke="#16142b" strokeWidth=".05" strokeLinejoin="round">
    <path d="M0-.36.34-.11.21.29H-.21L-.34-.11Z" /><path d="M0-.36V-.68M.34-.11.65-.21M.21.29.4.55M-.21.29-.4.55M-.34-.11-.65-.21" fill="none" />
    <path d="M-.3-.9A.95.95 0 0 1 .3-.9L0-.68Z" /><path d="M.77-.56A.95.95 0 0 1 .95.0L.65-.21Z" /><path d="M.78.55A.95.95 0 0 1 .3.9L.4.55Z" /><path d="M-.78.55A.95.95 0 0 0-.3.9L-.4.55Z" /><path d="M-.77-.56A.95.95 0 0 0-.95.0L-.65-.21Z" /></g></svg>
);
