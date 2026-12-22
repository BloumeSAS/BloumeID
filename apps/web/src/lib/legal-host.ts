/**
 * BloumeID est open source : les documents légaux de Bloume SAS ne doivent apparaître
 * que sur son instance, jamais sur une installation auto-hébergée par un tiers.
 */
export const BLOUME_INSTANCE_HOST = "id.bloume.fr";

export function isBloumeInstance(host: string | null | undefined): boolean {
  const first = host?.split(",")[0]?.trim().toLowerCase() ?? "";
  return first.replace(/:\d+$/, "") === BLOUME_INSTANCE_HOST;
}
