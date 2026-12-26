export default () => (
  <article className="panel prose"><h1>Fair dice</h1><p>The dice are decided by our server, not by either phone. You do not have to take our word that we leave them alone.</p>
    <h2>What happens in each match</h2><ol><li>Before the first roll, the server creates a long random seed and stores its SHA-256 fingerprint with the match.</li><li>Every roll is worked out from that seed and the roll number. Nothing else affects it: not the score, the stakes or who you are.</li><li>When the match ends, the seed is published. Open the replay and choose "Check every roll" to recalculate them on your phone.</li></ol>
    <h2>What this proves</h2><p>If the server changed a roll during the match, the seed would no longer match the fingerprint or the dice. It does not stop long unlucky runs. Those happen with real dice too.</p>
    <h2>For developers</h2><p>Roll n, starting at 0, is HMAC-SHA256 with the seed text as the key and "roll:n:0" as the message. Take the first byte below 252, find the remainder after dividing by 6, and add 1. If no byte qualifies, use "roll:n:1", and so on.</p>
  </article>);
