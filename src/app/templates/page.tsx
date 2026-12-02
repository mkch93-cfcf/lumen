import type { Metadata } from "next";
import { TemplateStudio } from "@/components/template-studio";

export const metadata: Metadata = {
  title: "Templates",
};

export default function TemplatesPage() {
  return <TemplateStudio />;
}
