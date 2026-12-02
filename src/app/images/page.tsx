import type { Metadata } from "next";
import { ImageGenerator } from "@/components/image-generator";

export const metadata: Metadata = {
  title: "Images",
};

export default function ImagesPage() {
  return <ImageGenerator />;
}
