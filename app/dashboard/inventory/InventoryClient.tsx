"use client";

import { useState, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/components/ui/cn";

export type InventoryItem = {
  id: string;
  name: string;
  unit: string;
  stock_quantity: number;
  description?: string;
  unit_cost?: number;
  unit_price?: number;
  min_stock_level?: number;
  category?: string;
};

const CATEGORIES = ["General", "Spare Parts", "Consumables", "Tools", "Gas / Refrigerant"];

const money = (n: number) => "$" + n.toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const isLow = (item: InventoryItem) => item.stock_quantity <= (item.min_stock_level || 5);

// ─── Add / edit an item ─────────────────────────────────────────────────────
function ItemModal({
  item,
  onClose,
  onSaved,
}: {
  item: InventoryItem | null;
  onClose: () => void;
  onSaved: (item: InventoryItem) => void;
}) {
  const isNew = !item;
  const [name, setName] = useState(item?.name || "");
  const [unit, setUnit] = useState(item?.unit || "pcs");
  const [description, setDescription] = useState(item?.description || "");
  const [category, setCategory] = useState(item?.category || "General");
  const [unitCost, setUnitCost] = useState(item?.unit_cost?.toString() || "0");
  const [unitPrice, setUnitPrice] = useState(item?.unit_price?.toString() || "0");
  const [minStock, setMinStock] = useState(item?.min_stock_level?.toString() || "5");
  const [stockQuantity, setStockQuantity] = useState(item?.stock_quantity?.toString() || "0");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const diff = parseInt(stockQuantity || "0") - (item?.stock_quantity || 0);
  const showReason = !isNew;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const qty = parseInt(stockQuantity);
    const cost = parseFloat(unitCost);
    const price = parseFloat(unitPrice);
    const minLev = parseInt(minStock);

    if (isNaN(qty) || qty < 0) {
      setError("Stock must be 0 or more.");
      setLoading(false);
      return;
    }
    if (showReason && diff !== 0 && !reason) {
      setError("Please say why the stock changed.");
      setLoading(false);
      return;
    }

    const supabase = createClient();
    const payload = { name, unit, stock_quantity: qty, description, category, unit_cost: cost, unit_price: price, min_stock_level: minLev };

    if (isNew) {
      const { data, error } = await supabase.from("inventory_items").insert([payload]).select().single();
      if (error) {
        setError(error.message);
      } else {
        await supabase.from("inventory_logs").insert([{ item_id: data.id, change_amount: qty, reason: "Initial Stock / New Item" }]);
        onSaved({ ...data });
      }
    } else {
      const { data, error } = await supabase.from("inventory_items").update(payload).eq("id", item.id).select().single();
      if (error) {
        setError(error.message);
      } else {
        if (diff !== 0) {
          await supabase.from("inventory_logs").insert([{ item_id: item.id, change_amount: diff, reason }]);
        }
        onSaved({ ...data });
      }
    }
    setLoading(false);
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={isNew ? "Add an item" : `Edit ${item.name}`}
      description={isNew ? "Anything you keep in stock and use on jobs." : "Changing the stock count asks for a reason, so the ledger stays honest."}
      footer={
        <>
          <Button onClick={onClose} disabled={loading}>Cancel</Button>
          <Button type="submit" form="item-form" variant="primary" loading={loading}>{isNew ? "Add item" : "Save changes"}</Button>
        </>
      }
    >
      <form id="item-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        {error && <div role="alert" className="rounded-xl border border-bad/25 bg-bad-soft px-4 py-3 text-[13px] text-bad">{error}</div>}
        <div className="grid grid-cols-[1fr_180px] gap-3">
          <Field label="Name" required htmlFor="inv-name">
            <Input id="inv-name" required autoFocus placeholder='e.g. Copper pipe (3/8")' value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Category" htmlFor="inv-category">
            <Select id="inv-category" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Description" htmlFor="inv-desc">
          <Textarea id="inv-desc" rows={2} placeholder="Optional" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Cost to us ($)" htmlFor="inv-cost">
            <Input id="inv-cost" type="number" step="0.01" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} />
          </Field>
          <Field label="Price to customer ($)" htmlFor="inv-price">
            <Input id="inv-price" type="number" step="0.01" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} />
          </Field>
          <Field label="Unit" required htmlFor="inv-unit">
            <Input id="inv-unit" required placeholder="pcs, metres…" value={unit} onChange={(e) => setUnit(e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="In stock" required htmlFor="inv-qty">
            <Input id="inv-qty" type="number" min="0" required value={stockQuantity} onChange={(e) => setStockQuantity(e.target.value)} />
          </Field>
          <Field label="Warn me below" htmlFor="inv-min" hint="Shows as running low at or under this.">
            <Input id="inv-min" type="number" min="0" value={minStock} onChange={(e) => setMinStock(e.target.value)} />
          </Field>
        </div>
        {showReason && diff !== 0 && (
          <Field label={`Why ${diff > 0 ? `+${diff}` : diff}?`} required htmlFor="inv-reason">
            <Select id="inv-reason" required value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">Choose a reason…</option>
              {diff > 0 ? (
                <>
                  <option value="Restock / Purchase">Restock / purchase</option>
                  <option value="Inventory Correction (Found)">Correction: found more</option>
                  <option value="Returned Item">Returned item</option>
                </>
              ) : (
                <>
                  <option value="Damaged Item">Damaged</option>
                  <option value="Inventory Correction (Lost)">Correction: missing</option>
                  <option value="Used Internally">Used internally</option>
                </>
              )}
              <option value="Other Adjustment">Other</option>
            </Select>
          </Field>
        )}
      </form>
    </Modal>
  );
}

