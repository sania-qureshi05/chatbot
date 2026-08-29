import { useState, useMemo } from "react";
import {
  LayoutDashboard, Grid3x3, ShoppingCart, ListOrdered, ChefHat, UtensilsCrossed,
  Package, Truck, Receipt, Users, BarChart3, Settings, ScrollText, LogOut,
  Plus, Minus, Trash2, X, Search, AlertTriangle, ChevronLeft, ChevronRight, Lock, Zap
} from "lucide-react";

/* ------------------------------------------------------------------ tokens */
const BRAND = "#F5730C";
const STATUS = {
  AVAILABLE: { bg: "#DCFCE7", fg: "#166534", label: "Available" },
  OCCUPIED: { bg: "#FEE2E2", fg: "#991B1B", label: "Occupied" },
  RESERVED: { bg: "#DBEAFE", fg: "#1E40AF", label: "Reserved" },
  BILLING: { bg: "#FEF3C7", fg: "#92400E", label: "Billing" },
  NEW: { bg: "#E2E8F0", fg: "#334155", label: "New" },
  CONFIRMED: { bg: "#DBEAFE", fg: "#1E40AF", label: "Confirmed" },
  PREPARING: { bg: "#FEF3C7", fg: "#92400E", label: "Preparing" },
  READY: { bg: "#DCFCE7", fg: "#166534", label: "Ready" },
  SERVED: { bg: "#DCFCE7", fg: "#166534", label: "Served" },
  COMPLETED: { bg: "#E2E8F0", fg: "#475569", label: "Completed" },
  CANCELLED: { bg: "#FEE2E2", fg: "#991B1B", label: "Cancelled" },
  HELD: { bg: "#F3E8FF", fg: "#6B21A8", label: "Held" },
  PENDING: { bg: "#FEF3C7", fg: "#92400E", label: "Pending" },
  PARTIALLY_PAID: { bg: "#FEF3C7", fg: "#92400E", label: "Partially paid" },
  PAID: { bg: "#DCFCE7", fg: "#166534", label: "Paid" },
  REFUNDED: { bg: "#FEE2E2", fg: "#991B1B", label: "Refunded" },
};
const CHANNEL = {
  POS: null,
  ZOMATO: { bg: "#FEE2E2", fg: "#B91C1C", label: "Zomato" },
  SWIGGY: { bg: "#FFEDD5", fg: "#C2410C", label: "Swiggy" },
};
const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const uid = (p) => p + "_" + Math.random().toString(36).slice(2, 8);
const now = () => new Date();
const daysAgo = (d, h = 13) => { const x = new Date(); x.setDate(x.getDate() - d); x.setHours(h, 0, 0, 0); return x; };
const ago = (d) => { const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 1 ? "just now" : m < 60 ? m + "m" : Math.round(m / 60) + "h"; };

/* --------------------------------------------------------------- seed data */
const SEED = () => {
  const sections = [{ id: "s1", name: "Main Hall" }, { id: "s2", name: "Patio" }, { id: "s3", name: "Family Room" }];
  const tables = [
    ...[1, 2, 3, 4, 5, 6].map((n) => ({ id: "t" + n, sectionId: "s1", name: "T" + n, capacity: n % 3 === 0 ? 6 : 4, status: "AVAILABLE" })),
    ...[7, 8, 9].map((n) => ({ id: "t" + n, sectionId: "s2", name: "P" + (n - 6), capacity: 2, status: "AVAILABLE" })),
    ...[10, 11].map((n) => ({ id: "t" + n, sectionId: "s3", name: "F" + (n - 9), capacity: 8, status: "AVAILABLE" })),
  ];
  const categories = [{ id: "c1", name: "Starters" }, { id: "c2", name: "Mains" }, { id: "c3", name: "Breads & Rice" }, { id: "c4", name: "Drinks" }];
  const ingredients = [
    { id: "i1", name: "Paneer", unit: "g", currentStock: 4200, reorderThreshold: 2000, costPerUnit: 0.42 },
    { id: "i2", name: "Chicken", unit: "g", currentStock: 6500, reorderThreshold: 3000, costPerUnit: 0.28 },
    { id: "i3", name: "Basmati rice", unit: "g", currentStock: 12000, reorderThreshold: 5000, costPerUnit: 0.09 },
    { id: "i4", name: "Atta (flour)", unit: "g", currentStock: 3100, reorderThreshold: 4000, costPerUnit: 0.05 },
    { id: "i5", name: "Butter", unit: "g", currentStock: 900, reorderThreshold: 1000, costPerUnit: 0.55 },
    { id: "i6", name: "Onion", unit: "g", currentStock: 8000, reorderThreshold: 3000, costPerUnit: 0.04 },
    { id: "i7", name: "Tomato", unit: "g", currentStock: 5200, reorderThreshold: 3000, costPerUnit: 0.05 },
    { id: "i8", name: "Cream", unit: "ml", currentStock: 1400, reorderThreshold: 1000, costPerUnit: 0.30 },
    { id: "i9", name: "Cooking oil", unit: "ml", currentStock: 9000, reorderThreshold: 4000, costPerUnit: 0.14 },
    { id: "i10", name: "Coke (330ml)", unit: "pcs", currentStock: 36, reorderThreshold: 24, costPerUnit: 22 },
    { id: "i11", name: "Lime", unit: "pcs", currentStock: 40, reorderThreshold: 30, costPerUnit: 3 },
  ];
  const items = [
    { id: "m1", categoryId: "c1", name: "Paneer Tikka", basePrice: 260, isAvailable: true, variants: [], modifiers: [{ id: "mo1", name: "Extra chutney", priceDelta: 20 }], recipe: { i1: 150, i6: 40, i9: 15 } },
    { id: "m2", categoryId: "c1", name: "Chicken 65", basePrice: 290, isAvailable: true, variants: [], modifiers: [], recipe: { i2: 180, i9: 40 } },
    { id: "m3", categoryId: "c1", name: "Veg Spring Roll", basePrice: 180, isAvailable: true, variants: [], modifiers: [], recipe: { i6: 30, i9: 30 } },
    { id: "m4", categoryId: "c2", name: "Butter Chicken", basePrice: 380, isAvailable: true, variants: [{ id: "v1", name: "Half", priceDelta: 0 }, { id: "v2", name: "Full", priceDelta: 180 }], modifiers: [{ id: "mo2", name: "Extra gravy", priceDelta: 40 }], recipe: { i2: 220, i5: 40, i8: 60, i7: 120, i6: 60 } },
    { id: "m5", categoryId: "c2", name: "Paneer Butter Masala", basePrice: 320, isAvailable: true, variants: [{ id: "v3", name: "Half", priceDelta: 0 }, { id: "v4", name: "Full", priceDelta: 150 }], modifiers: [], recipe: { i1: 200, i5: 40, i8: 60, i7: 120, i6: 60 } },
    { id: "m6", categoryId: "c2", name: "Dal Tadka", basePrice: 220, isAvailable: true, variants: [], modifiers: [{ id: "mo3", name: "Extra tadka", priceDelta: 20 }], recipe: { i5: 20, i6: 40, i7: 60 } },
    { id: "m7", categoryId: "c2", name: "Chicken Biryani", basePrice: 340, isAvailable: true, variants: [], modifiers: [{ id: "mo4", name: "Extra raita", priceDelta: 30 }], recipe: { i2: 200, i3: 180, i6: 80, i9: 30 } },
    { id: "m8", categoryId: "c3", name: "Butter Naan", basePrice: 60, isAvailable: true, variants: [], modifiers: [], recipe: { i4: 90, i5: 10 } },
    { id: "m9", categoryId: "c3", name: "Tandoori Roti", basePrice: 35, isAvailable: true, variants: [], modifiers: [], recipe: { i4: 70 } },
    { id: "m10", categoryId: "c3", name: "Jeera Rice", basePrice: 160, isAvailable: true, variants: [], modifiers: [], recipe: { i3: 200, i9: 10 } },
    { id: "m11", categoryId: "c4", name: "Coke", basePrice: 60, isAvailable: true, variants: [], modifiers: [], recipe: { i10: 1 } },
    { id: "m12", categoryId: "c4", name: "Fresh Lime Soda", basePrice: 90, isAvailable: true, variants: [{ id: "v5", name: "Sweet", priceDelta: 0 }, { id: "v6", name: "Salted", priceDelta: 0 }], modifiers: [], recipe: { i11: 2 } },
    { id: "m13", categoryId: "c4", name: "Masala Chaas", basePrice: 70, isAvailable: false, variants: [], modifiers: [], recipe: {} },
  ];
  const suppliers = [
    { id: "sp1", name: "Ghosh Dairy", contactName: "Amit Ghosh", phone: "98200 11223" },
    { id: "sp2", name: "Fresh Farm Poultry", contactName: "Rakesh", phone: "98330 44556" },
    { id: "sp3", name: "Metro Cash & Carry", contactName: "—", phone: "022 4000 1111" },
  ];
  const staff = [
    { id: "u1", name: "Ru (Owner)", role: "OWNER", email: "owner@demo.rest", isActive: true },
    { id: "u2", name: "Priya Nair", role: "MANAGER", email: "priya@demo.rest", isActive: true },
    { id: "u3", name: "Sameer Shaikh", role: "CASHIER", email: "sameer@demo.rest", isActive: true },
    { id: "u4", name: "Anil Kumar", role: "WAITER", email: "anil@demo.rest", isActive: true },
    { id: "u5", name: "Chef Bhaskar", role: "KITCHEN", email: "bhaskar@demo.rest", isActive: true },
    { id: "u6", name: "Deepa M.", role: "WAITER", email: "deepa@demo.rest", isActive: false },
  ];
  const expenses = [
    { id: "e1", category: "Rent", amount: 85000, note: "August", date: daysAgo(28) },
    { id: "e2", category: "Utilities", amount: 12400, note: "Electricity", date: daysAgo(6) },
    { id: "e3", category: "Salaries", amount: 96000, note: "August payroll", date: daysAgo(2) },
    { id: "e4", category: "Misc", amount: 3200, note: "Gas cylinder", date: daysAgo(1) },
  ];
  const mappings = [
    { id: "cm1", menuItemId: "m4", channel: "ZOMATO", externalItemId: "ZM-10021", channelPrice: 420, isActive: true },
    { id: "cm2", menuItemId: "m4", channel: "SWIGGY", externalItemId: "SW-77801", channelPrice: 425, isActive: true },
    { id: "cm3", menuItemId: "m7", channel: "ZOMATO", externalItemId: "ZM-10034", channelPrice: 375, isActive: true },
    { id: "cm4", menuItemId: "m7", channel: "SWIGGY", externalItemId: "SW-77812", channelPrice: 380, isActive: true },
    { id: "cm5", menuItemId: "m5", channel: "ZOMATO", externalItemId: "ZM-10022", channelPrice: 355, isActive: true },
    { id: "cm6", menuItemId: "m8", channel: "SWIGGY", externalItemId: "SW-77830", channelPrice: 70, isActive: true },
  ];
  return { sections, tables, categories, ingredients, items, suppliers, staff, expenses, mappings };
};

/* -------------------------------------------------------- calc + helpers */
function calcTotals(lines, discount, settings) {
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  let disc = 0;
  if (discount) disc = discount.type === "PERCENTAGE" ? subtotal * discount.value / 100 : discount.value;
  disc = Math.min(disc, subtotal);
  const taxable = subtotal - disc;
  const tax = settings.taxInclusive ? taxable - taxable / (1 + settings.taxRate / 100) : taxable * settings.taxRate / 100;
  const sc = taxable * (settings.serviceChargeRate || 0) / 100;
  const raw = settings.taxInclusive ? taxable + sc : taxable + tax + sc;
  const total = Math.round(raw);
  return { subtotal, discountAmount: disc, taxAmount: tax, serviceCharge: sc, roundOff: total - raw, total };
}
const linePrice = (item, variant, mods) => item.basePrice + (variant?.priceDelta || 0) + mods.reduce((s, m) => s + m.priceDelta, 0);
const lineLabel = (l) => l.name + (l.variantName ? ` (${l.variantName})` : "") + (l.modifierNames?.length ? " + " + l.modifierNames.join(", ") : "");

