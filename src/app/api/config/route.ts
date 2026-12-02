import { connection } from "next/server";
import { imageModel, mockEnabled, requireUserKey, serverKeyConfigured, textModel } from "@/lib/gemini/env";

export async function GET() {
  await connection();
  return Response.json({
    requireUserKey: requireUserKey(),
    serverKeyAvailable: serverKeyConfigured(),
    mock: mockEnabled(),
    textModel: textModel(),
    imageModel: imageModel(),
  });
}
