export const MESSAGES = {
  missing_key:
    "No Gemini API key is available. Add your own key in Settings, or set GEMINI_API_KEY on the server.",
  user_key_required:
    "This deployment requires your own Gemini API key. Add it in Settings. It stays in this browser and is not saved on the server.",
  invalid_user_key:
    "That doesn't look like a usable API key. Paste the key from Google AI Studio, with no spaces.",
  invalid_key:
    "Gemini rejected the API key. Check it in Google AI Studio and try again.",
  quota:
    "Gemini rate limit or quota was reached. Wait a moment, or use a key that still has quota.",
  safety:
    "Gemini blocked this request under its safety policies. Try rephrasing the prompt.",
  bad_request: "Gemini couldn't accept that request. Check the prompt and try again.",
  upstream: "Gemini returned an unexpected error. Try again in a moment.",
  empty: "The model finished without an image. Try a more specific prompt.",
} as const;
