/** Keep the provider code available while disabling it for the HTS installation. */
export function isAiDisabled(): boolean {
  return process.env.HTS_DISABLE_AI === 'true' || process.env.HTS_PRIVATE_PREVIEW === 'true'
}
