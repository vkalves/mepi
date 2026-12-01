import { useEffect, useState } from "react";
import { AdminAuthView } from "../admin/AdminAuthView";
import { fetchAdminSession } from "../admin/adminClient";
import { AdminDashboardView } from "../admin/AdminDashboardView";
import type { AdminUser, StorageMode } from "../admin/types";

export default function Admin() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [goal, setGoal] = useState<number>(260000);
  const [storageMode, setStorageMode] = useState<StorageMode>("local_file");

  useEffect(() => {
    document.title = user
      ? "Painel Admin — mepriv"
      : "Acesso Administrativo — mepriv";
  }, [user]);

  useEffect(() => {
    let active = true;
    fetchAdminSession()
      .then((session) => {
        if (!active) return;
        setUser(session.user);
        setGoal(session.goal);
        setStorageMode(session.mode);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#F5F8FC] px-6 text-ink">
        <div className="flex flex-col items-center gap-3.5 text-center">
          <img
            src="/brand/logo-mepriv.png"
            alt="mepriv"
            className="h-10 w-auto"
          />
          <div className="h-1.5 w-36 overflow-hidden rounded-full bg-brand-100">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-brand-500" />
          </div>
          <p className="text-xs font-medium text-ink/55">
            Carregando painel administrativo…
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AdminAuthView
        onAuthenticated={(payload) => {
          setUser(payload.user);
          setGoal(payload.goal);
          setStorageMode(payload.mode);
        }}
      />
    );
  }

  return (
    <AdminDashboardView
      user={user}
      initialGoal={goal}
      storageMode={storageMode}
      onLoggedOut={() => setUser(null)}
    />
  );
}
