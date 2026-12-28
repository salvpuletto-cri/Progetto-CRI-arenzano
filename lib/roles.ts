// Ruoli equipaggio Turni 118.
// I valori possono arrivare dal database o dai metadati di registrazione:
// un ruolo sconosciuto/legacy non deve mai far crashare l'app.
export const ROLES = ["Autista", "Capo equipaggio", "Soccorritore", "Soccorritore 2"] as const;
export type Role = (typeof ROLES)[number];

export const DEFAULT_ROLE: Role = "Soccorritore";

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value.trim());
}

/** Ruolo valido da usare in select/iscrizioni; fallback sicuro se legacy. */
export function normalizeRole(value: unknown): Role {
  return isRole(value) ? (value.trim() as Role) : DEFAULT_ROLE;
}

/** Etichetta da mostrare: conserva un ruolo legacy leggibile, mai vuoto. */
export function roleLabel(value: unknown): string {
  if (typeof value === "string" && value.trim()) return value.trim();
  return DEFAULT_ROLE;
}
