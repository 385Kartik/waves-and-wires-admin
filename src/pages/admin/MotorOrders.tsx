// Motor is sold offline: order is typed in here, then invoiced, and returns are taken from here.
import { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Search, X, Eye, Trash2, Package, FileText, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { apiClient } from '@/api/client';

const STATUSES = ['all', 'confirmed', 'shipped', 'delivered', 'cancelled', 'refunded'];
const METHODS = [
  ['cash', 'Cash'], ['upi', 'UPI'], ['bank_transfer', 'Bank Transfer'], ['cheque', 'Cheque'], ['card', 'Card'],
];
const STATUS_COLORS: Record<string, string> = {
  confirmed: 'bg-blue-50 text-blue-700',
  shipped: 'bg-indigo-50 text-indigo-700',
  delivered: 'bg-emerald-50 text-emerald-700',
  cancelled: 'bg-red-50 text-red-700',
  refunded: 'bg-zinc-100 text-zinc-600',
};

const INR = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const statusLabel = (s: string) => (s === 'cancelled' ? 'returned' : s);
const closed = (o: any) => o.status === 'cancelled' || o.status === 'refunded';
const invoiceUrl = (o: any) => `/api/invoices/order/${o.order_number}/view`;
const creditNoteUrl = (o: any) => `/api/credit-notes/order/${o.order_number}/view`;

const input = 'w-full bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100';
const label = 'text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-1 block';

const emptyCustomer = { full_name: '', phone: '', email: '', gstin: '', address_line_1: '', city: '', state: 'Maharashtra', postal_code: '' };
const emptyLine = { product_id: '', quantity: '1', price: '' };

function NewOrder({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [products, setProducts] = useState<any[]>([]);
  const [customer, setCustomer] = useState(emptyCustomer);
  const [lines, setLines] = useState([{ ...emptyLine }]);
  const [extra, setExtra] = useState({ discount: '', shipping: '', payment_method: 'cash', payment_status: 'pending', payment_ref: '', notes: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiClient.get('/products', { params: { is_active: true } })
      .then((res: any) => setProducts(res.data ?? []))
      .catch((err: any) => toast.error(err.message || 'Could not load products'));
  }, []);

  const setLine = (i: number, patch: Partial<typeof emptyLine>) =>
    setLines((prev) => prev.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const subtotal = lines.reduce((sum, l) => sum + (Number(l.price) || 0) * (Number(l.quantity) || 0), 0);
  const taxable = Math.max(0, subtotal - (Number(extra.discount) || 0) + (Number(extra.shipping) || 0));
  const gst = Math.round(taxable * 18) / 100;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.post('/orders/manual', { customer, items: lines, ...extra });
      toast.success('Order created');
      onCreated();
    } catch (err: any) {
      toast.error(err.message || 'Could not create order');
    } finally {
      setSaving(false);
    }
  }

  const field = (key: keyof typeof emptyCustomer, text: string, required = false) => (
    <div>
      <label className={label}>{text}{required && ' *'}</label>
      <input className={input} required={required} value={customer[key]}
        onChange={(e) => setCustomer({ ...customer, [key]: e.target.value })} />
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="flex-1 bg-black/40" onClick={onClose} />
      <form onSubmit={save} className="w-full max-w-2xl bg-white h-full overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 sticky top-0 bg-white z-10">
          <h2 className="font-bold text-zinc-900">New Motor Order</h2>
          <button type="button" onClick={onClose} className="p-2 rounded-xl hover:bg-zinc-100 text-zinc-500"><X className="h-4 w-4" /></button>
        </div>

        <div className="p-6 space-y-6">
          <section className="grid grid-cols-2 gap-3">
            {field('full_name', 'Customer name', true)}
            {field('phone', 'Phone', true)}
            {field('email', 'Email')}
            {field('gstin', 'Customer GSTIN')}
            <div className="col-span-2">{field('address_line_1', 'Address')}</div>
            {field('city', 'City')}
            {field('state', 'State', true)}
            {field('postal_code', 'Pincode')}
          </section>

          <section className="space-y-2">
            <p className="text-xs font-bold text-zinc-700 uppercase tracking-wide">Products</p>
            {products.length === 0 && (
              <p className="text-xs text-amber-700 bg-amber-50 rounded-xl p-3">No motor product yet. Add one in the Products tab first.</p>
            )}
            {lines.map((line, i) => (
              <div key={i} className="grid grid-cols-[1fr_80px_120px_32px] gap-2 items-end">
                <div>
                  <label className={label}>Product</label>
                  <select className={input} required value={line.product_id}
                    onChange={(e) => setLine(i, { product_id: e.target.value, price: String(products.find((p) => p.id === e.target.value)?.price ?? '') })}>
                    <option value="">Select…</option>
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name} (stock {p.stock})</option>)}
                  </select>
                </div>
                <div>
                  <label className={label}>Qty</label>
                  <input className={input} type="number" min={1} step={1} required value={line.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} />
                </div>
                <div>
                  <label className={label}>Rate (without GST)</label>
                  <input className={input} type="number" min={0.01} step="0.01" required value={line.price} onChange={(e) => setLine(i, { price: e.target.value })} />
                </div>
                <button type="button" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))}
                  className="h-9 flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-600 disabled:opacity-30"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <button type="button" onClick={() => setLines([...lines, { ...emptyLine }])} className="text-xs font-bold text-sky-700 flex items-center gap-1">
              <Plus className="h-3.5 w-3.5" /> Add product
            </button>
          </section>

          <section className="grid grid-cols-2 gap-3">
            <div>
              <label className={label}>Discount (₹)</label>
              <input className={input} type="number" min={0} step="0.01" value={extra.discount} onChange={(e) => setExtra({ ...extra, discount: e.target.value })} />
            </div>
            <div>
              <label className={label}>Shipping (₹)</label>
              <input className={input} type="number" min={0} step="0.01" value={extra.shipping} onChange={(e) => setExtra({ ...extra, shipping: e.target.value })} />
            </div>
            <div>
              <label className={label}>Payment mode</label>
              <select className={input} value={extra.payment_method} onChange={(e) => setExtra({ ...extra, payment_method: e.target.value })}>
                {METHODS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className={label}>Payment status</label>
              <select className={input} value={extra.payment_status} onChange={(e) => setExtra({ ...extra, payment_status: e.target.value })}>
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
              </select>
            </div>
            <div>
              <label className={label}>Payment ref / UTR</label>
              <input className={input} value={extra.payment_ref} onChange={(e) => setExtra({ ...extra, payment_ref: e.target.value })} />
            </div>
            <div>
              <label className={label}>Notes</label>
              <input className={input} value={extra.notes} onChange={(e) => setExtra({ ...extra, notes: e.target.value })} />
            </div>
          </section>

          <section className="bg-zinc-50 rounded-2xl p-4 text-sm space-y-1">
            <div className="flex justify-between text-zinc-500"><span>Subtotal</span><span>{INR(subtotal)}</span></div>
            <div className="flex justify-between text-zinc-500"><span>GST 18%</span><span>{INR(gst)}</span></div>
            <div className="flex justify-between font-bold text-zinc-900 border-t border-zinc-200 pt-1"><span>Total</span><span>{INR(taxable + gst)}</span></div>
          </section>

          <button type="submit" disabled={saving} className="w-full bg-sky-600 hover:bg-sky-700 text-white py-3 rounded-xl text-sm font-bold disabled:opacity-50">
            {saving ? 'Saving…' : 'Create Order'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function MotorOrders() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res: any = await apiClient.get('/orders');
      setOrders(res.data ?? []);
    } catch (err: any) {
      toast.error(err.message || 'Could not load orders');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const selected = orders.find((o) => o._id === selectedId);
  const needle = search.trim().toLowerCase();
  const visible = orders.filter((o) =>
    (status === 'all' || o.status === status) &&
    (!needle || [o.order_number, o.shipping_address?.full_name, o.shipping_address?.phone].some((v) => String(v ?? '').toLowerCase().includes(needle))));

  async function run(action: () => Promise<any>, done: string) {
    setBusy(true);
    try {
      const res: any = await action();
      toast.success(res?.message && res.message !== 'Action successful' ? res.message : done);
      setReason('');
    } catch (err: any) {
      toast.error(err.message || 'Something went wrong');
    } finally {
      await load();
      setBusy(false);
    }
  }

  function returnOrder(o: any) {
    if (!reason.trim()) return toast.error('Write the reason for return');
    if (!window.confirm(`Return order ${o.order_number}? Stock will be added back and the invoice gets a credit note.`)) return;
    run(() => apiClient.post(`/orders/${o._id}/return`, { reason }), 'Order returned');
  }

  const actionButton = 'w-full py-2.5 rounded-xl text-sm font-bold border disabled:opacity-50';

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Motor Orders</h1>
          <p className="text-sm text-zinc-500">{orders.length} total</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="flex items-center gap-2 text-sm font-medium text-zinc-600 bg-white border border-zinc-200 rounded-xl px-3.5 py-2 hover:bg-zinc-50">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button onClick={() => setCreating(true)} className="flex items-center gap-2 text-sm font-bold text-white bg-sky-600 hover:bg-sky-700 rounded-xl px-4 py-2">
            <Plus className="h-4 w-4" /> New Order
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Order #, name, phone…"
            className="w-full pl-9 pr-4 py-2 text-sm border border-zinc-200 rounded-xl bg-white outline-none focus:ring-2 focus:ring-sky-200" />
        </div>
        <div className="flex gap-1 flex-wrap">
          {STATUSES.map((s) => (
            <button key={s} onClick={() => setStatus(s)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize ${status === s ? 'bg-zinc-900 text-white' : 'bg-white border border-zinc-200 text-zinc-600'}`}>
              {statusLabel(s)}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-zinc-400">Loading orders…</div>
        ) : visible.length === 0 ? (
          <div className="p-12 text-center"><Package className="mx-auto h-8 w-8 text-zinc-300 mb-2" /><p className="text-sm text-zinc-400">No orders found</p></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-100 bg-zinc-50/50">
                  {['Order #', 'Customer', 'Status', 'Payment', 'Invoice', 'Total', 'Date', ''].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-zinc-500 uppercase whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((o) => (
                  <tr key={o._id} className="border-b border-zinc-50 hover:bg-zinc-50/50">
                    <td className="px-4 py-3 font-bold text-sky-700 whitespace-nowrap">#{o.order_number}</td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-semibold text-zinc-800">{o.shipping_address?.full_name}</p>
                      <p className="text-[11px] text-zinc-400">{o.shipping_address?.phone}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-[10px] font-bold px-2 py-1 rounded-full uppercase ${STATUS_COLORS[o.status] ?? ''}`}>{statusLabel(o.status)}</span>
                    </td>
                    <td className="px-4 py-3 text-xs capitalize text-zinc-600">{o.payment_status}</td>
                    <td className="px-4 py-3 text-[11px] font-mono whitespace-nowrap">
                      {o.invoice_number
                        ? <a href={invoiceUrl(o)} target="_blank" rel="noopener noreferrer" className="text-sky-700 font-bold hover:underline">{o.invoice_number}</a>
                        : <span className="text-zinc-400">Not made</span>}
                    </td>
                    <td className="px-4 py-3 font-bold text-zinc-800">{INR(o.total)}</td>
                    <td className="px-4 py-3 text-zinc-400 text-[11px] whitespace-nowrap">{format(new Date(o.created_at), 'dd MMM, h:mm a')}</td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => { setSelectedId(o._id); setReason(''); }} title="Open order" aria-label={`Open ${o.order_number}`} className="p-1.5 hover:bg-zinc-100 rounded-lg">
                        <Eye className="h-4 w-4 text-zinc-500" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {creating && <NewOrder onClose={() => setCreating(false)} onCreated={() => { setCreating(false); load(); }} />}

      {selected && (
        <div className="fixed inset-0 z-50 flex">
          <div className="flex-1 bg-black/40" onClick={() => setSelectedId(null)} />
          <div className="w-full max-w-lg bg-white h-full overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 sticky top-0 bg-white z-10">
              <div>
                <h2 className="font-bold text-zinc-900">#{selected.order_number}</h2>
                <p className="text-xs text-zinc-400 capitalize">{statusLabel(selected.status)} · {format(new Date(selected.created_at), 'dd MMM yyyy, h:mm a')}</p>
              </div>
              <button onClick={() => setSelectedId(null)} className="p-2 hover:bg-zinc-100 rounded-xl"><X className="h-4 w-4" /></button>
            </div>

            <div className="p-6 space-y-5">
              <section className="text-sm">
                <p className="font-semibold text-zinc-800">{selected.shipping_address?.full_name}</p>
                <p className="text-zinc-500">{selected.shipping_address?.phone}</p>
                <p className="text-xs text-zinc-500 mt-1">
                  {[selected.shipping_address?.address_line_1, selected.shipping_address?.city, selected.shipping_address?.state, selected.shipping_address?.postal_code].filter(Boolean).join(', ')}
                </p>
                {selected.shipping_address?.gstin && <p className="text-xs text-zinc-500">GSTIN: {selected.shipping_address.gstin}</p>}
                {selected.notes && <p className="text-xs text-zinc-400 mt-1">Note: {selected.notes}</p>}
              </section>

              <section className="border border-zinc-200 rounded-2xl divide-y divide-zinc-100">
                {(selected.order_items ?? []).map((item: any) => (
                  <div key={item.id} className="flex justify-between gap-3 px-4 py-3 text-sm">
                    <div>
                      <p className="font-semibold text-zinc-800">{item.product_name}</p>
                      <p className="text-xs text-zinc-400">{item.quantity} × {INR(item.price)}</p>
                    </div>
                    <p className="font-bold">{INR(item.total)}</p>
                  </div>
                ))}
                <div className="px-4 py-3 text-xs text-zinc-500 space-y-1">
                  {selected.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>−{INR(selected.discount)}</span></div>}
                  {selected.shipping > 0 && <div className="flex justify-between"><span>Shipping</span><span>{INR(selected.shipping)}</span></div>}
                  <div className="flex justify-between"><span>GST</span><span>{INR(selected.tax)}</span></div>
                  <div className="flex justify-between text-sm font-bold text-zinc-900"><span>Total</span><span>{INR(selected.total)}</span></div>
                  <div className="flex justify-between capitalize"><span>Payment</span><span>{String(selected.payment_method).replace('_', ' ')} · {selected.payment_status}</span></div>
                </div>
              </section>

              <section className="space-y-2">
                {selected.invoice_number ? (
                  <a href={invoiceUrl(selected)} target="_blank" rel="noopener noreferrer" className={`${actionButton} flex items-center justify-center gap-2 bg-amber-50 text-amber-800 border-amber-200`}>
                    <FileText className="h-4 w-4" /> View Invoice {selected.invoice_number}
                  </a>
                ) : !closed(selected) && (
                  <button disabled={busy} onClick={() => run(() => apiClient.post(`/invoices/generate/${selected._id}`), 'Invoice created')} className={`${actionButton} bg-sky-600 border-sky-600 text-white`}>
                    Generate Invoice
                  </button>
                )}
                {selected.credit_note_number && (
                  <a href={creditNoteUrl(selected)} target="_blank" rel="noopener noreferrer" className={`${actionButton} block text-center bg-red-50 text-red-700 border-red-200`}>
                    View Credit Note {selected.credit_note_number}
                  </a>
                )}
                {!closed(selected) && (
                  <div className="grid grid-cols-2 gap-2">
                    {selected.payment_status !== 'paid' && (
                      <button disabled={busy} onClick={() => run(() => apiClient.put(`/orders/${selected._id}`, { payment_status: 'paid' }), 'Marked as paid')} className={`${actionButton} border-emerald-200 text-emerald-700`}>
                        Mark as Paid
                      </button>
                    )}
                    {selected.status === 'confirmed' && (
                      <button disabled={busy} onClick={() => run(() => apiClient.put(`/orders/${selected._id}`, { status: 'shipped' }), 'Marked as shipped')} className={`${actionButton} border-zinc-200 text-zinc-700`}>
                        Mark Shipped
                      </button>
                    )}
                    {selected.status !== 'delivered' && (
                      <button disabled={busy} onClick={() => run(() => apiClient.put(`/orders/${selected._id}`, { status: 'delivered' }), 'Marked as delivered')} className={`${actionButton} border-zinc-200 text-zinc-700`}>
                        Mark Delivered
                      </button>
                    )}
                  </div>
                )}
              </section>

              {!closed(selected) && (
                <section className="border border-red-200 rounded-2xl p-4 space-y-2">
                  <p className="text-xs font-bold text-red-700 uppercase tracking-wide flex items-center gap-1.5"><RotateCcw className="h-3.5 w-3.5" /> Order Return</p>
                  <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder="Reason for return…" className={input} />
                  <button disabled={busy} onClick={() => returnOrder(selected)} className={`${actionButton} bg-red-600 border-red-600 text-white`}>Return Order</button>
                  <p className="text-[11px] text-zinc-400">If payment was received, the refund appears in the Refunds tab.</p>
                </section>
              )}
              {selected.status === 'cancelled' && (
                <p className="text-xs text-zinc-500">Returned: {selected.cancellation_reason}{selected.payment_status === 'paid' && ' · Refund pending, see the Refunds tab.'}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
