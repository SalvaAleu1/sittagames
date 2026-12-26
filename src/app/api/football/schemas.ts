import { z } from "zod";
export const line = z.array(z.string().max(60)).max(11).optional();
export const form = z.enum(["4-3-3", "4-4-2", "3-5-2", "5-3-2"]).default("4-3-3");
export const team = z.string().max(60);
export const half = z.number().int().min(1).max(6);
export const score = z.tuple([z.number().int().min(0).max(40), z.number().int().min(0).max(40)]);
export const stake = z.number().int("Use a whole number.").min(0).max(1000000000).default(0);
export const currency = z.enum(["points", "TEST", "SSP"]).default("points");
