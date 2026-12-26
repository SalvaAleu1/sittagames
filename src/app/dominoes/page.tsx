import type { Metadata } from "next";
import { GameHub } from "@/components/GameHub";
export const metadata: Metadata = { title: "Dominoes" };
export default () => <GameHub game="dominoes" />;
