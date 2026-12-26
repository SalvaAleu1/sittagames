import Link from "next/link";
import { Pawn } from "@/components/Board";
import { Tile } from "@/components/DominoTable";
import { Football } from "@/components/Brand";
/** Just the games. */
export default () => (
  <nav className="games" aria-label="Games">
    <Link href="/ludo" className="g-ludo"><svg viewBox="-1 -1 2 2" aria-hidden="true">{[[-0.52, 0.16, 0], [0, -0.1, 2], [0.52, 0.16, 3]].map(([x, y, c]) => <g key={c} transform={`translate(${x} ${y}) scale(1.35)`}><Pawn corner={c} /></g>)}</svg><h1>Ludo</h1></Link>
    <Link href="/football" className="g-football"><Football /><h1>Football</h1></Link>
    <Link href="/dominoes" className="g-dominoes"><svg viewBox="-1.6 -1.35 3.2 2.7" aria-hidden="true"><g transform="translate(-.62 .06) rotate(-14)"><Tile a={6} b={6} /></g><g transform="translate(.62 .06) rotate(12)"><Tile a={5} b={3} /></g></svg><h1>Dominoes</h1></Link>
  </nav>
);
