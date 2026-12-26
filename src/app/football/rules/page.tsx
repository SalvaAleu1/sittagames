import type { Metadata } from "next";
import { Controls } from "@/components/football/Stage";
export const metadata: Metadata = { title: "Football rules" };
export default () => <article className="panel prose"><h1>Football rules</h1><p>Sitta follows the Laws of the Game for 2026/27, fitted to a short match.</p>
  <h2>Time</h2><ul><li>Two halves with stoppage time for goals, cards and substitutions. Teams change ends at half time.</li><li>If a game needs a winner, there are two halves of extra time, then penalties. There is no golden goal.</li></ul>
  <h2>Do not waste time</h2><ul><li>A keeper may hold the ball for 8 seconds. After that it is a corner to the other team.</li><li>A slow throw-in goes to the other team. A slow goal kick becomes their corner. You see a 5-second countdown first.</li></ul>
  <h2>Substitutions</h2><ul><li>Five each, in up to three stoppages. Half time does not use one. Extra time gives one more of each.</li><li>Tap Team at any time. The change is made when play next stops. A player who goes off cannot come back.</li></ul>
  <h2>Fouls and cards</h2><ul><li>Free kicks, penalties and the wall 9.15 metres away. Play goes on when stopping would help the team that fouled.</li><li>Two yellow cards make a red. Stopping a clear chance outside the box is a red. Inside the box it is a penalty and a yellow.</li><li>A team with fewer than seven players loses the match.</li><li>A keeper may not pick up a team-mate&apos;s pass.</li><li>Offside, except from goal kicks, throw-ins and corners.</li></ul>
  <h2>What the game leaves out</h2><p>Handball, injuries and video review.</p>
  <h2>Games for coins or cash</h2><ul><li>Both players stake the same. The winner gets the pot less 10%.</li><li>If you leave, or your phone stays disconnected, you lose the match and the stake.</li><li>Our server records every button press and works out the score itself.</li></ul>
  <Controls /></article>;
