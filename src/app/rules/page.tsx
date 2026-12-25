import { DAILY_POINTS, FEE_PERCENT, MAX_MISSED, PAIR_LIMIT_PER_DAY, TURN_SECONDS, WELCOME_POINTS } from "@/lib/rules";
export default () => (
  <article className="panel prose"><h1>How to play</h1>
    <h2>The game</h2><ul><li>Two players. Bring all your tokens round the board and home before the other player.</li><li>Quick games use 2 tokens, and one starts on the board. Classic games use 4, all in base.</li><li>Roll a 6 to bring a token out of base.</li><li>You need the exact number to reach home.</li></ul>
    <h2>Extra rolls</h2><ul><li>You roll again after a 6, after sending a token back, and after reaching home.</li><li>A third 6 in a row ends your turn without a move.</li></ul>
    <h2>Sending back</h2><ul><li>Land on the other player's token to send it back to base.</li><li>Tokens on a star or a coloured start square are safe.</li><li>There are no blocks: tokens can always pass each other.</li></ul>
    <h2>Time</h2><ul><li>You have {TURN_SECONDS} seconds for each roll or move. If time runs out, your turn is played for you.</li><li>Miss {MAX_MISSED} in a row and the other player wins. If both players leave, the match is cancelled and entries are returned.</li><li>When you have only one possible move, it is made for you.</li></ul>
    <h2>Points and rating</h2><ul><li>You get {WELCOME_POINTS.toLocaleString("en-GB")} points when you join and can collect {DAILY_POINTS} each day.</li><li>Both players put in the same points. The winner takes the pot, less a {FEE_PERCENT}% table fee.</li><li>Points have no cash value and cannot be bought, sold or withdrawn.</li><li>Rating goes up more for beating a stronger player. Friendly games do not change it.</li></ul>
    <h2>Playing fair</h2><ul><li>One account per person. No scripts, and no agreeing results.</li><li>You can be matched with the same player up to {PAIR_LIMIT_PER_DAY} times in 24 hours.</li><li>Unusual patterns are reviewed by a person before any action is taken.</li></ul>
  </article>);
