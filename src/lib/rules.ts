/** Numbers shared by server and screens. */
export const STAKE_MIN = 10;
export const STAKE_MAX = 100000;
export const STAKE_IDEAS = [50, 200, 500, 1000] as const;
export const FEE_PERCENT = 10;
export const WELCOME_POINTS = 1000;
export const DAILY_POINTS = 200;
export const TURN_SECONDS = 20;
export const FIRST_TURN_SECONDS = 30;
export const TOURNAMENT_FIRST_TURN_SECONDS = 90;
export const MAX_MISSED = 3;
/** Rounds in 24 hours between the same two players that count for rating and leaderboards. */
export const RATED_PER_PAIR = 5;
export const MIN_GAMES_FOR_BOARD = 5;
export const SCHEDULE_DAYS = 14;
export const COUNTDOWN_SECONDS = 10;
export const MAX_HOSTED = 3;
export const MAX_JOINED = 5;
export type Game = "ludo" | "dominoes";
export const feeFor = (stake: number, players = 2) => Math.floor((stake * players * FEE_PERCENT) / 100);
export const prizeFor = (stake: number, players: number) => stake * players - feeFor(stake, players);
/** Cash rules. Amounts are whole South Sudanese pounds. */
export type Currency = "points" | "TEST" | "SSP";
export type Cash = "TEST" | "SSP";
export const WITHDRAW_FEE_PERCENT = 10;
export const withdrawFee = (amount: number) => Math.floor((amount * WITHDRAW_FEE_PERCENT) / 100);
export const DEPOSIT_CODE_HOURS = 48;
export const WITHDRAW_CODE_DAYS = 7;
export const ID_TYPES = ["National ID", "Passport", "Driving licence", "Voter or student card"] as const;
