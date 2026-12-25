/** Half to the winner, a quarter to the runner-up, an eighth to each semi-finalist. Rounding goes to first place. */
export function prizesFor(pool: number) {
  const second = Math.floor(pool * 0.25), semi = Math.floor(pool * 0.125);
  return { first: pool - second - 2 * semi, second, semi };
}
