import { Suspense } from "react";
import { cookies } from "next/headers";
import { Dashboard } from "@/components/admin/dashboard/Dashboard";
import { Flood } from "@/components/admin/Flood";
import { PageBones } from "@/components/admin/kit/Bones";
import { WELCOME_COOKIE } from "@/components/admin/welcome";
import { requireAdminPage } from "@/lib/admin-page";
import { loadDashboard } from "@/lib/dashboard";

export const dynamic = "force-dynamic";

// No loading.tsx here: it would also stand above every other admin page. The shell and these shapes
// go out first, so the first page after the login has something to show while it loads.
export default async function AdminDashboardPage() {
  await requireAdminPage();

  const welcome = (await cookies()).has(WELCOME_COOKIE);
  return (
    <Suspense
      fallback={
        <>
          {welcome ? <Flood /> : null}
          <PageBones
            title="Dashboard"
            text="What needs you, and what is on your site."
            shape="dashboard"
          />
        </>
      }
    >
      <LoadedDashboard welcome={welcome} />
    </Suspense>
  );
}

const stopwatch = () => {
  const from = performance.now();
  return () => performance.now() - from;
};

async function LoadedDashboard({ welcome }: { welcome: boolean }) {
  const passed = stopwatch();
  const data = await loadDashboard();
  // The liquid stood over the shapes, so it has to run off the page.
  const slow = passed() > 400;

  return (
    <>
      {welcome && slow ? <Flood off /> : null}
      <Dashboard data={data} />
    </>
  );
}
