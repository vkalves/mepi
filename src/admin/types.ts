export type AccountRole = "super_admin" | "member";
export type AccountStatus = "pending" | "approved" | "blocked";
export type StorageMode = "supabase" | "local_file" | "browser_fallback";

export interface AdminUser {
  id: string;
  username: string;
  role: AccountRole;
  status: AccountStatus;
  createdAt: string;
  approvedAt: string | null;
  lastLoginAt: string | null;
}

export type AdminViewKey = "overview" | "pages" | "tracking" | "approvals";
