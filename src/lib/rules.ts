/** Numbers shared by server and screens. */
export const STAKES = [50, 200, 1000] as const;
export const FEE_PERCENT = 10;
export const WELCOME_POINTS = 1000;
export const DAILY_POINTS = 200;
export const TURN_SECONDS = 20;
export const FIRST_TURN_SECONDS = 30;
export const TOURNAMENT_FIRST_TURN_SECONDS = 90;
export const MAX_MISSED = 3;
export const PAIR_LIMIT_PER_DAY = 5;
export const MIN_GAMES_FOR_BOARD = 5;
export const feeFor = (stake: number) => Math.floor((stake * 2 * FEE_PERCENT) / 100);
