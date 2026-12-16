// Roles live in app_settings.roles_definitions, and a user's level is
// user_profiles.role. The old entity listed user_profiles rows as "roles".
import { describe, it, expect, vi, beforeEach } from "vitest";

const state = { row: null, updates: [], inserts: [], tables: [] };

vi.mock("@/lib/supabase", () => {
  const from = (table) => {
    state.tables.push(table);
    const q = {
      select: () => q,
      eq: () => q,
      maybeSingle: async () => ({ data: state.row, error: null }),
      single: async () => ({ data: { workspace_id: "ws-1" }, error: null }),
      update: (v) => { state.updates.push({ table, v }); return { eq: async () => ({ error: null }) }; },
      insert: async (v) => { state.inserts.push({ table, v }); return { error: null }; },
    };
    return q;
  };
  return { supabase: { from, auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) } } };
});

import { Role, ASSIGNABLE_ROLES } from "@/entities/Role";

beforeEach(() => Object.assign(state, { row: null, updates: [], inserts: [], tables: [] }));

describe("Role entity", () => {
  it("always offers the three levels the database accepts, id = name", async () => {
    const roles = await Role.list();
    expect(roles.map((r) => r.id)).toEqual(["admin", "recruiter", "accounts"]);
    expect(roles.every((r) => r.id === r.name)).toBe(true);
    expect(ASSIGNABLE_ROLES).toEqual(["admin", "recruiter", "accounts"]);
  });

  it("reads saved permissions and never lists user_profiles as roles", async () => {
    state.row = { id: "s1", value: [{ name: "recruiter", permissions: { Candidate: { view: true } } }] };
    const rec = (await Role.list()).find((r) => r.name === "recruiter");
    expect(rec.permissions.Candidate.view).toBe(true);
    expect(state.tables).not.toContain("user_profiles");
  });

  it("saves edited permissions back into the app_settings array only", async () => {
    state.row = { id: "s1", value: [{ name: "recruiter", permissions: {} }] };
    await Role.update("recruiter", { name: "ignored", permissions: { Job: { view: true } } });
    expect(state.updates).toHaveLength(1);
    const [{ table, v }] = state.updates;
    expect(table).toBe("app_settings");
    const saved = v.value.find((r) => r.name === "recruiter");
    expect(saved.permissions).toEqual({ Job: { view: true } });
    expect(v.value.map((r) => r.name)).toEqual(["admin", "recruiter", "accounts"]);
  });

  it("creates the settings row for the caller's workspace on first save", async () => {
    await Role.update("accounts", { permissions: { Invoice: { view: true } } });
    expect(state.inserts[0].v).toMatchObject({ key: "roles_definitions", workspace_id: "ws-1" });
  });

  it("rejects an unknown level and refuses to create a role nobody could hold", async () => {
    await expect(Role.update("nope", { permissions: {} })).rejects.toThrow(/Unknown access level/);
    await expect(Role.create({ name: "New Role" })).rejects.toThrow(/Custom access levels/);
  });
});