// ─── Page ───────────────────────────────────────────────────────────────────
export default function InventoryClient({
  initialItems,
  initialLogs,
}: {
  initialItems: InventoryItem[];
  initialLogs: any[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [items, setItems] = useState<InventoryItem[]>(initialItems);
  const [modalItem, setModalItem] = useState<InventoryItem | null | undefined>(undefined);
  const [filterCategory, setFilterCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [lowOnly, setLowOnly] = useState(false);

  const handleSaved = useCallback((savedItem: InventoryItem) => {
    setItems((prev) =>
      prev.some((i) => i.id === savedItem.id)
        ? prev.map((i) => (i.id === savedItem.id ? savedItem : i))
        : [...prev, savedItem].sort((a, b) => a.name.localeCompare(b.name))
    );
    setModalItem(undefined);
    toast.success(`Saved ${savedItem.name}.`);
    router.refresh(); // the stock ledger comes from the server
  }, [router, toast]);

  const filteredItems = useMemo(
    () =>
      items.filter(
        (item) =>
          (filterCategory === "All" || item.category === filterCategory) &&
          item.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
          (!lowOnly || isLow(item))
      ),
    [items, filterCategory, searchQuery, lowOnly]
  );

  const lowStockItems = useMemo(() => items.filter(isLow), [items]);
  const totalValue = useMemo(() => items.reduce((sum, i) => sum + Number(i.stock_quantity) * Number(i.unit_cost || 0), 0), [items]);
  const potentialRevenue = useMemo(() => items.reduce((sum, i) => sum + Number(i.stock_quantity) * Number(i.unit_price || 0), 0), [items]);

  const stats = [
    { label: "Stock value (cost)", value: money(totalValue) },
    { label: "Worth at selling price", value: money(potentialRevenue), tone: "text-good" },
    { label: "Items", value: String(items.length) },
  ];

  return (
    <div className="page-fade-in flex flex-col gap-5 px-7 py-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Inventory</h1>
          <p className="mt-0.5 text-[13px] text-ink-muted">
            {items.length} items ·{" "}
            {lowStockItems.length === 0 ? "nothing running low" : `${lowStockItems.length} running low`}
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() => setModalItem(null)}
          icon={<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>}
        >
          Add item
        </Button>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="px-4 py-3.5">
            <p className="text-xs text-ink-muted">{s.label}</p>
            <p className={cn("mt-1 text-xl font-semibold text-ink tabular-nums", s.tone)}>{s.value}</p>
          </Card>
        ))}
        <button
          type="button"
          onClick={() => setLowOnly(!lowOnly)}
          aria-pressed={lowOnly}
          className={cn(
            "rounded-[var(--radius-card)] border px-4 py-3.5 text-left shadow-card transition-colors",
            lowStockItems.length ? "border-warn/30 bg-warn-soft" : "border-good/25 bg-good-soft",
            lowOnly && "ring-3 ring-warn/30"
          )}
        >
          <p className={cn("text-xs", lowStockItems.length ? "text-warn" : "text-good")}>
            {lowStockItems.length ? (lowOnly ? "Showing only these" : "Running low (show)") : "Stock levels"}
          </p>
          <p className={cn("mt-1 text-xl font-semibold", lowStockItems.length ? "text-warn" : "text-good")}>
            {lowStockItems.length ? lowStockItems.length : "All good"}
          </p>
        </button>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
            <Input
              aria-label="Search items"
              placeholder="Search items…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 max-w-xs"
            />
            <Select aria-label="Category" value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} className="h-9 w-auto">
              <option value="All">All categories</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
            {lowOnly && (
              <Button size="sm" variant="ghost" onClick={() => setLowOnly(false)} className="text-brand">Show all items</Button>
            )}
          </div>

          {filteredItems.length === 0 ? (
            <EmptyState title={items.length ? "No items match" : "No items yet"} action={!items.length && <Button variant="primary" onClick={() => setModalItem(null)}>Add your first item</Button>}>
              {items.length ? "Try another search or category." : "Add the parts and materials you keep in stock."}
            </EmptyState>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead className="bg-canvas/70">
                <tr className="text-xs text-ink-muted">
                  <th className="px-4 py-2.5 font-medium">Item</th>
                  <th className="px-4 py-2.5 font-medium">Category</th>
                  <th className="px-4 py-2.5 text-right font-medium">Price</th>
                  <th className="px-4 py-2.5 text-right font-medium">In stock</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => (
                  <tr
                    key={item.id}
                    tabIndex={0}
                    onClick={() => setModalItem(item)}
                    onKeyDown={(e) => e.key === "Enter" && setModalItem(item)}
                    className="cursor-pointer border-t border-line/70 hover:bg-canvas/60 focus-visible:bg-canvas/60 focus-visible:outline-none"
                  >
                    <td className="px-4 py-3">
                      <p className="text-sm font-medium text-ink">{item.name}</p>
                      {item.description && <p className="mt-0.5 max-w-md truncate text-xs text-ink-muted">{item.description}</p>}
                    </td>
                    <td className="px-4 py-3"><Badge>{item.category || "General"}</Badge></td>
                    <td className="px-4 py-3 text-right text-sm text-ink-soft tabular-nums">
                      {money(Number(item.unit_price || 0))}<span className="text-ink-muted"> / {item.unit}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Badge tone={isLow(item) ? "warn" : "good"} title={isLow(item) ? `At or below ${item.min_stock_level || 5}` : undefined}>
                        {item.stock_quantity} {item.unit}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card className="flex max-h-[640px] flex-col overflow-hidden">
          <CardHeader title="Recent movements" subtitle="Stock in and out, newest first." />
          {initialLogs.length === 0 ? (
            <EmptyState compact title="No movements yet." />
          ) : (
            <ul className="scroll-quiet flex-1 divide-y divide-line/70 overflow-y-auto border-t border-line">
              {initialLogs.map((log) => {
                const added = log.change_amount > 0;
                return (
                  <li key={log.id} className="flex gap-3 px-5 py-3">
                    <span className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg text-sm font-semibold", added ? "bg-good-soft text-good" : "bg-bad-soft text-bad")}>
                      {added ? "+" : "−"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-sm font-medium text-ink">{log.inventory_items?.name}</p>
                        <p className={cn("shrink-0 text-xs font-semibold tabular-nums", added ? "text-good" : "text-bad")}>
                          {Math.abs(log.change_amount)} {log.inventory_items?.unit}
                        </p>
                      </div>
                      <p className="mt-0.5 text-xs text-ink-soft">
                        {log.reason}
                        {log.jobs?.customer_name ? <span className="text-ink-muted"> · {log.jobs.customer_name}</span> : null}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        {new Date(log.created_at).toLocaleString("en-SG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {modalItem !== undefined && <ItemModal item={modalItem} onClose={() => setModalItem(undefined)} onSaved={handleSaved} />}
    </div>
  );
}
