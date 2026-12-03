export const normalizeAlias = (value: string) => value.normalize("NFKC").trim().replace(/\s+/g, " ").toUpperCase();