function makeHistoricalOrders(seed, settings) {
  const orders = [];
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  let n = 1000;
  for (let d = 13; d >= 1; d--) {
    const count = 6 + Math.floor(Math.random() * 6);
    for (let k = 0; k < count; k++) {
      const src = Math.random() < 0.3 ? pick(["ZOMATO", "SWIGGY"]) : "POS";
      const lines = [];
      const c = 1 + Math.floor(Math.random() * 3);
      for (let j = 0; j < c; j++) {
        const it = pick(seed.items.filter((i) => i.isAvailable));
        const v = it.variants.length ? pick(it.variants) : null;
        lines.push({ id: uid("ol"), menuItemId: it.id, name: it.name, variantId: v?.id, variantName: v?.name, modifierNames: [], quantity: 1 + Math.floor(Math.random() * 2), unitPrice: linePrice(it, v, []), status: "SERVED" });
      }
      const t = calcTotals(lines, null, settings);
      const created = daysAgo(d, 12 + Math.floor(Math.random() * 10));
      orders.push({
        id: "ord_" + n++, source: src, orderType: src === "POS" ? (Math.random() < 0.8 ? "DINE_IN" : "TAKEAWAY") : "TAKEAWAY",
        tableId: src === "POS" ? pick(seed.tables).id : null, externalOrderId: src === "POS" ? null : src.slice(0, 2) + "-" + (40000 + n),
        status: "COMPLETED", paymentStatus: "PAID", lines, discount: null, ...t, createdAt: created,
        payments: [{ id: uid("p"), method: src === "POS" ? pick(["CASH", "UPI", "CARD", "UPI"]) : "OTHER", amount: t.total, at: created }],
        notes: "", createdBy: pick(["Anil Kumar", "Sameer Shaikh", "Priya Nair"]),
      });
    }
  }
  return orders;
}

/* ------------------------------------------------------------- UI atoms */
const Pill = ({ s, small }) => { const c = STATUS[s] || { bg: "#eee", fg: "#333", label: s }; return <span className={`inline-flex items-center rounded-full font-medium ${small ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-xs"}`} style={{ background: c.bg, color: c.fg }}>{c.label}</span>; };
const ChannelBadge = ({ source }) => { const c = CHANNEL[source]; if (!c) return null; return <span className="inline-flex items-center rounded px-1.5 py-0.5 text-xs font-semibold tracking-wide" style={{ background: c.bg, color: c.fg }}>{c.label}</span>; };
const Btn = ({ children, onClick, kind = "primary", disabled, className = "", size }) => {
  const base = `inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors ${size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-3.5 py-2 text-sm"} ${disabled ? "opacity-40 cursor-not-allowed" : ""} ${className}`;
  const styles = { primary: { background: BRAND, color: "#fff" }, secondary: { background: "#fff", color: "#0f172a", border: "1px solid #cbd5e1" }, danger: { background: "#DC2626", color: "#fff" }, ghost: { background: "transparent", color: "#475569" } };
  return <button disabled={disabled} onClick={onClick} className={base} style={styles[kind]}>{children}</button>;
};
const Card = ({ children, className = "", style }) => <div className={`rounded-xl bg-white border border-slate-200 ${className}`} style={style}>{children}</div>;
const KPI = ({ label, value, sub }) => <Card className="p-4"><div className="text-xs uppercase tracking-wide text-slate-500 font-medium">{label}</div><div className="text-2xl font-semibold mt-1 text-slate-900">{value}</div>{sub && <div className="text-xs text-slate-500 mt-1">{sub}</div>}</Card>;
const Field = ({ label, children }) => <label className="block text-sm"><span className="block text-xs font-medium text-slate-600 mb-1">{label}</span>{children}</label>;
const inputCls = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-300";
const Modal = ({ title, onClose, children, wide }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
    <div className={`bg-white rounded-2xl shadow-xl w-full ${wide ? "max-w-2xl" : "max-w-md"} max-h-[90vh] overflow-auto`} onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200"><h3 className="font-semibold text-slate-900">{title}</h3><button onClick={onClose} className="text-slate-400 hover:text-slate-700"><X size={18} /></button></div>
      <div className="p-5">{children}</div>
    </div>
  </div>
);
const Empty = ({ text, action }) => <div className="text-center py-14 text-slate-500 text-sm">{text}{action && <div className="mt-3">{action}</div>}</div>;
const Table = ({ cols, rows, empty }) => (
  <div className="overflow-auto rounded-xl border border-slate-200 bg-white">
    <table className="w-full text-sm">
      <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 sticky top-0"><tr>{cols.map((c) => <th key={c} className="px-4 py-2.5 font-medium">{c}</th>)}</tr></thead>
      <tbody>{rows.length === 0 ? <tr><td colSpan={cols.length}><Empty text={empty || "Nothing here yet."} /></td></tr> : rows.map((r, i) => <tr key={i} className="border-t border-slate-100 hover:bg-slate-50">{r.map((cell, j) => <td key={j} className="px-4 py-2.5 align-middle text-slate-800">{cell}</td>)}</tr>)}</tbody>
    </table>
  </div>
);
const PageHead = ({ title, sub, right }) => <div className="flex items-start justify-between mb-5 gap-4"><div><h1 className="text-2xl font-semibold text-slate-900">{title}</h1>{sub && <p className="text-sm text-slate-500 mt-0.5">{sub}</p>}</div><div className="flex gap-2 flex-wrap justify-end">{right}</div></div>;

