import type { Metadata } from "next";
import { ChatPanel } from "@/components/chat-panel";

export const metadata: Metadata = {
  title: "Chat",
};

export default function HomePage() {
  return <ChatPanel />;
}
