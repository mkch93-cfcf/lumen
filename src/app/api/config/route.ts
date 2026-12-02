import { connection } from "next/server";
import { atlascloudMockEnabled, atlascloudModel, atlascloudServerKeyConfigured } from "@/lib/atlascloud/env";
import { resolveAtlasCloudTimeoutMs } from "@/lib/atlascloud/timeout";
import { imageModel, mockEnabled, requireUserKey, serverKeyConfigured, textModel } from "@/lib/gemini/env";

export async function GET() {
  await connection();
  return Response.json({
    requireUserKey: requireUserKey(),
    serverKeyAvailable: serverKeyConfigured(),
    serverAtlasKeyAvailable: atlascloudServerKeyConfigured(),
    mock: mockEnabled(),
    atlasMock: atlascloudMockEnabled(),
    textModel: textModel(),
    imageModel: imageModel(),
    atlasModel: atlascloudModel(),
    atlasTimeoutMs: resolveAtlasCloudTimeoutMs(process.env.ATLASCLOUD_TIMEOUT_MS),
  });
}
