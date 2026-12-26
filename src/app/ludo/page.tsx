import type { Metadata } from "next";
import { GameHub } from "@/components/GameHub";
export const metadata: Metadata = { title: "Ludo" };
export default () => <GameHub game="ludo" />;
