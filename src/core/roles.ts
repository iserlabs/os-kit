import type { RoleDef } from "../settings/types";

/**
 * Who may do what, decided in one place (the PLFA lib/roles.ts pattern): the rail, every screen
 * and every action ask this one object, so a role is never decided twice. An unknown person may
 * do nothing. Everyone sees a new feature from day one unless it touches money or logins
 * (Jake, 6 December 2026).
 */
export type Act = "read" | "write" | "approve" | "money" | "logins";

export function defineRoles(list: RoleDef[]) {
  const byId = new Map(list.map((r) => [r.id, r]));
  const role = (id: string | null | undefined): RoleDef | null => (id ? (byId.get(id) ?? null) : null);
  return {
    list: () => [...list],
    role,
    can(id: string | null | undefined, act: Act): boolean {
      const r = role(id);
      if (!r) return false;
      switch (act) {
        case "read":
          return true;
        case "write":
          return r.writes;
        case "approve":
          return r.approves;
        case "money":
          return r.money;
        case "logins":
          return r.logins;
      }
    },
    /** Whether this person sees a feature at all. */
    sees(id: string | null | undefined, feature: { touches?: readonly ("money" | "logins")[] }): boolean {
      const r = role(id);
      if (!r) return false;
      return (feature.touches ?? []).every((t) => (t === "money" ? r.money : r.logins));
    },
    displayName: (id: string | null | undefined) => role(id)?.name ?? (id?.trim() ? id : "the house"),
  };
}
export type Roles = ReturnType<typeof defineRoles>;
