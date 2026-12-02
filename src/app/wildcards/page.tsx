import type { Metadata } from "next";
import { WildcardManager } from "@/components/wildcard-manager";

export const metadata: Metadata = { title: "Wildcards" };

export default function WildcardsPage() {
  return <WildcardManager />;
}
