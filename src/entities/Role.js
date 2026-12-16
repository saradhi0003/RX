/**
 * Role entity — access levels.
 *
 * There is no `roles` table. The model is:
 *   - a user's level is the text column `user_profiles.role`, which Postgres
 *     restricts to ASSIGNABLE_ROLES (CHECK user_profiles_role_check);
 *   - what each level may do is the JSON array in
 *     `app_settings` key `roles_definitions` ([{ name, description, permissions }]),
 *     which is what `appCache.getUserCached` reads to build `can()`. Writes are
 *     admin-only by RLS (ws_admin_write).
 *
 * This used to read `user_profiles` and call each person a "role", so the
 * Access Control page listed users as roles and every save wrote
 * `permissions` / `role_id` to columns that don't exist.
 *
 * A role's id is its name, which is also what `user_profiles.role` stores.
 */
import { supabase } from "@/lib/supabase";

export const ROLES_KEY = "roles_definitions";
/** The only values user_profiles.role accepts. Adding one needs a migration. */
export const ASSIGNABLE_ROLES = ["admin", "recruiter", "accounts"];

/** @param {any} def */
function toRole(def) {
  const name = String(def?.name ?? "");
  return {
    id: name,
    name,
    description: def?.description || "",
    permissions: def?.permissions || {},
  };
}

/** Stored definitions + any built-in level that has none yet, built-ins first. */
function withBuiltIns(defs) {
  const stored = Array.isArray(defs) ? defs.filter((d) => d?.name) : [];
  const byName = new Map(stored.map((d) => [d.name, d]));
  const builtIns = ASSIGNABLE_ROLES.map((n) => byName.get(n) || { name: n, permissions: {} });
  const custom = stored.filter((d) => !ASSIGNABLE_ROLES.includes(d.name));
  return [...builtIns, ...custom].map(toRole);
}

async function readRow() {
  const { data, error } = await supabase
    .from("app_settings")
    .select("id, value")
    .eq("key", ROLES_KEY)
    .maybeSingle();
  if (error) throw error;
  return data; // null when nothing has been saved yet
}

async function writeDefs(row, roles) {
  const value = roles.map((r) => ({ name: r.name, description: r.description, permissions: r.permissions }));
  if (row?.id) {
    const { error } = await supabase.from("app_settings").update({ value }).eq("id", row.id);
    if (error) throw error;
    return;
  }
  // First save: the row needs the caller's workspace.
  const { data: auth } = await supabase.auth.getUser();
  const { data: me, error: meErr } = await supabase
    .from("user_profiles")
    .select("workspace_id")
    .eq("id", auth?.user?.id)
    .single();
  if (meErr) throw meErr;
  const { error } = await supabase
    .from("app_settings")
    .insert({ key: ROLES_KEY, value, workspace_id: me.workspace_id });
  if (error) throw error;
}

export const Role = {
  async list() {
    return withBuiltIns((await readRow())?.value);
  },

  async filter(conditions = {}) {
    const all = await Role.list();
    return all.filter((r) => Object.entries(conditions).every(([k, v]) => r[k] === v));
  },

  /** Edit what a level may do. The name is its identity and is not renamable. */
  async update(id, fields) {
    const row = await readRow();
    const roles = withBuiltIns(row?.value);
    const i = roles.findIndex((r) => r.id === id);
    if (i < 0) throw new Error(`Unknown access level "${id}".`);
    const next = {
      ...roles[i],
      ...(fields.description !== undefined ? { description: fields.description } : {}),
      ...(fields.permissions !== undefined ? { permissions: fields.permissions } : {}),
    };
    roles[i] = next;
    await writeDefs(row, roles);
    return next;
  },

  /**
   * A new level could be saved here but never assigned: user_profiles.role only
   * accepts the three built-ins. Refuse clearly rather than store a role nobody
   * can hold. (Lifting this is a migration — see docs.)
   */
  async create() {
    throw new Error(
      "Custom access levels aren't available yet. Users can be Admin, Recruiter or Accounts; edit one of those instead."
    );
  },
};
