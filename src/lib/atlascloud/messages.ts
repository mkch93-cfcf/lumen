import type { KeyMessages } from "../key-decision";

/** AtlasCloud-flavoured copy for the shared key decision. */
export const ATLASCLOUD_KEY_MESSAGES: Partial<KeyMessages> = {
  missing_key:
    "No AtlasCloud API key is available. Add your own key in Settings, or set ATLASCLOUD_API_KEY on the server.",
  user_key_required:
    "This deployment requires your own AtlasCloud API key. Add it in Settings. It stays in this browser and is not saved on the server.",
  invalid_user_key:
    "That doesn't look like a usable AtlasCloud API key. Paste the key from the AtlasCloud console, with no spaces.",
};
