export const USER_ROLES = ["ADMIN", "STAFF", "DIRECTOR"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export interface AuthSession {
  userId: string;
  role: UserRole;
  name: string;
  email: string;
  expiresAt: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}