/* ------------------------------------------------------------------ APP */
export default function App() {
  const [seed] = useState(SEED);
  const [role, setRole] = useState(null);
  const [page, setPage] = useState("dashboard");
  const [settings, setSettings] = useState({ name: "Spice Route Kitchen", address: "Bandra West, Mumbai", gstin: "27AAACS1234A1Z5", taxRate: 5, taxInclusive: false, serviceChargeRate: 0, cashierCap: 10, autoAcceptAggregator: true });
  const [tables, setTables] = useState(seed.tables);
  const [sections, setSections] = useState(seed.sections);
  const [items, setItems] = useState(seed.items);
  const [categories, setCategories] = useState(seed.categories);
  const [ingredients, setIngredients] = useState(seed.ingredients);
  const [txns, setTxns] = useState([]);
  const [suppliers, setSuppliers] = useState(seed.suppliers);
  const [purchases, setPurchases] = useState([]);
  const [expenses, setExpenses] = useState(seed.expenses);
  const [staff, setStaff] = useState(seed.staff);
  const [mappings, setMappings] = useState(seed.mappings);
  const [orders, setOrders] = useState(() => makeHistoricalOrders(seed, { taxRate: 5, taxInclusive: false, serviceChargeRate: 0 }));
  const [audit, setAudit] = useState([]);
  const [toast, setToast] = useState(null);
  const [posTable, setPosTable] = useState(null);
  const [detailOrder, setDetailOrder] = useState(null);

  const me = role === "OWNER" ? "Ru (Owner)" : "Priya Nair";
  const notify = (msg, kind = "ok") => { setToast({ msg, kind }); setTimeout(() => setToast(null), 2600); };
  const log = (action, entityType, entityId, before, after) => setAudit((a) => [{ id: uid("al"), user: me, action, entityType, entityId, before, after, at: now() }, ...a]);

  /* ---- domain actions (mirror the service layer in 04/10) */
  const setTableStatus = (tableId, status) => setTables((ts) => ts.map((t) => (t.id === tableId ? { ...t, status } : t)));

  const createOrder = ({ orderType, tableId, lines, discount, notes, source = "POS", externalOrderId = null }) => {
    if (orderType === "DINE_IN" && source === "POS") {
      const t = tables.find((x) => x.id === tableId);
      if (!t || (t.status !== "AVAILABLE" && t.status !== "RESERVED")) { notify("Table already has an active order (409)", "err"); return null; }
    }
    const totals = calcTotals(lines, discount, settings);
    const o = { id: uid("ord"), source, externalOrderId, orderType, tableId: tableId || null, status: "CONFIRMED", paymentStatus: source === "POS" ? "PENDING" : "PAID", lines: lines.map((l) => ({ ...l, status: "CONFIRMED" })), discount, ...totals, createdAt: now(), payments: source === "POS" ? [] : [{ id: uid("p"), method: "OTHER", amount: totals.total, at: now(), referenceNo: externalOrderId }], notes, createdBy: source === "POS" ? me : source };
    setOrders((os) => [o, ...os]);
    if (tableId) setTableStatus(tableId, "OCCUPIED");
    log("ORDER_CREATE", "Order", o.id, null, { status: "CONFIRMED", total: o.total, source });
    return o;
  };

  const transition = (orderId, to, reason) => {
    const allowed = { CONFIRMED: ["PREPARING", "CANCELLED", "HELD"], PREPARING: ["READY", "CANCELLED"], READY: ["SERVED", "COMPLETED"], SERVED: ["COMPLETED", "CANCELLED"], HELD: ["CONFIRMED", "CANCELLED"] };
    const o = orders.find((x) => x.id === orderId);
    if (!o || !allowed[o.status]?.includes(to)) { notify(`Invalid transition ${o?.status} → ${to} (409)`, "err"); return; }
    if (to === "COMPLETED" && o.paymentStatus !== "PAID") { notify("Bill must be fully paid before completing", "err"); return; }
    setOrders((os) => os.map((x) => (x.id === orderId ? { ...x, status: to, lines: x.lines.map((l) => ({ ...l, status: ["PREPARING", "READY", "SERVED"].includes(to) ? to : l.status })) } : x)));
    if (to === "COMPLETED") { deductStock(o); if (o.tableId) setTableStatus(o.tableId, "AVAILABLE"); }
    if (to === "CANCELLED") { if (o.tableId) setTableStatus(o.tableId, "AVAILABLE"); log("ORDER_CANCEL", "Order", orderId, { status: o.status }, { status: "CANCELLED", reason }); }
    if (o.source !== "POS" && ["PREPARING", "READY"].includes(to)) notify(`Status synced to ${CHANNEL[o.source].label}: ${to === "READY" ? "ready for pickup" : "being prepared"}`);
  };

  const advanceLine = (orderId, lineId) => {
    const o = orders.find((x) => x.id === orderId);
    const l = o.lines.find((x) => x.id === lineId);
    const next = { CONFIRMED: "PREPARING", PREPARING: "READY" }[l.status];
    if (!next) return;
    const lines = o.lines.map((x) => (x.id === lineId ? { ...x, status: next } : x));
    let status = o.status;
    if (lines.some((x) => x.status === "PREPARING") && status === "CONFIRMED") status = "PREPARING";
    if (lines.every((x) => x.status === "READY")) status = "READY";
    setOrders((os) => os.map((x) => (x.id === orderId ? { ...x, lines, status } : x)));
    if (status === "READY" && o.source !== "POS") notify(`Status synced to ${CHANNEL[o.source].label}: ready for pickup`);
  };

  const deductStock = (o) => {
    const deltas = {};
    o.lines.forEach((l) => { const it = items.find((i) => i.id === l.menuItemId); Object.entries(it?.recipe || {}).forEach(([ing, q]) => { deltas[ing] = (deltas[ing] || 0) + q * l.quantity; }); });
    if (!Object.keys(deltas).length) return;
    setIngredients((ings) => ings.map((i) => (deltas[i.id] ? { ...i, currentStock: i.currentStock - deltas[i.id] } : i)));
    setTxns((t) => [...Object.entries(deltas).map(([ing, q]) => ({ id: uid("tx"), ingredientId: ing, type: "SALE_DEDUCTION", quantity: -q, orderId: o.id, by: "system", at: now() })), ...t]);
  };

  const recordPayment = (orderId, method, amount, referenceNo) => {
    const o = orders.find((x) => x.id === orderId);
    const paid = o.payments.reduce((s, p) => s + p.amount, 0);
    if (amount <= 0) return notify("Amount must be > 0", "err");
    if (paid + amount > o.total + 0.001) return notify("Overpayment rejected — exceeds bill total", "err");
    const payments = [...o.payments, { id: uid("p"), method, amount, referenceNo, at: now() }];
    const ps = Math.abs(paid + amount - o.total) < 0.001 ? "PAID" : "PARTIALLY_PAID";
    setOrders((os) => os.map((x) => (x.id === orderId ? { ...x, payments, paymentStatus: ps } : x)));
    if (o.tableId && ps !== "PAID") setTableStatus(o.tableId, "BILLING");
    notify(ps === "PAID" ? "Payment recorded — bill paid" : "Partial payment recorded");
  };

  const refund = (orderId, amount, reason) => {
    const o = orders.find((x) => x.id === orderId);
    setOrders((os) => os.map((x) => (x.id === orderId ? { ...x, paymentStatus: "REFUNDED", payments: [...x.payments, { id: uid("p"), method: "REFUND", amount: -amount, at: now() }] } : x)));
    log("REFUND", "Order", orderId, { paymentStatus: o.paymentStatus }, { paymentStatus: "REFUNDED", amount, reason });
    notify("Refund recorded and audit-logged");
  };

  const adjustStock = (ingredientId, qty, type, reason) => {
    const i = ingredients.find((x) => x.id === ingredientId);
    if (i.currentStock + qty < 0) return notify("Stock would go negative (409)", "err");
    setIngredients((ings) => ings.map((x) => (x.id === ingredientId ? { ...x, currentStock: x.currentStock + qty } : x)));
    setTxns((t) => [{ id: uid("tx"), ingredientId, type, quantity: qty, reason, by: me, at: now() }, ...t]);
    log("STOCK_ADJUST", "Ingredient", ingredientId, { currentStock: i.currentStock }, { currentStock: i.currentStock + qty, type, reason });
    notify("Stock adjusted");
  };

  const createPurchase = (supplierId, lines) => {
    const p = { id: uid("pur"), supplierId, date: now(), lines, total: lines.reduce((s, l) => s + l.quantity * l.unitCost, 0), by: me };
    setPurchases((ps) => [p, ...ps]);
    setIngredients((ings) => ings.map((i) => { const l = lines.find((x) => x.ingredientId === i.id); return l ? { ...i, currentStock: i.currentStock + l.quantity, costPerUnit: l.unitCost } : i; }));
    setTxns((t) => [...lines.map((l) => ({ id: uid("tx"), ingredientId: l.ingredientId, type: "PURCHASE_IN", quantity: l.quantity, purchaseId: p.id, by: me, at: now() })), ...t]);
    notify("Purchase saved — stock updated");
  };

  const toggleAvailability = (itemId) => {
    const it = items.find((i) => i.id === itemId);
    setItems((is) => is.map((i) => (i.id === itemId ? { ...i, isAvailable: !i.isAvailable } : i)));
    const linked = mappings.filter((m) => m.menuItemId === itemId);
    if (linked.length) { setMappings((ms) => ms.map((m) => (m.menuItemId === itemId ? { ...m, isActive: !it.isAvailable } : m))); notify(`${it.name} ${it.isAvailable ? "marked out of stock" : "back in stock"} on ${linked.map((m) => CHANNEL[m.channel].label).join(" & ")}`); }
  };

  const simulateAggregator = (channel) => {
    const active = mappings.filter((m) => m.channel === channel && m.isActive);
    if (!active.length) return notify(`No active ${CHANNEL[channel].label} items mapped`, "err");
    const pickN = active.sort(() => 0.5 - Math.random()).slice(0, 1 + Math.floor(Math.random() * 2));
    const lines = pickN.map((m) => { const it = items.find((i) => i.id === m.menuItemId); return { id: uid("ol"), menuItemId: it.id, name: it.name, variantName: it.variants[0]?.name, modifierNames: [], quantity: 1 + Math.floor(Math.random() * 2), unitPrice: m.channelPrice || it.basePrice }; });
    const ext = channel.slice(0, 2) + "-" + Math.floor(50000 + Math.random() * 9999);
    if (orders.some((o) => o.externalOrderId === ext)) return notify("Duplicate webhook ignored (idempotent)");
    createOrder({ orderType: "TAKEAWAY", tableId: null, lines, discount: null, notes: "", source: channel, externalOrderId: ext });
    notify(`${CHANNEL[channel].label} order ${ext} received → kitchen queue`);
  };

  /* ---- nav */
  const NAV = [
    { group: "", items: [["dashboard", "Dashboard", LayoutDashboard]] },
    { group: "Operations", items: [["tables", "Tables", Grid3x3], ["pos", "POS", ShoppingCart], ["orders", "Orders", ListOrdered], ["kitchen", "Kitchen", ChefHat]] },
    { group: "Management", items: [["menu", "Menu", UtensilsCrossed], ["inventory", "Inventory", Package], ["purchases", "Suppliers & Purchases", Truck], ["expenses", "Expenses", Receipt], ["staff", "Staff", Users]] },
    { group: "Analytics", items: [["reports", "Reports", BarChart3], ["audit", "Audit log", ScrollText]] },
    { group: "Settings", items: [["settings", "Settings", Settings, "OWNER"], ["mapping", "Channel mapping", Zap]] },
  ];

  if (!role) return <Login onPick={setRole} settings={settings} />;

  const lowStock = ingredients.filter((i) => i.currentStock < i.reorderThreshold);
  const activeOrders = orders.filter((o) => !["COMPLETED", "CANCELLED"].includes(o.status));

  const props = { role, me, settings, setSettings, tables, setTables, sections, setSections, items, setItems, categories, setCategories, ingredients, txns, suppliers, setSuppliers, purchases, expenses, setExpenses, staff, setStaff, mappings, setMappings, orders, audit, notify, log, createOrder, transition, advanceLine, recordPayment, refund, adjustStock, createPurchase, toggleAvailability, simulateAggregator, setPage, posTable, setPosTable, setDetailOrder, lowStock, activeOrders, setTableStatus };

  const Page = { dashboard: Dashboard, tables: TablesPage, pos: POS, orders: OrdersPage, kitchen: Kitchen, menu: MenuPage, inventory: InventoryPage, purchases: PurchasesPage, expenses: ExpensesPage, staff: StaffPage, reports: ReportsPage, audit: AuditPage, settings: SettingsPage, mapping: MappingPage }[page];

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900" style={{ fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif" }}>
      <aside className="w-56 shrink-0 bg-white border-r border-slate-200 flex flex-col sticky top-0 h-screen">
        <div className="px-4 py-4 border-b border-slate-200"><div className="flex items-center gap-2"><div className="h-8 w-8 rounded-lg flex items-center justify-center text-white font-bold" style={{ background: BRAND }}>S</div><div><div className="font-semibold text-sm leading-tight">{settings.name}</div><div className="text-xs text-slate-500">{role === "OWNER" ? "Owner" : "Manager"} · {me.split(" ")[0]}</div></div></div></div>
        <nav className="flex-1 overflow-auto py-2">
          {NAV.map((g) => (
            <div key={g.group} className="px-2 mb-2">
              {g.group && <div className="px-2 pt-2 pb-1 text-[10px] uppercase tracking-wider text-slate-400 font-semibold">{g.group}</div>}
              {g.items.map(([id, label, Icon, needRole]) => {
                const locked = needRole && role !== needRole;
                return <button key={id} onClick={() => !locked && setPage(id)} className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm ${page === id ? "font-medium" : "text-slate-600 hover:bg-slate-100"} ${locked ? "opacity-40 cursor-not-allowed" : ""}`} style={page === id ? { background: "#FFF1E6", color: "#9A3D00" } : {}}><Icon size={16} />{label}{locked && <Lock size={12} className="ml-auto" />}{id === "kitchen" && activeOrders.length > 0 && <span className="ml-auto text-[10px] px-1.5 rounded-full bg-amber-100 text-amber-800">{activeOrders.filter((o) => ["CONFIRMED", "PREPARING"].includes(o.status)).length}</span>}</button>;
              })}
            </div>
          ))}
        </nav>
        <div className="p-2 border-t border-slate-200"><button onClick={() => { setRole(null); setPage("dashboard"); }} className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100"><LogOut size={16} />Log out</button></div>
      </aside>
      <main className="flex-1 min-w-0 p-6 overflow-auto">
        <Page {...props} />
      </main>
      {detailOrder && <OrderDetail order={orders.find((o) => o.id === detailOrder)} {...props} onClose={() => setDetailOrder(null)} />}
      {toast && <div className={`fixed bottom-5 right-5 z-[60] px-4 py-3 rounded-xl text-sm shadow-lg text-white ${toast.kind === "err" ? "bg-red-600" : "bg-emerald-600"}`}>{toast.msg}</div>}
    </div>
  );
}

/* ---------------------------------------------------------------- Login */
function Login({ onPick, settings }) {
  const [email, setEmail] = useState("owner@demo.rest");
  const [pw, setPw] = useState("demo1234");
  const [err, setErr] = useState("");
  const submit = () => {
    if (email === "owner@demo.rest") return onPick("OWNER");
    if (email === "priya@demo.rest") return onPick("MANAGER");
    setErr("This build is scoped to Owner and Manager accounts only. Cashier/Waiter/Kitchen logins are rejected server-side (403).");
  };
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-6" style={{ fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif" }}>
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 mb-6"><div className="h-9 w-9 rounded-lg flex items-center justify-center text-white font-bold" style={{ background: BRAND }}>S</div><div className="font-semibold">{settings.name}</div></div>
        <Card className="p-6">
          <h1 className="text-lg font-semibold mb-1">Sign in</h1><p className="text-sm text-slate-500 mb-4">Owner &amp; Manager console</p>
          <div className="space-y-3">
            <Field label="Email"><input className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Field label="Password"><input className={inputCls} type="password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
            {err && <div className="text-xs text-red-700 bg-red-50 rounded-lg p-2.5">{err}</div>}
            <Btn onClick={submit} className="w-full">Sign in</Btn>
          </div>
        </Card>
        <div className="mt-4 text-xs text-slate-500 space-y-1">
          <div>Demo accounts (any password):</div>
          <button className="underline block" onClick={() => setEmail("owner@demo.rest")}>owner@demo.rest — Owner (full access)</button>
          <button className="underline block" onClick={() => setEmail("priya@demo.rest")}>priya@demo.rest — Manager (no Settings)</button>
          <button className="underline block" onClick={() => setEmail("anil@demo.rest")}>anil@demo.rest — Waiter (see what happens)</button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ Dashboard */
function Dashboard({ orders, tables, lowStock, activeOrders, setPage, setDetailOrder, simulateAggregator }) {
  const [range, setRange] = useState(7);
  const from = daysAgo(range - 1, 0);
  const inRange = orders.filter((o) => o.status === "COMPLETED" && new Date(o.createdAt) >= from);
  const revenue = inRange.reduce((s, o) => s + o.total, 0);
  const aov = inRange.length ? revenue / inRange.length : 0;
  const byDay = [...Array(range)].map((_, i) => { const d = daysAgo(range - 1 - i, 0); const next = daysAgo(range - 2 - i, 0); const v = orders.filter((o) => o.status === "COMPLETED" && new Date(o.createdAt) >= d && new Date(o.createdAt) < next).reduce((s, o) => s + o.total, 0); return { label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }), v }; });
  const max = Math.max(...byDay.map((d) => d.v), 1);
  const topItems = Object.values(inRange.flatMap((o) => o.lines).reduce((acc, l) => { acc[l.name] = acc[l.name] || { name: l.name, qty: 0, rev: 0 }; acc[l.name].qty += l.quantity; acc[l.name].rev += l.quantity * l.unitPrice; return acc; }, {})).sort((a, b) => b.rev - a.rev).slice(0, 6);
  const bySrc = ["POS", "ZOMATO", "SWIGGY"].map((s) => ({ s, n: inRange.filter((o) => o.source === s).length, v: inRange.filter((o) => o.source === s).reduce((a, o) => a + o.total, 0) }));
  const tc = (s) => tables.filter((t) => t.status === s).length;
  return (
    <div>
      <PageHead title="Dashboard" sub={new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })} right={<>
        <select className={inputCls + " w-auto"} value={range} onChange={(e) => setRange(+e.target.value)}><option value={1}>Today</option><option value={7}>Last 7 days</option><option value={14}>Last 14 days</option></select>
        <Btn kind="secondary" onClick={() => simulateAggregator("ZOMATO")}><Zap size={14} />Simulate Zomato order</Btn>
        <Btn kind="secondary" onClick={() => simulateAggregator("SWIGGY")}><Zap size={14} />Simulate Swiggy order</Btn>
      </>} />
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-5">
        <KPI label="Sales" value={inr(revenue)} sub={`${inRange.length} completed orders`} />
        <KPI label="Avg order value" value={inr(aov)} />
        <KPI label="Active orders" value={activeOrders.length} sub={`${activeOrders.filter((o) => ["CONFIRMED", "PREPARING"].includes(o.status)).length} in kitchen`} />
        <KPI label="Tables" value={`${tc("OCCUPIED")} / ${tables.length}`} sub={`${tc("AVAILABLE")} free · ${tc("BILLING")} billing`} />
        <KPI label="Low stock" value={lowStock.length} sub={lowStock.length ? "needs reorder" : "all good"} />
      </div>
      <div className="grid lg:grid-cols-3 gap-4 mb-4">
        <Card className="p-4 lg:col-span-2">
          <div className="text-sm font-medium mb-3">Sales trend</div>
          <div className="flex items-end gap-1.5 h-40">{byDay.map((d, i) => <div key={i} className="flex-1 flex flex-col items-center gap-1"><div className="w-full rounded-t" style={{ height: `${(d.v / max) * 100}%`, background: i === byDay.length - 1 ? BRAND : "#FDBA74", minHeight: 2 }} title={inr(d.v)} /><div className="text-[10px] text-slate-500">{d.label}</div></div>)}</div>
          <div className="flex gap-4 mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600">{bySrc.map((b) => <div key={b.s} className="flex items-center gap-1.5">{b.s === "POS" ? <span className="font-medium">In-house</span> : <ChannelBadge source={b.s} />}<span>{b.n} orders · {inr(b.v)}</span></div>)}</div>
        </Card>
        <Card className="p-4"><div className="text-sm font-medium mb-3">Top selling items</div>{topItems.length === 0 ? <Empty text="No sales in range." /> : topItems.map((t, i) => <div key={t.name} className="flex items-center justify-between py-1.5 text-sm border-b border-slate-100 last:border-0"><div className="truncate"><span className="text-slate-400 mr-2">{i + 1}</span>{t.name}</div><div className="text-right shrink-0"><div className="font-medium">{inr(t.rev)}</div><div className="text-xs text-slate-500">{t.qty} sold</div></div></div>)}</Card>
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="p-4"><div className="text-sm font-medium mb-3">Alerts</div>
          {lowStock.length === 0 && activeOrders.length === 0 ? <Empty text="Nothing needs attention." /> : <div className="space-y-2">
            {lowStock.map((i) => <button key={i.id} onClick={() => setPage("inventory")} className="w-full flex items-center gap-2 text-sm text-left rounded-lg bg-red-50 px-3 py-2 hover:bg-red-100"><AlertTriangle size={14} className="text-red-600 shrink-0" /><span className="flex-1"><b>{i.name}</b> low — {i.currentStock}{i.unit} left (reorder at {i.reorderThreshold}{i.unit})</span></button>)}
            {activeOrders.filter((o) => ["CONFIRMED", "PREPARING"].includes(o.status) && (Date.now() - new Date(o.createdAt)) > 10 * 60000).map((o) => <button key={o.id} onClick={() => setDetailOrder(o.id)} className="w-full flex items-center gap-2 text-sm text-left rounded-lg bg-amber-50 px-3 py-2 hover:bg-amber-100"><AlertTriangle size={14} className="text-amber-600 shrink-0" /><span className="flex-1">Order {o.id.slice(-4).toUpperCase()} in kitchen for {ago(o.createdAt)}</span></button>)}
          </div>}
        </Card>
        <Card className="p-4"><div className="text-sm font-medium mb-3">Live orders</div>
          {activeOrders.length === 0 ? <Empty text="No active orders." action={<Btn size="sm" onClick={() => setPage("pos")}>New order</Btn>} /> : activeOrders.slice(0, 6).map((o) => <button key={o.id} onClick={() => setDetailOrder(o.id)} className="w-full flex items-center gap-2 py-2 text-sm border-b border-slate-100 last:border-0 text-left hover:bg-slate-50"><span className="font-medium w-14">{o.tableId ? tables.find((t) => t.id === o.tableId)?.name : "TA"}</span><ChannelBadge source={o.source} /><span className="flex-1 truncate text-slate-600">{o.lines.map((l) => `${l.quantity}× ${l.name}`).join(", ")}</span><Pill s={o.status} small />{o.payments.length > 0 && <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-medium">{[...new Set(o.payments.filter((p) => p.amount > 0).map((p) => p.method === "OTHER" ? "Online" : p.method))].join("+")}</span>}<span className="text-xs text-slate-500 w-10 text-right">{ago(o.createdAt)}</span></button>)}
        </Card>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- Tables */
function TablesPage({ tables, sections, setSections, setTables, orders, setPage, setPosTable, setDetailOrder, setTableStatus, log, notify }) {
  const [sec, setSec] = useState("all");
  const [add, setAdd] = useState(false);
  const [form, setForm] = useState({ name: "", capacity: 4, sectionId: sections[0]?.id });
  const [override, setOverride] = useState(null);
  const [reason, setReason] = useState("");
  const shown = tables.filter((t) => sec === "all" || t.sectionId === sec);
  const activeFor = (t) => orders.find((o) => o.tableId === t.id && !["COMPLETED", "CANCELLED"].includes(o.status));
  const tap = (t) => { const o = activeFor(t); if (o) setDetailOrder(o.id); else { setPosTable(t.id); setPage("pos"); } };
  return (
    <div>
      <PageHead title="Tables" sub="Tap a free table to start an order; tap an occupied one to open it" right={<Btn kind="secondary" onClick={() => setAdd(true)}><Plus size={14} />Add table</Btn>} />
      <div className="flex gap-2 mb-4 flex-wrap">{[{ id: "all", name: "All" }, ...sections].map((s) => <button key={s.id} onClick={() => setSec(s.id)} className={`px-3 py-1.5 rounded-full text-sm border ${sec === s.id ? "border-transparent text-white" : "border-slate-300 bg-white text-slate-700"}`} style={sec === s.id ? { background: BRAND } : {}}>{s.name} <span className="opacity-70">{s.id === "all" ? tables.length : tables.filter((t) => t.sectionId === s.id).length}</span></button>)}</div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
        {shown.map((t) => { const c = STATUS[t.status]; const o = activeFor(t); return (
          <div key={t.id} className="relative">
            <button onClick={() => tap(t)} className="w-full rounded-xl p-4 text-left border-2 transition-transform hover:-translate-y-0.5" style={{ background: c.bg, borderColor: c.fg + "33" }}>
              <div className="flex items-center justify-between"><span className="text-xl font-semibold" style={{ color: c.fg }}>{t.name}</span><span className="text-xs" style={{ color: c.fg }}>{t.capacity} seats</span></div>
              <div className="text-xs font-medium mt-2" style={{ color: c.fg }}>{c.label}</div>
              {o && <div className="text-xs mt-1 truncate" style={{ color: c.fg }}>{inr(o.total)} · {ago(o.createdAt)}</div>}
            </button>
            <button className="absolute top-1.5 right-1.5 text-[10px] px-1.5 py-0.5 rounded bg-white/70 text-slate-600 hover:bg-white" onClick={() => { setOverride(t); setReason(""); }}>override</button>
          </div>); })}
      </div>
      <div className="flex gap-4 mt-5 text-xs text-slate-600">{["AVAILABLE", "OCCUPIED", "BILLING", "RESERVED"].map((s) => <span key={s} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded" style={{ background: STATUS[s].fg }} />{STATUS[s].label}</span>)}</div>
      {add && <Modal title="Add table" onClose={() => setAdd(false)}><div className="space-y-3">
        <Field label="Name"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="T12" /></Field>
        <Field label="Capacity"><input type="number" className={inputCls} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: +e.target.value })} /></Field>
        <Field label="Section"><select className={inputCls} value={form.sectionId} onChange={(e) => setForm({ ...form, sectionId: e.target.value })}>{sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Btn className="w-full" disabled={!form.name || tables.some((t) => t.name === form.name)} onClick={() => { setTables((ts) => [...ts, { id: uid("t"), ...form, status: "AVAILABLE" }]); setAdd(false); notify("Table added"); }}>Save table</Btn>
      </div></Modal>}
      {override && <Modal title={`Override status — ${override.name}`} onClose={() => setOverride(null)}><div className="space-y-3">
        <p className="text-sm text-slate-600">Manual override is audit-logged and requires a reason (e.g. walk-out).</p>
        <Field label="New status"><select className={inputCls} id="ovs" defaultValue="AVAILABLE">{["AVAILABLE", "RESERVED", "OCCUPIED"].map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Reason"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <Btn className="w-full" disabled={reason.length < 3} onClick={() => { const s = document.getElementById("ovs").value; setTableStatus(override.id, s); log("TABLE_OVERRIDE", "Table", override.id, { status: override.status }, { status: s, reason }); setOverride(null); notify("Table status overridden"); }}>Apply override</Btn>
      </div></Modal>}
    </div>
  );
}

/* ------------------------------------------------------------------ POS */
function POS({ items, categories, tables, settings, createOrder, posTable, setPosTable, notify, role, setDetailOrder }) {
  const [type, setType] = useState(posTable ? "DINE_IN" : "DINE_IN");
  const [cat, setCat] = useState(categories[0]?.id);
  const [q, setQ] = useState("");
  const [cart, setCart] = useState([]);
  const [picker, setPicker] = useState(null);
  const [discount, setDiscount] = useState(null);
  const [discModal, setDiscModal] = useState(false);
  const [notes, setNotes] = useState("");
  const shown = items.filter((i) => (q ? i.name.toLowerCase().includes(q.toLowerCase()) : i.categoryId === cat));
  const totals = calcTotals(cart, discount, settings);
  const addLine = (it, variant, mods, note) => {
    setCart((c) => [...c, { id: uid("ol"), menuItemId: it.id, name: it.name, variantId: variant?.id, variantName: variant?.name, modifierNames: mods.map((m) => m.name), quantity: 1, unitPrice: linePrice(it, variant, mods), notes: note }]);
    setPicker(null);
  };
  const tapItem = (it) => { if (!it.isAvailable) return; if (it.variants.length || it.modifiers.length) setPicker(it); else addLine(it, null, [], ""); };
  const qty = (id, d) => setCart((c) => c.map((l) => (l.id === id ? { ...l, quantity: l.quantity + d } : l)).filter((l) => l.quantity > 0));
  const send = () => {
    const o = createOrder({ orderType: type, tableId: type === "DINE_IN" ? posTable : null, lines: cart, discount, notes });
    if (o) { notify("Sent to kitchen — KOT " + o.id.slice(-4).toUpperCase()); setCart([]); setDiscount(null); setNotes(""); setPosTable(null); setDetailOrder(o.id); }
  };
  const freeTables = tables.filter((t) => t.status === "AVAILABLE" || t.status === "RESERVED");
  return (
    <div className="h-[calc(100vh-3rem)] flex flex-col">
      <div className="flex items-center gap-3 mb-3 flex-wrap">
        <h1 className="text-2xl font-semibold mr-2">POS</h1>
        <div className="flex rounded-lg border border-slate-300 overflow-hidden bg-white text-sm">{["DINE_IN", "TAKEAWAY"].map((t) => <button key={t} onClick={() => setType(t)} className="px-3 py-1.5" style={type === t ? { background: BRAND, color: "#fff" } : {}}>{t === "DINE_IN" ? "Dine in" : "Takeaway"}</button>)}</div>
        {type === "DINE_IN" && <select className={inputCls + " w-40"} value={posTable || ""} onChange={(e) => setPosTable(e.target.value || null)}><option value="">Select table…</option>{freeTables.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.capacity} seats{t.status === "RESERVED" ? " (reserved)" : ""}</option>)}</select>}
        <div className="relative ml-auto"><Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" /><input className={inputCls + " pl-8 w-56"} placeholder="Search menu" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      <div className="flex-1 min-h-0 grid grid-cols-[130px_1fr_320px] gap-3">
        <div className="space-y-1 overflow-auto">{categories.map((c) => <button key={c.id} onClick={() => { setCat(c.id); setQ(""); }} className={`w-full text-left px-3 py-2.5 rounded-lg text-sm ${cat === c.id && !q ? "font-medium" : "bg-white border border-slate-200 text-slate-700"}`} style={cat === c.id && !q ? { background: "#FFF1E6", color: "#9A3D00" } : {}}>{c.name}</button>)}</div>
        <div className="overflow-auto">{shown.length === 0 ? <Card className="p-6"><Empty text="Nothing available in this category right now." /></Card> : <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5">{shown.map((it) => <button key={it.id} onClick={() => tapItem(it)} disabled={!it.isAvailable} className={`text-left rounded-xl bg-white border border-slate-200 p-3 hover:border-orange-300 ${!it.isAvailable ? "opacity-40" : ""}`}><div className="h-16 rounded-lg mb-2 flex items-end p-2" style={{ background: "linear-gradient(135deg,#FFEDD5,#FED7AA)" }}><span className="text-[10px] text-orange-800 font-medium">{it.variants.length ? it.variants.length + " sizes" : ""}{it.modifiers.length ? (it.variants.length ? " · " : "") + "add-ons" : ""}</span></div><div className="text-sm font-medium leading-tight">{it.name}</div><div className="text-xs text-slate-500 mt-0.5">{it.isAvailable ? "from " + inr(it.basePrice) : "Out of stock"}</div></button>)}</div>}</div>
        <Card className="flex flex-col min-h-0">
          <div className="px-4 py-3 border-b border-slate-200 font-medium text-sm">Cart {type === "DINE_IN" && posTable ? "· " + tables.find((t) => t.id === posTable)?.name : ""}</div>
          <div className="flex-1 overflow-auto px-4">{cart.length === 0 ? <Empty text="Add items from the menu." /> : cart.map((l) => <div key={l.id} className="py-2.5 border-b border-slate-100"><div className="flex justify-between text-sm"><div className="flex-1 pr-2"><div className="font-medium">{l.name}{l.variantName && <span className="text-slate-500"> · {l.variantName}</span>}</div>{l.modifierNames.length > 0 && <div className="text-xs text-slate-500">+ {l.modifierNames.join(", ")}</div>}{l.notes && <div className="text-xs text-amber-700">“{l.notes}”</div>}</div><div className="font-medium">{inr(l.unitPrice * l.quantity)}</div></div><div className="flex items-center gap-2 mt-1.5"><button onClick={() => qty(l.id, -1)} className="h-6 w-6 rounded border border-slate-300 flex items-center justify-center"><Minus size={12} /></button><span className="text-sm w-5 text-center">{l.quantity}</span><button onClick={() => qty(l.id, 1)} className="h-6 w-6 rounded border border-slate-300 flex items-center justify-center"><Plus size={12} /></button><button onClick={() => setCart((c) => c.filter((x) => x.id !== l.id))} className="ml-auto text-slate-400 hover:text-red-600"><Trash2 size={14} /></button></div></div>)}</div>
          <div className="px-4 py-3 border-t border-slate-200 text-sm space-y-1">
            <Row k="Subtotal" v={inr(totals.subtotal)} />
            {discount && <Row k={`Discount (${discount.type === "PERCENTAGE" ? discount.value + "%" : "fixed"})`} v={"−" + inr(totals.discountAmount)} />}
            <Row k={`GST ${settings.taxRate}%${settings.taxInclusive ? " (incl.)" : ""}`} v={inr(totals.taxAmount)} />
            {settings.serviceChargeRate > 0 && <Row k={`Service charge ${settings.serviceChargeRate}%`} v={inr(totals.serviceCharge)} />}
            <Row k="Round off" v={(totals.roundOff >= 0 ? "+" : "−") + inr(Math.abs(totals.roundOff))} />
            <div className="flex justify-between font-semibold text-base pt-1 border-t border-slate-100"><span>Total</span><span>{inr(totals.total)}</span></div>
            <div className="flex gap-2 pt-2"><Btn kind="secondary" size="sm" onClick={() => setDiscModal(true)} disabled={!cart.length}>Discount</Btn><input className={inputCls + " flex-1 py-1 text-xs"} placeholder="Order note" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
            <Btn className="w-full mt-1" disabled={!cart.length || (type === "DINE_IN" && !posTable)} onClick={send}>Send to kitchen</Btn>
          </div>
        </Card>
      </div>
      {picker && <ItemPicker item={picker} onClose={() => setPicker(null)} onAdd={addLine} />}
      {discModal && <DiscountModal role={role} settings={settings} onClose={() => setDiscModal(false)} onApply={(d) => { setDiscount(d); setDiscModal(false); }} />}
    </div>
  );
}
const Row = ({ k, v }) => <div className="flex justify-between text-slate-600"><span>{k}</span><span>{v}</span></div>;
function ItemPicker({ item, onClose, onAdd }) {
  const [v, setV] = useState(item.variants[0] || null);
  const [mods, setMods] = useState([]);
  const [note, setNote] = useState("");
  return <Modal title={item.name} onClose={onClose}><div className="space-y-4">
    {item.variants.length > 0 && <div><div className="text-xs font-medium text-slate-600 mb-1.5">Size</div><div className="flex gap-2">{item.variants.map((x) => <button key={x.id} onClick={() => setV(x)} className="px-3 py-1.5 rounded-lg border text-sm" style={v?.id === x.id ? { borderColor: BRAND, background: "#FFF1E6", color: "#9A3D00" } : { borderColor: "#cbd5e1" }}>{x.name} · {inr(item.basePrice + x.priceDelta)}</button>)}</div></div>}
    {item.modifiers.length > 0 && <div><div className="text-xs font-medium text-slate-600 mb-1.5">Add-ons</div><div className="flex gap-2 flex-wrap">{item.modifiers.map((m) => { const on = mods.includes(m); return <button key={m.id} onClick={() => setMods(on ? mods.filter((x) => x !== m) : [...mods, m])} className="px-3 py-1.5 rounded-lg border text-sm" style={on ? { borderColor: BRAND, background: "#FFF1E6", color: "#9A3D00" } : { borderColor: "#cbd5e1" }}>{m.name} +{inr(m.priceDelta)}</button>; })}</div></div>}
    <Field label="Item note"><input className={inputCls} placeholder="no onion, less spicy…" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    <Btn className="w-full" onClick={() => onAdd(item, v, mods, note)}>Add · {inr(linePrice(item, v, mods))}</Btn>
  </div></Modal>;
}
function DiscountModal({ onClose, onApply, settings }) {
  const [type, setType] = useState("PERCENTAGE");
  const [value, setValue] = useState(10);
  const [reason, setReason] = useState("");
  return <Modal title="Apply discount" onClose={onClose}><div className="space-y-3">
    <p className="text-xs text-slate-500">Owner/Manager can exceed the cashier cap ({settings.cashierCap}%). Discounts above the cap need a reason and are audit-logged.</p>
    <div className="grid grid-cols-2 gap-3"><Field label="Type"><select className={inputCls} value={type} onChange={(e) => setType(e.target.value)}><option value="PERCENTAGE">Percentage</option><option value="FIXED">Fixed ₹</option></select></Field><Field label="Value"><input type="number" className={inputCls} value={value} onChange={(e) => setValue(+e.target.value)} /></Field></div>
    <Field label="Reason"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    <div className="flex gap-2"><Btn kind="secondary" onClick={() => onApply(null)}>Remove</Btn><Btn className="flex-1" disabled={value <= 0 || (type === "PERCENTAGE" && value > settings.cashierCap && reason.length < 3)} onClick={() => onApply({ type, value, reason })}>Apply</Btn></div>
  </div></Modal>;
}

/* --------------------------------------------------------- Order detail */
function OrderDetail({ order: o, tables, transition, recordPayment, refund, onClose, role, notify }) {
  const [method, setMethod] = useState("UPI");
  const [amt, setAmt] = useState(0);
  const [ref, setRef] = useState("");
  const [cancel, setCancel] = useState(false);
  const [reason, setReason] = useState("");
  const [rf, setRf] = useState(false);
  if (!o) return null;
  const paid = o.payments.reduce((s, p) => s + p.amount, 0);
  const due = Math.max(0, o.total - paid);
  const canPay = o.source === "POS" && o.paymentStatus !== "PAID" && o.paymentStatus !== "REFUNDED" && !["CANCELLED"].includes(o.status);
  const next = { CONFIRMED: ["PREPARING"], PREPARING: ["READY"], READY: ["SERVED", "COMPLETED"], SERVED: ["COMPLETED"], HELD: ["CONFIRMED"] }[o.status] || [];
  return <Modal title={`Order ${o.id.slice(-4).toUpperCase()}`} onClose={onClose} wide>
    <div className="flex items-center gap-2 mb-4 flex-wrap text-sm"><Pill s={o.status} /><Pill s={o.paymentStatus} /><ChannelBadge source={o.source} /><span className="text-slate-500">{o.orderType === "DINE_IN" ? tables.find((t) => t.id === o.tableId)?.name : "Takeaway"} · {new Date(o.createdAt).toLocaleString("en-IN", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })} · by {o.createdBy}</span>{o.externalOrderId && <span className="text-slate-500 font-mono text-xs">{o.externalOrderId}</span>}</div>
    <div className="grid md:grid-cols-2 gap-5">
      <div>
        <div className="text-xs font-medium text-slate-600 mb-2">Items</div>
        {o.lines.map((l) => <div key={l.id} className="flex justify-between py-1.5 border-b border-slate-100 text-sm"><div><div>{l.quantity}× {lineLabel(l)}</div>{l.notes && <div className="text-xs text-amber-700">“{l.notes}”</div>}</div><div className="flex items-center gap-2"><Pill s={l.status || o.status} small /><span>{inr(l.unitPrice * l.quantity)}</span></div></div>)}
        {o.notes && <div className="text-xs text-slate-600 mt-2">Note: {o.notes}</div>}
        <div className="mt-3 text-sm space-y-1"><Row k="Subtotal" v={inr(o.subtotal)} />{o.discountAmount > 0 && <Row k="Discount" v={"−" + inr(o.discountAmount)} />}<Row k="GST" v={inr(o.taxAmount)} />{o.serviceCharge > 0 && <Row k="Service charge" v={inr(o.serviceCharge)} />}<Row k="Round off" v={inr(o.roundOff)} /><div className="flex justify-between font-semibold pt-1 border-t border-slate-100"><span>Total</span><span>{inr(o.total)}</span></div></div>
      </div>
      <div className="space-y-4">
        <div><div className="text-xs font-medium text-slate-600 mb-2">Status</div><div className="flex gap-2 flex-wrap">{next.map((n) => <Btn key={n} size="sm" kind={n === "COMPLETED" ? "primary" : "secondary"} onClick={() => transition(o.id, n)} disabled={n === "COMPLETED" && o.paymentStatus !== "PAID"}>Mark {STATUS[n].label.toLowerCase()}</Btn>)}{!["COMPLETED", "CANCELLED"].includes(o.status) && <Btn size="sm" kind="danger" onClick={() => setCancel(true)}>Cancel order</Btn>}</div>{o.status === "READY" && o.paymentStatus !== "PAID" && <div className="text-xs text-slate-500 mt-1.5">Complete unlocks after the bill is paid; stock deducts on completion.</div>}</div>
        <div><div className="text-xs font-medium text-slate-600 mb-2">Payments</div>
          {o.payments.map((p) => <div key={p.id} className="flex justify-between text-sm py-1"><span>{p.method}{p.referenceNo ? " · " + p.referenceNo : ""}</span><span className={p.amount < 0 ? "text-red-600" : ""}>{inr(p.amount)}</span></div>)}
          <div className="flex justify-between text-sm font-medium pt-1 border-t border-slate-100"><span>Due</span><span>{inr(due)}</span></div>
          {canPay && <div className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3">
            <div className="grid grid-cols-3 gap-2"><select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}>{["CASH", "CARD", "UPI", "OTHER"].map((m) => <option key={m}>{m}</option>)}</select><input type="number" className={inputCls} placeholder="Amount" value={amt || ""} onChange={(e) => setAmt(+e.target.value)} /><input className={inputCls} placeholder="Ref no." value={ref} onChange={(e) => setRef(e.target.value)} /></div>
            <div className="flex gap-2"><Btn size="sm" kind="secondary" onClick={() => setAmt(due)}>Full ({inr(due)})</Btn><Btn size="sm" kind="secondary" onClick={() => setAmt(Math.round(due / 2))}>Half (split)</Btn><Btn size="sm" className="ml-auto" onClick={() => { recordPayment(o.id, method, amt, ref); setAmt(0); setRef(""); }}>Record payment</Btn></div>
          </div>}
          {o.paymentStatus === "PAID" && o.status !== "CANCELLED" && <div className="mt-2"><Btn size="sm" kind="ghost" onClick={() => setRf(true)}>Issue refund</Btn></div>}
        </div>
      </div>
    </div>
    {cancel && <Modal title="Cancel order" onClose={() => setCancel(false)}><div className="space-y-3"><Field label="Reason (required, audit-logged)"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field><Btn kind="danger" className="w-full" disabled={reason.length < 3} onClick={() => { transition(o.id, "CANCELLED", reason); setCancel(false); notify("Order cancelled"); }}>Confirm cancellation</Btn></div></Modal>}
    {rf && <Modal title="Refund" onClose={() => setRf(false)}><div className="space-y-3"><Field label="Amount"><input type="number" className={inputCls} value={amt || ""} onChange={(e) => setAmt(+e.target.value)} /></Field><Field label="Reason"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field><Btn kind="danger" className="w-full" disabled={!amt || amt > paid || reason.length < 3} onClick={() => { refund(o.id, amt, reason); setRf(false); }}>Confirm refund</Btn></div></Modal>}
  </Modal>;
}

/* --------------------------------------------------------------- Orders */
function OrdersPage({ orders, tables, setDetailOrder, setPage }) {
  const [status, setStatus] = useState("ALL");
  const [ch, setCh] = useState("ALL");
  const [pm, setPm] = useState("ALL");
  const methods = (o) => o.payments.filter((p) => p.amount > 0).map((p) => p.method);
  const shown = orders.filter((o) => (status === "ALL" ? true : status === "ACTIVE" ? !["COMPLETED", "CANCELLED"].includes(o.status) : o.status === status) && (ch === "ALL" || o.source === ch) && (pm === "ALL" || (pm === "UNPAID" ? methods(o).length === 0 : methods(o).includes(pm))));
  const PM = { CASH: { bg: "#DCFCE7", fg: "#166534" }, CARD: { bg: "#DBEAFE", fg: "#1E40AF" }, UPI: { bg: "#F3E8FF", fg: "#6B21A8" }, OTHER: { bg: "#E2E8F0", fg: "#334155" } };
  const PayMode = ({ o }) => { const ms = methods(o); if (!ms.length) return <span className="text-xs text-slate-400">—</span>; const label = (p) => p.method === "OTHER" && o.source !== "POS" ? CHANNEL[o.source].label + " online" : p.method; return <div className="flex flex-wrap gap-1">{o.payments.filter((p) => p.amount > 0).map((p) => <span key={p.id} className="inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium" style={{ background: PM[p.method]?.bg || "#eee", color: PM[p.method]?.fg || "#333" }} title={p.referenceNo || ""}>{label(p)}{o.payments.filter((x) => x.amount > 0).length > 1 ? " " + inr(p.amount) : ""}</span>)}</div>; };
  return <div>
    <PageHead title="Orders" right={<Btn onClick={() => setPage("pos")}><Plus size={14} />New order</Btn>} />
    <div className="flex gap-2 mb-4 flex-wrap items-center">
      {["ALL", "ACTIVE", "COMPLETED", "CANCELLED"].map((s) => <button key={s} onClick={() => setStatus(s)} className={`px-3 py-1.5 rounded-full text-sm border ${status === s ? "text-white border-transparent" : "bg-white border-slate-300"}`} style={status === s ? { background: BRAND } : {}}>{s === "ALL" ? "All" : STATUS[s]?.label || "Active"}</button>)}
      <span className="mx-2 text-slate-300">|</span>
      {["ALL", "POS", "ZOMATO", "SWIGGY"].map((s) => <button key={s} onClick={() => setCh(s)} className={`px-3 py-1.5 rounded-full text-sm border ${ch === s ? "text-white border-transparent" : "bg-white border-slate-300"}`} style={ch === s ? { background: "#334155" } : {}}>{s === "ALL" ? "All channels" : s === "POS" ? "In-house" : CHANNEL[s].label}</button>)}
      <span className="mx-2 text-slate-300">|</span>
      {[["ALL", "Any mode"], ["CASH", "Cash"], ["CARD", "Card"], ["UPI", "UPI"], ["OTHER", "Online"], ["UNPAID", "Unpaid"]].map(([k, l]) => <button key={k} onClick={() => setPm(k)} className={`px-3 py-1.5 rounded-full text-sm border ${pm === k ? "text-white border-transparent" : "bg-white border-slate-300"}`} style={pm === k ? { background: "#6B21A8" } : {}}>{l}</button>)}
    </div>
    <div className="flex gap-4 mb-3 text-xs text-slate-600">{["CASH", "CARD", "UPI", "OTHER"].map((m) => { const v = shown.flatMap((o) => o.payments).filter((p) => p.method === m).reduce((s, p) => s + p.amount, 0); return v > 0 && <span key={m}><span className="inline-block h-2.5 w-2.5 rounded-sm mr-1 align-middle" style={{ background: PM[m].fg }} />{m === "OTHER" ? "Online" : m} {inr(v)}</span>; })}<span className="ml-auto">{shown.length} orders</span></div>
    <Table cols={["Order", "When", "Table / type", "Channel", "Items", "Total", "Status", "Payment", "Paid via"]} rows={shown.slice(0, 80).map((o) => [
      <button className="font-mono text-xs underline" onClick={() => setDetailOrder(o.id)}>{o.id.slice(-4).toUpperCase()}</button>,
      <span className="text-slate-500 text-xs">{new Date(o.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>,
      o.orderType === "DINE_IN" ? tables.find((t) => t.id === o.tableId)?.name : "Takeaway",
      o.source === "POS" ? <span className="text-xs text-slate-500">In-house</span> : <ChannelBadge source={o.source} />,
      <span className="text-slate-600 text-xs">{o.lines.map((l) => `${l.quantity}× ${l.name}`).join(", ")}</span>,
      <span className="font-medium">{inr(o.total)}</span>, <Pill s={o.status} small />, <Pill s={o.paymentStatus} small />, <PayMode o={o} />,
    ])} empty="No orders match these filters." />
  </div>;
}

/* -------------------------------------------------------------- Kitchen */
function Kitchen({ orders, tables, advanceLine, transition, simulateAggregator }) {
  const cols = [["CONFIRMED", "New"], ["PREPARING", "Preparing"], ["READY", "Ready"]];
  const queue = orders.filter((o) => ["CONFIRMED", "PREPARING", "READY"].includes(o.status)).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  return <div className="-m-6 p-6 min-h-[calc(100vh)]" style={{ background: "#0F1115", color: "#E5E7EB" }}>
    <div className="flex items-center justify-between mb-5"><div><h1 className="text-2xl font-semibold text-white">Kitchen display</h1><p className="text-sm text-slate-400">Owner view of the cook queue · polls every 3–5s in the real app</p></div><div className="flex gap-2"><Btn kind="secondary" size="sm" onClick={() => simulateAggregator("ZOMATO")}>+ Zomato test order</Btn><Btn kind="secondary" size="sm" onClick={() => simulateAggregator("SWIGGY")}>+ Swiggy test order</Btn></div></div>
    <div className="grid grid-cols-3 gap-4">
      {cols.map(([s, label]) => { const list = queue.filter((o) => o.status === s); return <div key={s}>
        <div className="flex items-center justify-between mb-3 px-1"><span className="font-semibold text-lg text-white">{label}</span><span className="text-3xl font-semibold" style={{ color: STATUS[s].bg }}>{list.length}</span></div>
        <div className="space-y-3">{list.length === 0 && <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-500">Empty</div>}
          {list.map((o) => { const mins = (Date.now() - new Date(o.createdAt)) / 60000; const aging = mins > 10 && s !== "READY"; return <div key={o.id} className="rounded-xl p-4" style={{ background: "#1B1F27", border: `2px solid ${aging ? "#EF4444" : s === "READY" ? "#22C55E" : "#2B3140"}` }}>
            <div className="flex items-center justify-between mb-2"><div className="flex items-center gap-2"><span className="text-2xl font-bold text-white">{o.tableId ? tables.find((t) => t.id === o.tableId)?.name : "TA"}</span><ChannelBadge source={o.source} /></div><div className="text-right"><div className="text-xs text-slate-400">KOT {o.id.slice(-4).toUpperCase()}</div><div className={`text-sm font-medium ${aging ? "text-red-400" : "text-slate-300"}`}>{ago(o.createdAt)}</div></div></div>
            <div className="space-y-1.5">{o.lines.map((l) => <button key={l.id} onClick={() => advanceLine(o.id, l.id)} className="w-full flex items-start justify-between text-left rounded-lg px-2 py-1.5 hover:bg-white/5"><div><div className="text-base"><span className="font-bold text-white">{l.quantity}×</span> {l.name}{l.variantName && <span className="text-slate-400"> ({l.variantName})</span>}</div>{l.modifierNames?.length > 0 && <div className="text-xs text-orange-300">+ {l.modifierNames.join(", ")}</div>}{l.notes && <div className="text-sm text-amber-300 font-medium">⚠ {l.notes}</div>}</div><Pill s={l.status || s} small /></button>)}</div>
            {o.notes && <div className="mt-2 text-sm text-amber-300">Order note: {o.notes}</div>}
            <div className="mt-3 flex gap-2">{s === "CONFIRMED" && <button onClick={() => transition(o.id, "PREPARING")} className="flex-1 rounded-lg py-2 font-semibold text-sm" style={{ background: "#F59E0B", color: "#111" }}>Accept → Preparing</button>}{s === "PREPARING" && <button onClick={() => o.lines.forEach((l) => l.status !== "READY" && advanceLine(o.id, l.id))} className="flex-1 rounded-lg py-2 font-semibold text-sm" style={{ background: "#22C55E", color: "#111" }}>All ready</button>}{s === "READY" && <div className="flex-1 text-center text-sm text-green-400 py-2">{o.source === "POS" ? "Waiting to be served" : "Waiting for rider pickup"}</div>}</div>
          </div>; })}
        </div></div>; })}
    </div>
  </div>;
}

/* ----------------------------------------------------------------- Menu */
function MenuPage({ items, setItems, categories, ingredients, toggleAvailability, log, notify, mappings }) {
  const [edit, setEdit] = useState(null);
  const [q, setQ] = useState("");
  const blank = { name: "", categoryId: categories[0]?.id, basePrice: 0, isAvailable: true, variants: [], modifiers: [], recipe: {} };
  const save = (f) => {
    if (!f.name || f.basePrice <= 0) return notify("Name required and price must be > 0", "err");
    if (f.id) { const before = items.find((i) => i.id === f.id); setItems((is) => is.map((i) => (i.id === f.id ? f : i))); if (before.basePrice !== f.basePrice) log("PRICE_CHANGE", "MenuItem", f.id, { basePrice: before.basePrice }, { basePrice: f.basePrice }); }
    else setItems((is) => [...is, { ...f, id: uid("m") }]);
    setEdit(null); notify("Menu item saved");
  };
  const del = (id) => { setItems((is) => is.filter((i) => i.id !== id)); log("MENU_DELETE", "MenuItem", id, items.find((i) => i.id === id), null); notify("Item soft-deleted"); };
  return <div>
    <PageHead title="Menu" sub={`${items.length} items · ${categories.length} categories`} right={<><div className="relative"><Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" /><input className={inputCls + " pl-8 w-52"} placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /></div><Btn onClick={() => setEdit(blank)}><Plus size={14} />Add item</Btn></>} />
    {categories.map((c) => { const list = items.filter((i) => i.categoryId === c.id && i.name.toLowerCase().includes(q.toLowerCase())); if (!list.length) return null; return <div key={c.id} className="mb-5"><div className="text-sm font-semibold mb-2">{c.name}</div>
      <Table cols={["Item", "Price", "Variants", "Add-ons", "Recipe", "Channels", "Available", ""]} rows={list.map((i) => [
        <span className="font-medium">{i.name}</span>, inr(i.basePrice), i.variants.map((v) => v.name).join(" / ") || "—", i.modifiers.map((m) => m.name).join(", ") || "—",
        <span className="text-xs text-slate-600">{Object.keys(i.recipe).length ? Object.entries(i.recipe).map(([k, v]) => `${ingredients.find((x) => x.id === k)?.name} ${v}${ingredients.find((x) => x.id === k)?.unit}`).join(", ") : <span className="text-amber-700">No recipe — stock won't auto-deduct</span>}</span>,
        <div className="flex gap-1">{mappings.filter((m) => m.menuItemId === i.id).map((m) => <ChannelBadge key={m.id} source={m.channel} />)}</div>,
        <button onClick={() => toggleAvailability(i.id)} className={`relative h-5 w-9 rounded-full transition-colors ${i.isAvailable ? "bg-emerald-500" : "bg-slate-300"}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${i.isAvailable ? "translate-x-4" : "translate-x-0.5"}`} /></button>,
        <div className="flex gap-1"><Btn size="sm" kind="ghost" onClick={() => setEdit(i)}>Edit</Btn><Btn size="sm" kind="ghost" onClick={() => del(i.id)}><Trash2 size={14} /></Btn></div>,
      ])} /></div>; })}
    {edit && <ItemEditor item={edit} categories={categories} ingredients={ingredients} onClose={() => setEdit(null)} onSave={save} />}
  </div>;
}
function ItemEditor({ item, categories, ingredients, onClose, onSave }) {
  const [f, setF] = useState(item);
  const set = (k, v) => setF({ ...f, [k]: v });
  return <Modal title={f.id ? "Edit item" : "Add item"} onClose={onClose} wide><div className="space-y-4">
    <div className="grid grid-cols-3 gap-3"><Field label="Name"><input className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} /></Field><Field label="Category"><select className={inputCls} value={f.categoryId} onChange={(e) => set("categoryId", e.target.value)}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field><Field label="Base price ₹"><input type="number" className={inputCls} value={f.basePrice} onChange={(e) => set("basePrice", +e.target.value)} /></Field></div>
    <div><div className="flex items-center justify-between mb-1.5"><span className="text-xs font-medium text-slate-600">Variants (price delta on top of base)</span><Btn size="sm" kind="ghost" onClick={() => set("variants", [...f.variants, { id: uid("v"), name: "", priceDelta: 0 }])}>+ Variant</Btn></div>{f.variants.map((v, i) => <div key={v.id} className="flex gap-2 mb-1.5"><input className={inputCls} placeholder="Half" value={v.name} onChange={(e) => set("variants", f.variants.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /><input type="number" className={inputCls + " w-28"} value={v.priceDelta} onChange={(e) => set("variants", f.variants.map((x, j) => (j === i ? { ...x, priceDelta: +e.target.value } : x)))} /><button onClick={() => set("variants", f.variants.filter((_, j) => j !== i))} className="text-slate-400"><X size={16} /></button></div>)}</div>
    <div><div className="flex items-center justify-between mb-1.5"><span className="text-xs font-medium text-slate-600">Add-ons</span><Btn size="sm" kind="ghost" onClick={() => set("modifiers", [...f.modifiers, { id: uid("mo"), name: "", priceDelta: 0 }])}>+ Add-on</Btn></div>{f.modifiers.map((v, i) => <div key={v.id} className="flex gap-2 mb-1.5"><input className={inputCls} placeholder="Extra cheese" value={v.name} onChange={(e) => set("modifiers", f.modifiers.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /><input type="number" className={inputCls + " w-28"} value={v.priceDelta} onChange={(e) => set("modifiers", f.modifiers.map((x, j) => (j === i ? { ...x, priceDelta: +e.target.value } : x)))} /><button onClick={() => set("modifiers", f.modifiers.filter((_, j) => j !== i))} className="text-slate-400"><X size={16} /></button></div>)}</div>
    <div><div className="text-xs font-medium text-slate-600 mb-1.5">Recipe — ingredient quantity consumed per 1 sold</div><div className="grid grid-cols-2 gap-2">{ingredients.map((ing) => <div key={ing.id} className="flex items-center gap-2 text-sm"><span className="flex-1 truncate">{ing.name}</span><input type="number" className={inputCls + " w-24 py-1"} value={f.recipe[ing.id] || ""} placeholder="0" onChange={(e) => { const r = { ...f.recipe }; if (+e.target.value > 0) r[ing.id] = +e.target.value; else delete r[ing.id]; set("recipe", r); }} /><span className="text-xs text-slate-500 w-6">{ing.unit}</span></div>)}</div></div>
    <Btn className="w-full" onClick={() => onSave(f)}>Save item</Btn>
  </div></Modal>;
}

/* ------------------------------------------------------------ Inventory */
function InventoryPage({ ingredients, txns, adjustStock, lowStock, items }) {
  const [adj, setAdj] = useState(null);
  const [tab, setTab] = useState("stock");
  const [qty, setQty] = useState(0); const [type, setType] = useState("WASTAGE"); const [reason, setReason] = useState("");
  const value = ingredients.reduce((s, i) => s + i.currentStock * i.costPerUnit, 0);
  return <div>
    <PageHead title="Inventory" sub="Stock is only ever changed through transactions — every movement has a reason" />
    <div className="grid grid-cols-3 gap-3 mb-5"><KPI label="Stock value" value={inr(value)} sub="current stock × cost" /><KPI label="Low stock" value={lowStock.length} sub={lowStock.map((i) => i.name).join(", ") || "none"} /><KPI label="Transactions" value={txns.length} sub="this session" /></div>
    <div className="flex gap-2 mb-4">{[["stock", "Ingredients"], ["txns", "Stock transactions"]].map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`px-3 py-1.5 rounded-full text-sm border ${tab === k ? "text-white border-transparent" : "bg-white border-slate-300"}`} style={tab === k ? { background: BRAND } : {}}>{l}</button>)}</div>
    {tab === "stock" ? <Table cols={["Ingredient", "Stock", "Reorder at", "Cost / unit", "Used in", "Status", ""]} rows={ingredients.map((i) => [
      <span className="font-medium">{i.name}</span>, <span className="font-mono">{i.currentStock.toLocaleString("en-IN")} {i.unit}</span>, `${i.reorderThreshold} ${i.unit}`, inr(i.costPerUnit) + "/" + i.unit,
      <span className="text-xs text-slate-500">{items.filter((m) => m.recipe[i.id]).map((m) => m.name).join(", ") || "—"}</span>,
      i.currentStock < i.reorderThreshold ? <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">Low stock</span> : <span className="text-xs text-slate-500">OK</span>,
      <Btn size="sm" kind="ghost" onClick={() => { setAdj(i); setQty(0); setReason(""); }}>Adjust</Btn>,
    ])} /> : <Table cols={["When", "Ingredient", "Type", "Qty", "Reason / ref", "By"]} rows={txns.map((t) => [<span className="text-xs text-slate-500">{new Date(t.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>, ingredients.find((i) => i.id === t.ingredientId)?.name, <span className="text-xs font-mono">{t.type}</span>, <span className={t.quantity < 0 ? "text-red-600" : "text-emerald-700"}>{t.quantity > 0 ? "+" : ""}{t.quantity}</span>, <span className="text-xs">{t.reason || t.orderId?.slice(-4).toUpperCase() || t.purchaseId?.slice(-4).toUpperCase() || ""}</span>, t.by])} empty="No stock movements yet. Complete an order or record a purchase." />}
    {adj && <Modal title={`Adjust — ${adj.name}`} onClose={() => setAdj(null)}><div className="space-y-3">
      <div className="text-sm text-slate-600">Current: <b>{adj.currentStock} {adj.unit}</b></div>
      <Field label="Type"><select className={inputCls} value={type} onChange={(e) => setType(e.target.value)}><option value="WASTAGE">Wastage (−)</option><option value="MANUAL_ADJUSTMENT">Manual adjustment (±)</option></select></Field>
      <Field label={`Quantity (${adj.unit}) — negative to remove`}><input type="number" className={inputCls} value={qty || ""} onChange={(e) => setQty(+e.target.value)} /></Field>
      <Field label="Reason (required)"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <Btn className="w-full" disabled={!qty || reason.length < 3} onClick={() => { adjustStock(adj.id, type === "WASTAGE" ? -Math.abs(qty) : qty, type, reason); setAdj(null); }}>Save adjustment</Btn>
    </div></Modal>}
  </div>;
}

/* ------------------------------------------------------------ Purchases */
function PurchasesPage({ suppliers, setSuppliers, purchases, ingredients, createPurchase, notify }) {
  const [tab, setTab] = useState("purchases");
  const [neu, setNeu] = useState(false);
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id);
  const [lines, setLines] = useState([{ ingredientId: ingredients[0]?.id, quantity: 0, unitCost: ingredients[0]?.costPerUnit }]);
  const [ns, setNs] = useState({ name: "", contactName: "", phone: "" });
  const [addSup, setAddSup] = useState(false);
  const total = lines.reduce((s, l) => s + l.quantity * l.unitCost, 0);
  return <div>
    <PageHead title="Suppliers & Purchases" right={<><Btn kind="secondary" onClick={() => setAddSup(true)}><Plus size={14} />Supplier</Btn><Btn onClick={() => setNeu(true)}><Plus size={14} />Record purchase</Btn></>} />
    <div className="flex gap-2 mb-4">{[["purchases", "Purchases"], ["suppliers", "Suppliers"]].map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`px-3 py-1.5 rounded-full text-sm border ${tab === k ? "text-white border-transparent" : "bg-white border-slate-300"}`} style={tab === k ? { background: BRAND } : {}}>{l}</button>)}</div>
    {tab === "purchases" ? <Table cols={["Date", "Supplier", "Items", "Total", "By"]} rows={purchases.map((p) => [new Date(p.date).toLocaleDateString("en-IN"), suppliers.find((s) => s.id === p.supplierId)?.name, <span className="text-xs">{p.lines.map((l) => `${ingredients.find((i) => i.id === l.ingredientId)?.name} ${l.quantity}`).join(", ")}</span>, <b>{inr(p.total)}</b>, p.by])} empty="No purchases recorded yet. Recording one auto-restocks the ingredients." />
      : <Table cols={["Supplier", "Contact", "Phone", "Purchases"]} rows={suppliers.map((s) => [<b>{s.name}</b>, s.contactName, s.phone, purchases.filter((p) => p.supplierId === s.id).length])} />}
    {neu && <Modal title="Record purchase" onClose={() => setNeu(false)} wide><div className="space-y-3">
      <Field label="Supplier"><select className={inputCls} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
      {lines.map((l, i) => <div key={i} className="grid grid-cols-[1fr_100px_110px_28px] gap-2 items-center"><select className={inputCls} value={l.ingredientId} onChange={(e) => { const ing = ingredients.find((x) => x.id === e.target.value); setLines(lines.map((x, j) => (j === i ? { ...x, ingredientId: ing.id, unitCost: ing.costPerUnit } : x))); }}>{ingredients.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.unit})</option>)}</select><input type="number" className={inputCls} placeholder="Qty" value={l.quantity || ""} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, quantity: +e.target.value } : x)))} /><input type="number" step="0.01" className={inputCls} placeholder="₹/unit" value={l.unitCost} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, unitCost: +e.target.value } : x)))} /><button onClick={() => setLines(lines.filter((_, j) => j !== i))} className="text-slate-400"><X size={16} /></button></div>)}
      <Btn size="sm" kind="ghost" onClick={() => setLines([...lines, { ingredientId: ingredients[0].id, quantity: 0, unitCost: ingredients[0].costPerUnit }])}>+ Line</Btn>
      <div className="flex justify-between font-semibold border-t border-slate-100 pt-2"><span>Total</span><span>{inr(total)}</span></div>
      <Btn className="w-full" disabled={!lines.some((l) => l.quantity > 0)} onClick={() => { createPurchase(supplierId, lines.filter((l) => l.quantity > 0)); setNeu(false); setLines([{ ingredientId: ingredients[0].id, quantity: 0, unitCost: ingredients[0].costPerUnit }]); }}>Save — stock in</Btn>
    </div></Modal>}
    {addSup && <Modal title="Add supplier" onClose={() => setAddSup(false)}><div className="space-y-3"><Field label="Name"><input className={inputCls} value={ns.name} onChange={(e) => setNs({ ...ns, name: e.target.value })} /></Field><Field label="Contact"><input className={inputCls} value={ns.contactName} onChange={(e) => setNs({ ...ns, contactName: e.target.value })} /></Field><Field label="Phone"><input className={inputCls} value={ns.phone} onChange={(e) => setNs({ ...ns, phone: e.target.value })} /></Field><Btn className="w-full" disabled={!ns.name} onClick={() => { setSuppliers((s) => [...s, { id: uid("sp"), ...ns }]); setAddSup(false); notify("Supplier added"); }}>Save</Btn></div></Modal>}
  </div>;
}

/* ------------------------------------------------------------- Expenses */
function ExpensesPage({ expenses, setExpenses, notify }) {
  const [f, setF] = useState({ category: "Utilities", amount: 0, note: "" });
  const [open, setOpen] = useState(false);
  const cats = ["Rent", "Utilities", "Salaries", "Maintenance", "Marketing", "Misc"];
  const byCat = cats.map((c) => ({ c, v: expenses.filter((e) => e.category === c).reduce((s, e) => s + e.amount, 0) })).filter((x) => x.v > 0);
  return <div>
    <PageHead title="Expenses" sub="Non-inventory costs" right={<Btn onClick={() => setOpen(true)}><Plus size={14} />Add expense</Btn>} />
    <div className="flex gap-3 mb-5 flex-wrap">{byCat.map((x) => <KPI key={x.c} label={x.c} value={inr(x.v)} />)}</div>
    <Table cols={["Date", "Category", "Note", "Amount", ""]} rows={[...expenses].sort((a, b) => new Date(b.date) - new Date(a.date)).map((e) => [new Date(e.date).toLocaleDateString("en-IN"), e.category, e.note, <b>{inr(e.amount)}</b>, <Btn size="sm" kind="ghost" onClick={() => setExpenses((x) => x.filter((y) => y.id !== e.id))}><Trash2 size={14} /></Btn>])} />
    {open && <Modal title="Add expense" onClose={() => setOpen(false)}><div className="space-y-3"><Field label="Category"><select className={inputCls} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{cats.map((c) => <option key={c}>{c}</option>)}</select></Field><Field label="Amount ₹"><input type="number" className={inputCls} value={f.amount || ""} onChange={(e) => setF({ ...f, amount: +e.target.value })} /></Field><Field label="Note"><input className={inputCls} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field><Btn className="w-full" disabled={f.amount <= 0} onClick={() => { setExpenses((x) => [{ id: uid("e"), ...f, date: now() }, ...x]); setOpen(false); notify("Expense saved"); }}>Save</Btn></div></Modal>}
  </div>;
}

/* ---------------------------------------------------------------- Staff */
function StaffPage({ staff, setStaff, role, log, notify }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: "", email: "", role: "WAITER" });
  const canCreate = role === "OWNER" ? ["OWNER", "MANAGER", "CASHIER", "WAITER", "KITCHEN"] : ["CASHIER", "WAITER", "KITCHEN"];
  const toggle = (u) => { if (role === "MANAGER" && ["OWNER", "MANAGER"].includes(u.role)) return notify("Managers can't change Owner/Manager accounts (403)", "err"); setStaff((s) => s.map((x) => (x.id === u.id ? { ...x, isActive: !x.isActive } : x))); log(u.isActive ? "STAFF_DEACTIVATE" : "STAFF_ACTIVATE", "User", u.id, { isActive: u.isActive }, { isActive: !u.isActive }); };
  return <div>
    <PageHead title="Staff" sub={role === "MANAGER" ? "As Manager you can manage Cashier, Waiter and Kitchen accounts only" : "Full account control"} right={<Btn onClick={() => setOpen(true)}><Plus size={14} />Add staff</Btn>} />
    <Table cols={["Name", "Email", "Role", "Status", ""]} rows={staff.map((u) => [<b>{u.name}</b>, <span className="text-slate-500">{u.email}</span>, <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100">{u.role}</span>, u.isActive ? <span className="text-emerald-700 text-xs font-medium">Active</span> : <span className="text-slate-400 text-xs">Inactive</span>, <Btn size="sm" kind="ghost" onClick={() => toggle(u)}>{u.isActive ? "Deactivate" : "Reactivate"}</Btn>])} />
    {open && <Modal title="Add staff account" onClose={() => setOpen(false)}><div className="space-y-3"><Field label="Name"><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Email"><input className={inputCls} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field><Field label="Role"><select className={inputCls} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{canCreate.map((r) => <option key={r}>{r}</option>)}</select></Field><Btn className="w-full" disabled={!f.name || !f.email} onClick={() => { setStaff((s) => [...s, { id: uid("u"), ...f, isActive: true }]); log("STAFF_CREATE", "User", "new", null, f); setOpen(false); notify("Account created — temporary password emailed"); }}>Create account</Btn></div></Modal>}
  </div>;
}

/* -------------------------------------------------------------- Reports */
function ReportsPage({ orders, expenses, ingredients, txns, items }) {
  const [tab, setTab] = useState("sales");
  const [range, setRange] = useState(7);
  const from = daysAgo(range - 1, 0);
  const done = orders.filter((o) => o.status === "COMPLETED" && new Date(o.createdAt) >= from);
  const rev = done.reduce((s, o) => s + o.total, 0);
  const tax = done.reduce((s, o) => s + o.taxAmount, 0);
  const disc = done.reduce((s, o) => s + (o.discountAmount || 0), 0);
  const byMethod = ["CASH", "CARD", "UPI", "OTHER"].map((m) => ({ m, v: done.flatMap((o) => o.payments).filter((p) => p.method === m).reduce((s, p) => s + p.amount, 0) }));
  const byType = [["DINE_IN", "Dine in"], ["TAKEAWAY", "Takeaway"]].map(([t, l]) => ({ l, n: done.filter((o) => o.orderType === t && o.source === "POS").length, v: done.filter((o) => o.orderType === t && o.source === "POS").reduce((s, o) => s + o.total, 0) }));
  const bySrc = ["POS", "ZOMATO", "SWIGGY"].map((s) => ({ s, n: done.filter((o) => o.source === s).length, v: done.filter((o) => o.source === s).reduce((a, o) => a + o.total, 0) }));
  const perf = Object.values(done.flatMap((o) => o.lines).reduce((acc, l) => { acc[l.name] = acc[l.name] || { name: l.name, qty: 0, rev: 0 }; acc[l.name].qty += l.quantity; acc[l.name].rev += l.quantity * l.unitPrice; return acc; }, {})).sort((a, b) => b.rev - a.rev);
  const exp = expenses.filter((e) => new Date(e.date) >= from);
  const expTotal = exp.reduce((s, e) => s + e.amount, 0);
  const cogs = done.flatMap((o) => o.lines).reduce((s, l) => { const it = items.find((i) => i.id === l.menuItemId); return s + Object.entries(it?.recipe || {}).reduce((a, [k, q]) => a + q * l.quantity * (ingredients.find((x) => x.id === k)?.costPerUnit || 0), 0); }, 0);
  const rangeSel = <select className={inputCls + " w-auto"} value={range} onChange={(e) => setRange(+e.target.value)}><option value={1}>Today</option><option value={7}>Last 7 days</option><option value={14}>Last 14 days</option><option value={30}>Last 30 days</option></select>;
  return <div>
    <PageHead title="Reports" right={<>{rangeSel}<Btn kind="secondary" onClick={() => { const csv = ["item,qty,revenue", ...perf.map((p) => `${p.name},${p.qty},${p.rev}`)].join("\n"); const a = document.createElement("a"); a.href = "data:text/csv," + encodeURIComponent(csv); a.download = "menu-performance.csv"; a.click(); }}>Export CSV</Btn></>} />
    <div className="flex gap-2 mb-4">{[["sales", "Sales"], ["menu", "Menu performance"], ["inventory", "Inventory"], ["pnl", "Expenses & P&L"]].map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`px-3 py-1.5 rounded-full text-sm border ${tab === k ? "text-white border-transparent" : "bg-white border-slate-300"}`} style={tab === k ? { background: BRAND } : {}}>{l}</button>)}</div>
    {tab === "sales" && <div>
      <div className="grid grid-cols-4 gap-3 mb-5"><KPI label="Revenue" value={inr(rev)} /><KPI label="Orders" value={done.length} /><KPI label="Avg order value" value={inr(done.length ? rev / done.length : 0)} /><KPI label="GST collected" value={inr(tax)} sub={`discounts ${inr(disc)}`} /></div>
      <div className="grid md:grid-cols-3 gap-4">
        <Card className="p-4"><div className="text-sm font-medium mb-2">By payment method</div>{byMethod.map((b) => <div key={b.m} className="flex justify-between text-sm py-1"><span>{b.m}</span><b>{inr(b.v)}</b></div>)}</Card>
        <Card className="p-4"><div className="text-sm font-medium mb-2">By order type (in-house)</div>{byType.map((b) => <div key={b.l} className="flex justify-between text-sm py-1"><span>{b.l} <span className="text-slate-400">({b.n})</span></span><b>{inr(b.v)}</b></div>)}</Card>
        <Card className="p-4"><div className="text-sm font-medium mb-2">By channel</div>{bySrc.map((b) => <div key={b.s} className="flex justify-between text-sm py-1"><span>{b.s === "POS" ? "In-house" : CHANNEL[b.s].label} <span className="text-slate-400">({b.n})</span></span><b>{inr(b.v)}</b></div>)}</Card>
      </div></div>}
    {tab === "menu" && <Table cols={["#", "Item", "Qty sold", "Revenue", "Share"]} rows={perf.map((p, i) => [i + 1, <b>{p.name}</b>, p.qty, inr(p.rev), <div className="flex items-center gap-2"><div className="h-2 rounded bg-orange-200 w-32"><div className="h-2 rounded" style={{ width: `${(p.rev / (perf[0]?.rev || 1)) * 100}%`, background: BRAND }} /></div><span className="text-xs text-slate-500">{((p.rev / (rev || 1)) * 100).toFixed(1)}%</span></div>])} />}
    {tab === "inventory" && <Table cols={["Ingredient", "Current", "Consumed (session)", "Wastage (session)", "Purchased (session)", "Value"]} rows={ingredients.map((i) => { const t = txns.filter((x) => x.ingredientId === i.id); const sum = (ty) => Math.abs(t.filter((x) => x.type === ty).reduce((s, x) => s + x.quantity, 0)); return [<b>{i.name}</b>, `${i.currentStock} ${i.unit}`, sum("SALE_DEDUCTION"), sum("WASTAGE"), sum("PURCHASE_IN"), inr(i.currentStock * i.costPerUnit)]; })} />}
    {tab === "pnl" && <div>
      <div className="grid grid-cols-4 gap-3 mb-5"><KPI label="Revenue" value={inr(rev)} /><KPI label="Food cost (recipe-based)" value={inr(cogs)} sub={`${rev ? ((cogs / rev) * 100).toFixed(1) : 0}% of revenue`} /><KPI label="Expenses" value={inr(expTotal)} /><KPI label="Gross profit" value={inr(rev - cogs - expTotal)} sub="revenue − food cost − expenses" /></div>
      <Table cols={["Date", "Category", "Note", "Amount"]} rows={exp.map((e) => [new Date(e.date).toLocaleDateString("en-IN"), e.category, e.note, <b>{inr(e.amount)}</b>])} empty="No expenses in this range." />
    </div>}
  </div>;
}

/* ------------------------------------------------------------ Audit log */
function AuditPage({ audit, role }) {
  const shown = role === "OWNER" ? audit : audit.filter((a) => !["REFUND", "PRICE_CHANGE"].includes(a.action) || a.user === "Priya Nair");
  return <div>
    <PageHead title="Audit log" sub={role === "OWNER" ? "Every sensitive write, with before/after" : "Manager view — own actions + operational entries"} />
    <Table cols={["When", "User", "Action", "Entity", "Before → After"]} rows={shown.map((a) => [<span className="text-xs text-slate-500">{new Date(a.at).toLocaleTimeString("en-IN")}</span>, a.user, <span className="font-mono text-xs">{a.action}</span>, <span className="text-xs">{a.entityType} · {String(a.entityId).slice(-6)}</span>, <span className="font-mono text-[11px] text-slate-600">{a.before ? JSON.stringify(a.before) : "—"} → {a.after ? JSON.stringify(a.after) : "—"}</span>])} empty="No logged actions yet. Cancel an order, change a price, adjust stock…" />
  </div>;
}

/* ------------------------------------------------------------- Settings */
function SettingsPage({ settings, setSettings, sections, setSections, notify, log }) {
  const [f, setF] = useState(settings);
  const [sec, setSec] = useState("");
  return <div>
    <PageHead title="Settings" sub="Owner only — changes here affect every bill from now on (past orders keep their snapshot)" />
    <div className="grid md:grid-cols-2 gap-4">
      <Card className="p-5 space-y-3"><div className="font-medium text-sm">Restaurant profile</div><Field label="Name"><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Address"><input className={inputCls} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field><Field label="GSTIN"><input className={inputCls} value={f.gstin} onChange={(e) => setF({ ...f, gstin: e.target.value })} /></Field></Card>
      <Card className="p-5 space-y-3"><div className="font-medium text-sm">Billing</div><Field label="GST rate %"><input type="number" className={inputCls} value={f.taxRate} onChange={(e) => setF({ ...f, taxRate: +e.target.value })} /></Field><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.taxInclusive} onChange={(e) => setF({ ...f, taxInclusive: e.target.checked })} />Menu prices are tax-inclusive</label><Field label="Service charge %"><input type="number" className={inputCls} value={f.serviceChargeRate} onChange={(e) => setF({ ...f, serviceChargeRate: +e.target.value })} /></Field><Field label="Cashier discount cap %"><input type="number" className={inputCls} value={f.cashierCap} onChange={(e) => setF({ ...f, cashierCap: +e.target.value })} /></Field><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.autoAcceptAggregator} onChange={(e) => setF({ ...f, autoAcceptAggregator: e.target.checked })} />Auto-accept Zomato/Swiggy orders</label></Card>
      <Card className="p-5 space-y-3"><div className="font-medium text-sm">Table sections</div>{sections.map((s) => <div key={s.id} className="flex items-center justify-between text-sm py-1 border-b border-slate-100"><span>{s.name}</span></div>)}<div className="flex gap-2"><input className={inputCls} placeholder="New section" value={sec} onChange={(e) => setSec(e.target.value)} /><Btn kind="secondary" disabled={!sec} onClick={() => { setSections((x) => [...x, { id: uid("s"), name: sec }]); setSec(""); }}>Add</Btn></div></Card>
    </div>
    <div className="mt-4"><Btn onClick={() => { log("SETTINGS_CHANGE", "Restaurant", "r1", settings, f); setSettings(f); notify("Settings saved"); }}>Save changes</Btn></div>
  </div>;
}

/* ------------------------------------------------------- Channel mapping */
function MappingPage({ mappings, setMappings, items, notify }) {
  const [add, setAdd] = useState(false);
  const [f, setF] = useState({ menuItemId: items[0]?.id, channel: "ZOMATO", externalItemId: "", channelPrice: "" });
  return <div>
    <PageHead title="Channel mapping" sub="Link menu items to their Zomato / Swiggy catalog IDs; out-of-stock toggles propagate here automatically" right={<Btn onClick={() => setAdd(true)}><Plus size={14} />Map item</Btn>} />
    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900 mb-4">Partner approval status: <b>pending</b> — Zomato POS-partner application and Swiggy application both submitted. This screen works against sandbox data until approval lands.</div>
    <Table cols={["Menu item", "Channel", "External ID", "Channel price", "Live on platform", ""]} rows={mappings.map((m) => { const it = items.find((i) => i.id === m.menuItemId); return [<b>{it?.name}</b>, <ChannelBadge source={m.channel} />, <span className="font-mono text-xs">{m.externalItemId}</span>, m.channelPrice ? inr(m.channelPrice) : <span className="text-slate-400">base {inr(it?.basePrice)}</span>, <button onClick={() => setMappings((ms) => ms.map((x) => (x.id === m.id ? { ...x, isActive: !x.isActive } : x)))} className={`relative h-5 w-9 rounded-full ${m.isActive ? "bg-emerald-500" : "bg-slate-300"}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${m.isActive ? "translate-x-4" : "translate-x-0.5"}`} /></button>, <Btn size="sm" kind="ghost" onClick={() => setMappings((ms) => ms.filter((x) => x.id !== m.id))}><Trash2 size={14} /></Btn>]; })} />
    {add && <Modal title="Map item to channel" onClose={() => setAdd(false)}><div className="space-y-3"><Field label="Menu item"><select className={inputCls} value={f.menuItemId} onChange={(e) => setF({ ...f, menuItemId: e.target.value })}>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></Field><Field label="Channel"><select className={inputCls} value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value })}><option>ZOMATO</option><option>SWIGGY</option></select></Field><Field label="External item ID"><input className={inputCls} value={f.externalItemId} onChange={(e) => setF({ ...f, externalItemId: e.target.value })} placeholder="ZM-10099" /></Field><Field label="Channel price (optional, commission-adjusted)"><input type="number" className={inputCls} value={f.channelPrice} onChange={(e) => setF({ ...f, channelPrice: e.target.value })} /></Field><Btn className="w-full" disabled={!f.externalItemId || mappings.some((m) => m.channel === f.channel && m.externalItemId === f.externalItemId)} onClick={() => { setMappings((ms) => [...ms, { id: uid("cm"), ...f, channelPrice: f.channelPrice ? +f.channelPrice : null, isActive: true }]); setAdd(false); notify("Mapping saved"); }}>Save mapping</Btn></div></Modal>}
  </div>;
}
