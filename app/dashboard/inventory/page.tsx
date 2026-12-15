import { createClient } from "@/lib/supabase/server";
import { getAuthUser } from "@/lib/auth";
import InventoryClient from "./InventoryClient";

export const dynamic = "force-dynamic";

export default async function InventoryPage() {
  const supabase = await createClient();

  // Redirects to /login itself; shared with the layout's check.
  const userPromise = getAuthUser();
  const itemsPromise = supabase
    .from("inventory_items")
    .select("*")
    .order("name", { ascending: true });

  const logsPromise = supabase
    .from("inventory_logs")
    .select(`
      *,
      inventory_items(name, unit),
      jobs(customer_name)
    `)
    .order("created_at", { ascending: false })
    .limit(20);

  const [, itemsRes, logsRes] = await Promise.all([
    userPromise,
    itemsPromise,
    logsPromise
  ]);

  const initialItems = itemsRes.data || [];
  const initialLogs = logsRes.data || [];

  return (
    <InventoryClient
      initialItems={initialItems || []}
      initialLogs={initialLogs || []}
    />
  );
}
