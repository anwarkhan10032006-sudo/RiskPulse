export type UserRole = "Admin" | "Investigator" | "Analyst";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department?: string;
  avatarInitials: string;
}

export interface AuthSessionState {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}
