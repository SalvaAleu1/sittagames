import type { Metadata } from "next";
import { FEE_PERCENT, MAX_MISSED, TURN_SECONDS } from "@/lib/rules";
export const metadata: Metadata = { title: "Dominoes rules" };
export default () => <article className="panel prose"><h1>Dominoes rules</h1>
  <h2>The game</h2><ul><li>2, 3 or 4 players with one set of 28 tiles, up to double six. Everyone gets 7.</li><li>The highest double opens the first hand. After that, the winner of the last hand opens with any tile.</li><li>Match a tile to either open end. If you cannot, you draw until you can. When there is nothing left to draw, you pass.</li></ul>
  <h2>Winning a hand</h2><ul><li>The first to play their last tile wins the hand and scores all the dots left in the other hands.</li><li>If nobody can play, the hand is blocked. The lightest hand wins it. If two are equal, nobody scores.</li><li>A full game is first to 100 points. A quick game is first to 50.</li></ul>
  <h2>Time and stakes</h2><ul><li>You have {TURN_SECONDS} seconds a turn. Miss {MAX_MISSED} in a row and you are out.</li><li>Everyone stakes the same. The winner takes the pot, less a {FEE_PERCENT}% table fee.</li></ul></article>;
