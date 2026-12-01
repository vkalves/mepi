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

export type PeriodKey = "7d" | "30d" | "90d" | "year";
export type PlatformKey = "all" | "onlyfans" | "privacy" | "telegram";
export type DashboardViewKey =
  | "overview"
  | "platforms"
  | "creators"
  | "reports"
  | "goals"
  | "tracking"
  | "approvals";

export interface RevenueSummary {
  gross: number;
  net: number;
  subscriptions: number;
  ticket: number;
  trend: number;
  values: number[];
  labels: string[];
  platformLabel: string;
}
