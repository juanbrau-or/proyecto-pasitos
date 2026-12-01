import { describe, expect, it } from "vitest";
import { can, isRole, navItems, permissionForPath, rolePermissions, type Permission } from "@/lib/rbac";

const allPermissions = [...new Set(Object.values(rolePermissions).flat())] as Permission[];

const adminOnly: Permission[] = [
  "SIGN_CERTIFICATE",
  "REJECT_CERTIFICATE",
  "REVOKE_CERTIFICATE",
  "DELETE_CERTIFICATE",
  "RENAME_FOLDER",
  "MOVE_FOLDER",
  "DELETE_FOLDER",
  "VIEW_AUDIT",
  "MANAGE_USERS",
];

describe("can", () => {
  it("denies everything without a role", () => {
    expect(can(null, "VERIFY_CERTIFICATE")).toBe(false);
    expect(can(undefined, "LOGIN")).toBe(false);
  });

  it("grants ADMIN every permission", () => {
    for (const permission of allPermissions) {
      expect(can("ADMIN", permission)).toBe(true);
    }
  });

  it("reserves signing, auditing and user management for ADMIN", () => {
    for (const permission of adminOnly) {
      expect(can("STAFF", permission)).toBe(false);
      expect(can("LECTOR", permission)).toBe(false);
      expect(can("PUBLICO", permission)).toBe(false);
    }
  });

  it("lets STAFF operate certificates and secure files without signing", () => {
    expect(can("STAFF", "ISSUE_CERTIFICATE")).toBe(true);
    expect(can("STAFF", "ISSUE_CERTIFICATE_BATCH")).toBe(true);
    expect(can("STAFF", "UPLOAD_FILE")).toBe(true);
    expect(can("STAFF", "PREVIEW_FILE")).toBe(true);
    expect(can("STAFF", "DOWNLOAD_FILE")).toBe(true);
    expect(can("STAFF", "SIGN_CERTIFICATE")).toBe(false);
  });

  it("keeps LECTOR read-only and without access to decrypted content", () => {
    for (const permission of ["VIEW_DASHBOARD", "VIEW_CERTIFICATES", "VIEW_ANALYTICS", "VIEW_FILE_METADATA"] as Permission[]) {
      expect(can("LECTOR", permission)).toBe(true);
    }
    for (const permission of [
      "ISSUE_CERTIFICATE",
      "ISSUE_CERTIFICATE_BATCH",
      "CREATE_FOLDER",
      "UPLOAD_FILE",
      "MOVE_SECURE_FILE",
      "PREVIEW_FILE",
      "DOWNLOAD_FILE",
      "DELETE_SECURE_FILE",
    ] as Permission[]) {
      expect(can("LECTOR", permission)).toBe(false);
    }
  });

  it("limits the public role to certificate verification", () => {
    expect([...rolePermissions.PUBLICO].sort()).toEqual(["DOWNLOAD_CERTIFICATE_PDF", "VERIFY_CERTIFICATE"]);
    expect(can("PUBLICO", "LOGIN")).toBe(false);
    expect(can("PUBLICO", "VIEW_DASHBOARD")).toBe(false);
  });
});

describe("permissionForPath", () => {
  it("maps dashboard routes to their required permission", () => {
    expect(permissionForPath("/dashboard")).toBe("VIEW_SUMMARY");
    expect(permissionForPath("/dashboard/certificates")).toBe("VIEW_CERTIFICATES");
    expect(permissionForPath("/dashboard/files/folder_general")).toBe("VIEW_FILE_METADATA");
    expect(permissionForPath("/dashboard/analytics")).toBe("VIEW_ANALYTICS");
    expect(permissionForPath("/dashboard/audit")).toBe("VIEW_AUDIT");
    expect(permissionForPath("/dashboard/users")).toBe("MANAGE_USERS");
  });

  it("returns null for public routes", () => {
    expect(permissionForPath("/verify")).toBeNull();
    expect(permissionForPath("/aviso-de-privacidad")).toBeNull();
  });

  it("agrees with the navigation items, so UI and middleware share one source", () => {
    for (const item of navItems) {
      expect(permissionForPath(item.href)).toBe(item.permission);
    }
  });
});

describe("isRole", () => {
  it("accepts only known roles", () => {
    expect(isRole("ADMIN")).toBe(true);
    expect(isRole("LECTOR")).toBe(true);
    expect(isRole("admin")).toBe(false);
    expect(isRole("ROOT")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});
