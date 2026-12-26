import type { Metadata } from "next";
export const metadata: Metadata = { title: "Counter", robots: { index: false } };
export default ({ children }: { children: React.ReactNode }) => children;
