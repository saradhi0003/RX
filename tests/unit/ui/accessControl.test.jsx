// Access Control used to destructure `user` from usePermissions(), which only
// provides `me`, so every built-in admin was told "no permission".
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

const perms = { me: null, role: null, isAdmin: false };
vi.mock("@/components/common/PermissionsContext", () => ({
  usePermissions: () => perms,
}));
vi.mock("@/entities/User", () => ({ User: { list: vi.fn().mockResolvedValue([]) } }));
vi.mock("@/entities/Role", () => ({ Role: {} }));
vi.mock("@/entities/AuditLog", () => ({ AuditLog: { list: vi.fn().mockResolvedValue([]) } }));
vi.mock("@/components/utils/rolesCache", () => ({
  getRolesCached: vi.fn().mockResolvedValue([]),
  invalidateRolesCache: vi.fn(),
}));

import AccessControl from "@/pages/AccessControl";

const DENIED = /don't have permission/i;

describe("AccessControl admin gate", () => {
  beforeEach(() => Object.assign(perms, { me: null, role: null, isAdmin: false }));

  it("shows a loading state, not a denial, before the profile loads", () => {
    render(<AccessControl />);
    expect(screen.queryByText(DENIED)).not.toBeInTheDocument();
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
  });

  it("lets an admin in", () => {
    Object.assign(perms, { me: { id: "u1", role: "admin" }, isAdmin: true });
    render(<AccessControl />);
    expect(screen.queryByText(DENIED)).not.toBeInTheDocument();
  });

  it("denies a signed-in non-admin", () => {
    Object.assign(perms, { me: { id: "u2", role: "user" }, isAdmin: false });
    render(<AccessControl />);
    expect(screen.getByText(DENIED)).toBeInTheDocument();
  });
});
