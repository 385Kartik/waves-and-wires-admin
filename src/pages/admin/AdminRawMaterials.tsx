import { useState, useEffect, useCallback } from 'react';
import {
  Layers, Plus, Search, RefreshCw, Edit3, Trash2, X, Building2,
  ArrowUpRight, ArrowDownRight, Download, PackagePlus, MinusCircle, History, AlertTriangle,
  CreditCard, UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiClient } from '@/api/client';
import { isMotor } from '@/lib/business';

interface PaymentEntry {
  _id?: string;
  payment_method: string;
  amount: number | string;
  txn_id: string;
  paid_by: string;
  isNewPaidBy?: boolean;
  date: string;
  added_by?: string;
}

interface RawMaterial {
  _id: string;
  material_code: string;
  name: string;
  sku: string;
  hsn_code: string;
  category: string;
  vendor_id?: string;
  vendor_name: string;
  vendor_business_name: string;
  unit: string;
  unit_price: number;
  gst_rate: number;
  stock_qty: number;
  min_stock: number;
  total_purchased_qty: number;
  total_purchased_amount: number;
  total_used_qty: number;
  total_used_amount: number;
  total_paid_amount?: number;
  payment_status?: 'pending' | 'partial' | 'paid';
  last_bill_no?: string;
  last_purchase_date?: string;
  notes?: string;
  created_by?: string;
  is_active: boolean;
}

interface VendorOption {
  _id: string;
  vendor_code: string;
  vendor_name: string;
  business_name: string;
  phone: string;
}

const UNITS = ['pcs', 'kg', 'box', 'set', 'mtr', 'ltr', 'roll'];
const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'card', label: 'Card' },
];

const methodLabel = (m: string) =>
  PAYMENT_METHODS.find((x) => x.value === m)?.label || m?.toUpperCase() || 'Cash';

const emptyPaymentRow = (dateStr?: string): PaymentEntry => ({
  payment_method: 'upi',
  amount: '',
  txn_id: '',
  paid_by: '',
  isNewPaidBy: false,
  date: dateStr || new Date().toISOString().split('T')[0],
});

const formatINR = (val: number) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function AdminRawMaterials() {
  const [activeTab, setActiveTab] = useState<'catalog' | 'ledger'>('catalog');
  const [materials, setMaterials] = useState<RawMaterial[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [paymentAccounts, setPaymentAccounts] = useState<string[]>([]);
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [summary, setSummary] = useState({
    total_materials: 0,
    total_purchased_amount: 0,
    total_used_amount: 0,
    current_stock_value: 0,
    low_stock_count: 0,
  });

  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [vendorFilter, setVendorFilter] = useState('all');

  // Add / Edit Material Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedExistingId, setSelectedExistingId] = useState<string>('__new__');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    sku: '',
    hsn_code: isMotor() ? '8501' : '8509',
    category: 'Motors & Electrical',
    vendor_id: '',
    vendor_name: '',
    vendor_business_name: '',
    unit: 'pcs',
    unit_price: 0,
    gst_rate: 18,
    tds_rate: 0,
    stock_qty: 1,
    min_stock: 5,
    last_bill_no: '',
    last_purchase_date: new Date().toISOString().split('T')[0],
    notes: '',
  });
  const [formPayments, setFormPayments] = useState<PaymentEntry[]>([]);

  // Restock / Usage Modal
  const [txModal, setTxModal] = useState<{
    mode: 'restock' | 'use';
    material: RawMaterial;
  } | null>(null);
  const [txQty, setTxQty] = useState(1);
  const [txPrice, setTxPrice] = useState(0);
  const [txGst, setTxGst] = useState(18);
  const [txTds, setTxTds] = useState(0);
  const [txVendorId, setTxVendorId] = useState('');
  const [txBillNo, setTxBillNo] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().split('T')[0]);
  const [txNotes, setTxNotes] = useState('');
  const [txPayments, setTxPayments] = useState<PaymentEntry[]>([]);
  const [txSubmitting, setTxSubmitting] = useState(false);

  // Add Payment Modal (for existing purchase logs)
  const [payModalLog, setPayModalLog] = useState<any | null>(null);
  const [payModalEntries, setPayModalEntries] = useState<PaymentEntry[]>([emptyPaymentRow()]);
  const [paySaving, setPaySaving] = useState(false);

  const fetchMaterials = useCallback(async () => {
    try {
      setLoading(true);
      const params: any = {};
      if (searchQuery.trim()) params.search = searchQuery.trim();
      if (vendorFilter !== 'all') params.vendor_id = vendorFilter;

      const res: any = await apiClient.get('/raw-materials', { params });
      setMaterials(Array.isArray(res?.data) ? res.data : []);
      if (res?.summary) setSummary(res.summary);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load raw materials');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, vendorFilter]);

  const fetchLogs = useCallback(async () => {
    try {
      const params: any = {};
      if (searchQuery.trim()) params.search = searchQuery.trim();
      if (vendorFilter !== 'all') params.vendor_id = vendorFilter;
      const res: any = await apiClient.get('/raw-materials/logs', { params });
      setLogs(Array.isArray(res?.data) ? res.data : []);
      if (Array.isArray(res?.payment_accounts)) {
        setPaymentAccounts(res.payment_accounts);
      }
    } catch {}
  }, [searchQuery, vendorFilter]);

  useEffect(() => {
    fetchMaterials();
    fetchLogs();
  }, [fetchMaterials, fetchLogs]);

  useEffect(() => {
    apiClient
      .get('/vendors')
      .then((res: any) => {
        setVendors(Array.isArray(res?.data) ? res.data : []);
      })
      .catch(() => {});
  }, []);

  const openAddModal = () => {
    setEditingId(null);
    setSelectedExistingId('__new__');
    const today = new Date().toISOString().split('T')[0];
    setForm({
      name: '',
      sku: '',
      hsn_code: isMotor() ? '8501' : '8509',
      category: 'Motors & Electrical',
      vendor_id: vendors[0]?._id || '',
      vendor_name: vendors[0]?.vendor_name || '',
      vendor_business_name: vendors[0]?.business_name || '',
      unit: 'pcs',
      unit_price: 0,
      gst_rate: 18,
      tds_rate: 0,
      stock_qty: 1,
      min_stock: 5,
      last_bill_no: '',
      last_purchase_date: today,
      notes: '',
    });
    setFormPayments([emptyPaymentRow(today)]);
    setModalOpen(true);
  };

  const openEditModal = (m: RawMaterial) => {
    setEditingId(m._id);
    setSelectedExistingId('__new__');
    setForm({
      name: m.name,
      sku: m.sku || '',
      hsn_code: m.hsn_code || (isMotor() ? '8501' : '8509'),
      category: m.category || 'Raw Material',
      vendor_id: m.vendor_id || '',
      vendor_name: m.vendor_name || '',
      vendor_business_name: m.vendor_business_name || '',
      unit: m.unit || 'pcs',
      unit_price: Number(m.unit_price || 0),
      gst_rate: Number(m.gst_rate ?? 18),
      tds_rate: 0,
      stock_qty: Number(m.stock_qty || 0),
      min_stock: Number(m.min_stock ?? 5),
      last_bill_no: m.last_bill_no || '',
      last_purchase_date: m.last_purchase_date
        ? new Date(m.last_purchase_date).toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0],
      notes: m.notes || '',
    });
    setFormPayments([]);
    setModalOpen(true);
  };

  const handleSelectExistingMaterial = (matId: string) => {
    setSelectedExistingId(matId);
    if (matId === '__new__') {
      setForm((p) => ({ ...p, name: '' }));
      return;
    }
    const m = materials.find((x) => x._id === matId);
    if (m) {
      setForm((p) => ({
        ...p,
        name: m.name,
        hsn_code: m.hsn_code || p.hsn_code,
        unit: m.unit || p.unit,
        unit_price: Number(m.unit_price || 0),
        gst_rate: Number(m.gst_rate ?? 18),
        vendor_id: m.vendor_id || p.vendor_id,
        vendor_name: m.vendor_name || p.vendor_name,
        vendor_business_name: m.vendor_business_name || p.vendor_business_name,
      }));
    }
  };

  const sanitizePaymentsForApi = (list: PaymentEntry[]) =>
    list
      .filter((p) => Number(p.amount) > 0)
      .map((p) => ({
        payment_method: p.payment_method,
        amount: Number(p.amount),
        txn_id: p.payment_method === 'cash' ? 'Cash' : (p.txn_id || '').trim(),
        paid_by: (p.paid_by || '').trim(),
        date: p.date || new Date().toISOString().split('T')[0],
      }));

  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId && selectedExistingId === '__new__' && !form.name.trim()) {
      toast.error('Material name is required');
      return;
    }
    try {
      setSaving(true);
      if (editingId) {
        await apiClient.put(`/raw-materials/${editingId}`, form);
        toast.success(`"${form.name}" updated!`);
      } else if (selectedExistingId !== '__new__') {
        await apiClient.post(`/raw-materials/${selectedExistingId}/restock`, {
          quantity: form.stock_qty,
          unit_price: form.unit_price,
          gst_rate: form.gst_rate,
          tds_rate: form.tds_rate,
          vendor_id: form.vendor_id || undefined,
          vendor_name: form.vendor_name,
          vendor_business_name: form.vendor_business_name,
          bill_number: form.last_bill_no,
          date: form.last_purchase_date,
          notes: form.notes,
          payments: sanitizePaymentsForApi(formPayments),
        });
        toast.success(`Purchase added to existing "${form.name}"!`);
      } else {
        const res: any = await apiClient.post('/raw-materials', {
          ...form,
          payments: sanitizePaymentsForApi(formPayments),
        });
        toast.success(res?.restocked ? res.message : `"${form.name}" added & purchase recorded!`);
      }
      setModalOpen(false);
      fetchMaterials();
      fetchLogs();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save material');
    } finally {
      setSaving(false);
    }
  };

  const openTxModal = (mode: 'restock' | 'use', material: RawMaterial) => {
    const today = new Date().toISOString().split('T')[0];
    setTxModal({ mode, material });
    setTxQty(1);
    setTxPrice(Number(material.unit_price || 0));
    setTxGst(Number(material.gst_rate ?? 18));
    setTxTds(0);
    setTxVendorId(material.vendor_id || '');
    setTxBillNo('');
    setTxDate(today);
    setTxNotes('');
    setTxPayments(mode === 'restock' ? [emptyPaymentRow(today)] : []);
  };

  const handleTxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txModal) return;
    if (txQty <= 0) {
      toast.error('Quantity must be greater than 0');
      return;
    }
    try {
      setTxSubmitting(true);
      if (txModal.mode === 'restock') {
        await apiClient.post(`/raw-materials/${txModal.material._id}/restock`, {
          quantity: txQty,
          unit_price: txPrice,
          gst_rate: txGst,
          tds_rate: txTds,
          vendor_id: txVendorId || undefined,
          bill_number: txBillNo,
          date: txDate,
          notes: txNotes,
          payments: sanitizePaymentsForApi(txPayments),
        });
        toast.success(`Purchased +${txQty} ${txModal.material.unit} of ${txModal.material.name}`);
      } else {
        await apiClient.post(`/raw-materials/${txModal.material._id}/use`, {
          quantity: txQty,
          unit_price: txPrice,
          date: txDate,
          notes: txNotes || 'Used in production',
          reference: txBillNo || 'Production / Manual Usage',
        });
        toast.success(`Logged usage of ${txQty} ${txModal.material.unit}`);
      }
      setTxModal(null);
      fetchMaterials();
      fetchLogs();
    } catch (err: any) {
      toast.error(err.message || 'Failed to record transaction');
    } finally {
      setTxSubmitting(false);
    }
  };

  const handleSaveExtraPayments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalLog) return;
    const valid = sanitizePaymentsForApi(payModalEntries);
    if (valid.length === 0) {
      toast.error('Enter at least one valid payment amount (> 0)');
      return;
    }
    try {
      setPaySaving(true);
      await apiClient.post(`/raw-materials/logs/${payModalLog._id}/payments`, { payments: valid });
      toast.success('Payment entry recorded!');
      setPayModalLog(null);
      fetchMaterials();
      fetchLogs();
    } catch (err: any) {
      toast.error(err.message || 'Failed to add payment');
    } finally {
      setPaySaving(false);
    }
  };

  const handleDeletePaymentEntry = async (logId: string, paymentId: string) => {
    if (!window.confirm('Remove this payment entry?')) return;
    try {
      const res: any = await apiClient.delete(`/raw-materials/logs/${logId}/payments/${paymentId}`);
      toast.success('Payment removed');
      if (res?.data?.log) setPayModalLog(res.data.log);
      fetchMaterials();
      fetchLogs();
    } catch (err: any) {
      toast.error(err.message || 'Failed to remove payment');
    }
  };

  const handleDelete = async (m: RawMaterial) => {
    if (!window.confirm(`Delete "${m.name}" (${m.material_code}) and its history?`)) return;
    try {
      await apiClient.delete(`/raw-materials/${m._id}`);
      toast.success('Material deleted');
      fetchMaterials();
      fetchLogs();
    } catch (err: any) {
      toast.error(err.message || 'Delete failed');
    }
  };

  const handleExportCsv = () => {
    if (materials.length === 0) {
      toast.info('No materials to export');
      return;
    }
    const header = [
      'Code', 'Material Name', 'Category', 'Vendor', 'Business Name',
      'Unit', 'Rate (₹)', 'GST %', 'Stock Qty', 'Total Purchased Qty',
      'Total Purchased Cost (₹)', 'Total Used Qty', 'Total Used Cost (₹)', 'Last Bill#',
    ];
    const rows = materials.map((m) =>
      [
        m.material_code, m.name, m.category, m.vendor_name, m.vendor_business_name,
        m.unit, m.unit_price, m.gst_rate, m.stock_qty, m.total_purchased_qty,
        m.total_purchased_amount, m.total_used_qty, m.total_used_amount, m.last_bill_no || '',
      ]
        .map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = 'data:text/csv;charset=utf-8,' + [header.join(','), ...rows].join('\n');
    const a = document.createElement('a');
    a.href = encodeURI(csv);
    a.download = `Waves_Wires_Raw_Materials_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success('Exported raw materials CSV');
  };

  const initialPreviewBase = Number(form.stock_qty || 0) * Number(form.unit_price || 0);
  const initialPreviewGst = (initialPreviewBase * Number(form.gst_rate || 0)) / 100;
  const initialPreviewTds = (initialPreviewBase * Number(form.tds_rate || 0)) / 100;
  const initialPreviewTotal = initialPreviewBase + initialPreviewGst;
  const initialPreviewNetPayable = Math.max(0, initialPreviewTotal - initialPreviewTds);

  const renderPaymentEditor = (
    entries: PaymentEntry[],
    setEntries: React.Dispatch<React.SetStateAction<PaymentEntry[]>>,
    totalBill: number
  ) => {
    const totalPaid = entries.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const balanceDue = Math.max(0, totalBill - totalPaid);
    const status =
      totalBill > 0 && totalPaid >= totalBill - 0.01
        ? 'PAID'
        : totalPaid > 0
        ? 'PARTIAL'
        : 'PENDING';

    return (
      <div className="bg-zinc-50 rounded-2xl p-4 border border-zinc-200/80 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-amber-600" />
            <span className="font-bold text-zinc-800">Payment Details (Split / Partial Payments)</span>
          </div>
          <button
            type="button"
            onClick={() => setEntries((prev) => [...prev, emptyPaymentRow()])}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-[11px] shadow-xs"
          >
            <Plus className="h-3.5 w-3.5" /> Add Payment
          </button>
        </div>

        {entries.length === 0 ? (
          <p className="text-[11px] text-zinc-500 italic">
            No payment added yet (will be marked Pending). Click "+ Add Payment" to record UPI / Bank / Cash payment.
          </p>
        ) : (
          <div className="space-y-2">
            {entries.map((p, idx) => (
              <div key={idx} className="bg-white p-2.5 rounded-xl border border-zinc-200 space-y-2">
                <div className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-4 sm:col-span-3">
                    <select
                      value={p.payment_method}
                      onChange={(e) => {
                        const mode = e.target.value;
                        setEntries((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? {
                                  ...row,
                                  payment_method: mode,
                                  txn_id: mode === 'cash' ? 'Cash' : row.txn_id === 'Cash' ? '' : row.txn_id,
                                }
                              : row
                          )
                        );
                      }}
                      className="w-full h-8 px-2 rounded-lg border border-zinc-300 bg-white text-[11px] font-semibold"
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-4 sm:col-span-3">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Amount ₹"
                      value={p.amount}
                      onChange={(e) =>
                        setEntries((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, amount: e.target.value } : row))
                        )
                      }
                      className="w-full h-8 px-2.5 rounded-lg border border-zinc-300 font-mono text-[11px]"
                    />
                  </div>

                  <div className="col-span-4 sm:col-span-3">
                    <input
                      type="text"
                      readOnly={p.payment_method === 'cash'}
                      placeholder={p.payment_method === 'cash' ? 'Cash' : 'Txn ID / UTR'}
                      value={p.payment_method === 'cash' ? 'Cash' : p.txn_id}
                      onChange={(e) =>
                        setEntries((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, txn_id: e.target.value } : row))
                        )
                      }
                      className={`w-full h-8 px-2.5 rounded-lg border font-mono text-[11px] ${
                        p.payment_method === 'cash'
                          ? 'border-zinc-200 bg-zinc-100 text-zinc-600 font-bold'
                          : 'border-zinc-300 bg-white'
                      }`}
                    />
                  </div>

                  <div className="col-span-10 sm:col-span-2">
                    <input
                      type="date"
                      value={p.date}
                      onChange={(e) =>
                        setEntries((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, date: e.target.value } : row))
                        )
                      }
                      className="w-full h-8 px-1.5 rounded-lg border border-zinc-300 text-[10.5px]"
                    />
                  </div>

                  <div className="col-span-2 sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setEntries((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600"
                      title="Remove payment row"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[10.5px] font-bold text-zinc-500 whitespace-nowrap">
                    Paid From Account
                  </span>
                  {paymentAccounts.length > 0 && !p.isNewPaidBy ? (
                    <select
                      value={p.paid_by}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__new__') {
                          setEntries((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, paid_by: '', isNewPaidBy: true } : row))
                          );
                        } else {
                          setEntries((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, paid_by: val } : row))
                          );
                        }
                      }}
                      className="flex-1 h-8 px-2.5 rounded-lg border border-zinc-300 bg-white text-[11px] font-semibold"
                    >
                      <option value="">-- Select Account (e.g. Mamta, Krish) --</option>
                      {paymentAccounts.map((acc) => (
                        <option key={acc} value={acc}>
                          {acc}
                        </option>
                      ))}
                      <option value="__new__">+ Type New Name...</option>
                    </select>
                  ) : (
                    <div className="flex-1 flex items-center gap-1.5">
                      <input
                        type="text"
                        placeholder="Type account name (e.g. Mamta, Krish)"
                        value={p.paid_by}
                        onChange={(e) =>
                          setEntries((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, paid_by: e.target.value } : row))
                          )
                        }
                        className="flex-1 h-8 px-2.5 rounded-lg border border-zinc-300 bg-white text-[11px]"
                      />
                      {paymentAccounts.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setEntries((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, isNewPaidBy: false, paid_by: '' } : row))
                            )
                          }
                          className="px-2 h-8 rounded-lg border border-zinc-200 text-[10.5px] font-semibold text-zinc-600 hover:bg-zinc-100"
                        >
                          List
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200 text-[11px]">
          <div className="flex items-center gap-3 font-mono">
            <span className="text-zinc-600">
              Paid: <strong className="text-emerald-700">{formatINR(totalPaid)}</strong>
            </span>
            <span className="text-zinc-600">
              Due: <strong className={balanceDue > 0.01 ? 'text-red-600' : 'text-zinc-800'}>{formatINR(balanceDue)}</strong>
            </span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
              status === 'PAID'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : status === 'PARTIAL'
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}
          >
            {status}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl p-6 border border-zinc-200/80 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-black text-zinc-900 tracking-tight">Raw Materials &amp; Purchases</h1>
            <span className="text-xs px-2.5 py-1 rounded-full font-bold bg-amber-50 text-amber-800 border border-amber-200">
              {summary.total_materials} Items
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-1">
            Track raw materials bought from vendors, pricing &amp; GST, usage in Challans/Production, and auto-deduct from Dashboard Revenue
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => { fetchMaterials(); fetchLogs(); }}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black shadow-sm"
          >
            <Plus className="h-4 w-4" /> Add Material / Purchase
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-zinc-200/80 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Total Material Items</p>
          <p className="text-2xl font-black text-zinc-900 mt-1">{summary.total_materials}</p>
          {summary.low_stock_count > 0 && (
            <p className="text-[11px] text-amber-600 font-semibold mt-1 flex items-center gap-1">
              <AlertTriangle className="h-3 w-3" /> {summary.low_stock_count} low stock
            </p>
          )}
        </div>
        <div className="bg-white rounded-2xl p-4 border border-red-200/70 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-red-600">Total Material Spend (Purchased)</p>
          <p className="text-2xl font-black text-red-700 mt-1 font-mono">{formatINR(summary.total_purchased_amount)}</p>
          <p className="text-[11px] text-zinc-400 mt-1">Subtracted from Dashboard Revenue</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-blue-200/70 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Used / Issued Value</p>
          <p className="text-2xl font-black text-blue-700 mt-1 font-mono">{formatINR(summary.total_used_amount)}</p>
          <p className="text-[11px] text-zinc-400 mt-1">Used in production &amp; Challans</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-emerald-200/70 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Current Stock Value</p>
          <p className="text-2xl font-black text-emerald-700 mt-1 font-mono">{formatINR(summary.current_stock_value)}</p>
          <p className="text-[11px] text-zinc-400 mt-1">Available in warehouse (excl. GST)</p>
        </div>
      </div>

      {/* Tabs + Search Bar */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
        <div className="bg-zinc-100 p-1.5 rounded-2xl flex items-center gap-1.5 border border-zinc-200">
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'catalog' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Layers className="h-3.5 w-3.5 text-amber-500" /> Materials / Stock Catalog ({materials.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'ledger' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <History className="h-3.5 w-3.5 text-blue-500" /> Purchase &amp; Usage History ({logs.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto flex-1 lg:justify-end">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search material name, vendor, bill#, SKU..."
              className="w-full pl-10 pr-8 py-2 rounded-2xl bg-white border border-zinc-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={vendorFilter}
            onChange={(e) => setVendorFilter(e.target.value)}
            className="px-3 py-2 rounded-2xl bg-white border border-zinc-200 text-xs font-bold text-zinc-700"
          >
            <option value="all">All Vendors</option>
            {vendors.map((v) => (
              <option key={v._id} value={v._id}>
                {v.business_name ? `${v.business_name} (${v.vendor_name})` : v.vendor_name}
              </option>
            ))}
          </select>

        </div>
      </div>

      {/* Main Content */}
      <div className="bg-white rounded-3xl border border-zinc-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-3">
            <div className="h-8 w-8 rounded-full border-3 border-amber-400 border-t-transparent animate-spin" />
            <p className="text-xs font-semibold text-zinc-500">Loading raw materials...</p>
          </div>
        ) : activeTab === 'catalog' ? (
          materials.length === 0 ? (
            <div className="py-20 text-center space-y-3">
              <div className="bg-zinc-100 p-4 rounded-full w-14 h-14 mx-auto flex items-center justify-center text-zinc-400">
                <Layers className="h-7 w-7" />
              </div>
              <p className="text-sm font-bold text-zinc-800">No Raw Materials Added Yet</p>
              <p className="text-xs text-zinc-500 max-w-md mx-auto">
                Add motors, blades, packaging boxes, or any component bought from a vendor. They will also show up inside Delivery Challans!
              </p>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
              >
                <Plus className="h-4 w-4" /> Add First Material
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-zinc-50 border-b border-zinc-200 text-[11px] font-bold text-zinc-600 uppercase tracking-wider">
                    <th className="py-3.5 px-4">Material / Item</th>
                    <th className="py-3.5 px-4">Vendor</th>
                    <th className="py-3.5 px-4">Rate &amp; GST</th>
                    <th className="py-3.5 px-4">In Stock</th>
                    <th className="py-3.5 px-4">Total Purchased</th>
                    <th className="py-3.5 px-4">Payment Status</th>
                    <th className="py-3.5 px-4">Added By</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs">
                  {materials.map((m) => {
                    const isLow = m.stock_qty <= (m.min_stock ?? 5);
                    return (
                      <tr key={m._id} className="hover:bg-zinc-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-zinc-900">{m.name}</span>
                            <span className="text-[10px] font-mono bg-zinc-100 text-zinc-600 px-1.5 py-0.5 rounded">
                              {m.material_code}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-500 mt-0.5">
                            HSN: {m.hsn_code}
                            {m.last_bill_no ? ` · Bill #${m.last_bill_no}` : ''}
                          </p>
                        </td>

                        <td className="py-3.5 px-4">
                          {m.vendor_name || m.vendor_business_name ? (
                            <div className="flex items-start gap-1.5">
                              <Building2 className="h-3.5 w-3.5 text-amber-600 mt-0.5 shrink-0" />
                              <div>
                                <p className="font-bold text-zinc-800">{m.vendor_business_name || m.vendor_name}</p>
                                {m.vendor_business_name && m.vendor_name && (
                                  <p className="text-[10.5px] text-zinc-500">{m.vendor_name}</p>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 font-mono">
                          <p className="font-bold text-zinc-900">
                            {formatINR(m.unit_price)} <span className="font-sans font-normal text-zinc-400">/ {m.unit}</span>
                          </p>
                          <p className="text-[10.5px] text-zinc-500">GST {m.gst_rate}%</p>
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                              isLow
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {m.stock_qty} {m.unit}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 font-mono">
                          <p className="font-bold text-red-700">{formatINR(m.total_purchased_amount)}</p>
                          <p className="text-[10.5px] text-zinc-500">
                            {m.total_purchased_qty} {m.unit}
                          </p>
                        </td>

                        <td className="py-3.5 px-4">
                          {(() => {
                            const paid = Number(m.total_paid_amount || 0);
                            const total = Number(m.total_purchased_amount || 0);
                            const due = Math.max(0, total - paid);
                            const status = m.payment_status || (paid >= total && total > 0 ? 'paid' : paid > 0 ? 'partial' : 'pending');
                            const badgeCls =
                              status === 'paid'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : status === 'partial'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-red-50 text-red-700 border-red-200';
                            return (
                              <div>
                                <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${badgeCls}`}>
                                  {status}
                                </span>
                                <p className="text-[10.5px] font-mono text-zinc-700 mt-0.5">
                                  Paid: {formatINR(paid)}
                                </p>
                                {due > 0.01 && (
                                  <p className="text-[10px] font-mono text-red-600">Due: {formatINR(due)}</p>
                                )}
                              </div>
                            );
                          })()}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5 text-[11px] text-zinc-700">
                            <UserCheck className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                            <span className="truncate max-w-[150px]" title={m.created_by || 'Admin'}>
                              {m.created_by || 'Admin'}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openTxModal('restock', m)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                              title="Purchase / Add Stock"
                            >
                              <PackagePlus className="h-3.5 w-3.5" /> + Buy
                            </button>
                            <button
                              type="button"
                              onClick={() => openTxModal('use', m)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                              title="Log Usage"
                            >
                              <MinusCircle className="h-3.5 w-3.5" /> Use
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(m)}
                              className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                              title="Edit"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(m)}
                              className="p-1.5 rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600"
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : (
          /* LEDGER HISTORY TAB */
          logs.length === 0 ? (
            <div className="py-20 text-center space-y-2">
              <History className="h-10 w-10 text-zinc-300 mx-auto" />
              <p className="text-sm font-bold text-zinc-800">No purchase or usage transactions yet</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-zinc-50 border-b border-zinc-200 text-[11px] font-bold text-zinc-600 uppercase tracking-wider">
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4">Type</th>
                    <th className="py-3.5 px-4">Material</th>
                    <th className="py-3.5 px-4">Vendor</th>
                    <th className="py-3.5 px-4">Bill / Ref #</th>
                    <th className="py-3.5 px-4">Qty</th>
                    <th className="py-3.5 px-4">Total (incl. GST)</th>
                    <th className="py-3.5 px-4">Payments &amp; Txn IDs</th>
                    <th className="py-3.5 px-4">Added By</th>
                    <th className="py-3.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs">
                  {logs.map((l) => {
                    const isPurchase = l.type === 'purchase';
                    return (
                      <tr key={l._id} className="hover:bg-zinc-50/70">
                        <td className="py-3 px-4 font-mono text-[11px] text-zinc-600 whitespace-nowrap">
                          {l.date ? new Date(l.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                        </td>
                        <td className="py-3 px-4">
                          {isPurchase ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-red-50 text-red-700 border border-red-200">
                              <ArrowUpRight className="h-3 w-3" /> PURCHASE
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                              <ArrowDownRight className="h-3 w-3" /> USED
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-bold text-zinc-900">
                          {l.material_name} <span className="text-[10px] font-mono text-zinc-400">({l.material_code})</span>
                        </td>
                        <td className="py-3 px-4 text-zinc-700">{l.vendor_business_name || l.vendor_name || '—'}</td>
                        <td className="py-3 px-4 font-mono text-zinc-600">{l.bill_number || l.reference || '—'}</td>
                        <td className="py-3 px-4 font-mono font-bold">
                          {isPurchase ? `+${l.quantity}` : `-${l.quantity}`} {l.unit}
                        </td>
                        <td className={`py-3 px-4 font-mono font-black ${isPurchase ? 'text-red-700' : 'text-blue-700'}`}>
                          {formatINR(l.total_amount)}
                        </td>
                        <td className="py-3 px-4">
                          {isPurchase ? (
                            <div className="space-y-1">
                              {(() => {
                                const paid = Number(l.paid_amount || 0);
                                const total = Number(l.total_amount || 0);
                                const status = l.payment_status || (paid >= total && total > 0 ? 'paid' : paid > 0 ? 'partial' : 'pending');
                                const badgeCls =
                                  status === 'paid'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : status === 'partial'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-red-50 text-red-700 border-red-200';
                                return (
                                  <div className="flex items-center gap-1.5">
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${badgeCls}`}>
                                      {status}
                                    </span>
                                    <span className="font-mono text-[10.5px] text-zinc-700">
                                      {formatINR(paid)} / {formatINR(total)}
                                    </span>
                                  </div>
                                );
                              })()}
                              {Array.isArray(l.payments) && l.payments.length > 0 && (
                                <div className="space-y-0.5">
                                  {l.payments.map((p: any, idx: number) => (
                                    <div key={p._id || idx} className="text-[10px] font-mono text-zinc-600 bg-zinc-50 border border-zinc-200/70 rounded px-1.5 py-0.5">
                                      {formatINR(p.amount)} · {methodLabel(p.payment_method)} ·{' '}
                                      <span className="text-zinc-800 font-semibold">
                                        {p.payment_method === 'cash' ? 'Cash' : (p.txn_id || 'No Txn ID')}
                                      </span>
                                      {p.paid_by && (
                                        <span className="ml-1 text-amber-700 font-sans font-semibold">
                                          · From: {p.paid_by}
                                        </span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[11px] text-zinc-600">
                          <span className="truncate max-w-[140px] block" title={l.created_by || 'Admin'}>
                            {l.created_by || 'Admin'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {isPurchase ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPayModalLog(l);
                                setPayModalEntries([emptyPaymentRow()]);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
                            >
                              <Plus className="h-3 w-3" /> Pay
                            </button>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>

      {/* ADD / EDIT MATERIAL MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl border border-zinc-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 bg-zinc-50/70">
              <div>
                <h2 className="text-base font-black text-zinc-900">
                  {editingId ? `Edit Raw Material — ${form.name}` : 'Add New Raw Material / Purchase'}
                </h2>
                <p className="text-[11px] text-zinc-500">Add vendor purchase details, quantity, rate, GST &amp; payments</p>
              </div>
              <button onClick={() => setModalOpen(false)} className="p-2 rounded-xl hover:bg-zinc-200/70 text-zinc-500">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMaterial} className="overflow-y-auto p-6 space-y-5 flex-1 text-xs">
              <div className="space-y-3">
                {!editingId && materials.length > 0 && (
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">
                      Select Existing Material or Add New <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={selectedExistingId}
                      onChange={(e) => handleSelectExistingMaterial(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white font-semibold"
                    >
                      <option value="__new__">+ Add New Material</option>
                      {materials.map((m) => (
                        <option key={m._id} value={m._id}>
                          {m.name} (In Stock: {m.stock_qty} {m.unit})
                        </option>
                      ))}
                    </select>
                    {selectedExistingId !== '__new__' && (
                      <p className="text-[11px] text-emerald-700 font-semibold mt-1">
                        Existing material selected — purchase &amp; stock will be added to this item (no duplicate entry).
                      </p>
                    )}
                  </div>
                )}

                {(editingId || selectedExistingId === '__new__' || materials.length === 0) && (
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">
                      Material Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      required
                      placeholder="e.g. 150W Copper Motor, SS 304 Blade, Outer Carton Box"
                      value={form.name}
                      onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 focus:ring-2 focus:ring-amber-400 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-zinc-700 mb-1">Vendor / Supplier</label>
                <select
                  value={form.vendor_id}
                  onChange={(e) => {
                    const v = vendors.find((x) => x._id === e.target.value);
                    setForm((p) => ({
                      ...p,
                      vendor_id: e.target.value,
                      vendor_name: v?.vendor_name || '',
                      vendor_business_name: v?.business_name || '',
                    }));
                  }}
                  className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                >
                  <option value="">-- Select Vendor --</option>
                  {vendors.map((v) => (
                    <option key={v._id} value={v._id}>
                      {v.business_name ? `${v.business_name} (${v.vendor_name})` : v.vendor_name} — {v.phone}
                    </option>
                  ))}
                </select>
              </div>

              {!form.vendor_id && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    placeholder="Or type Vendor Name manually"
                    value={form.vendor_name}
                    onChange={(e) => setForm((p) => ({ ...p, vendor_name: e.target.value }))}
                    className="h-9 px-3 rounded-xl border border-zinc-300"
                  />
                  <input
                    placeholder="Vendor Business Name (optional)"
                    value={form.vendor_business_name}
                    onChange={(e) => setForm((p) => ({ ...p, vendor_business_name: e.target.value }))}
                    className="h-9 px-3 rounded-xl border border-zinc-300"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-zinc-50 p-4 rounded-2xl border border-zinc-200/80">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Unit</label>
                  <select
                    value={form.unit}
                    onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">
                    {editingId ? 'Current Stock Qty' : 'Purchase Qty'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.stock_qty}
                    onChange={(e) => setForm((p) => ({ ...p, stock_qty: Number(e.target.value) }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Rate / Unit (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.unit_price}
                    onChange={(e) => setForm((p) => ({ ...p, unit_price: Number(e.target.value) }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">GST %</label>
                  <select
                    value={form.gst_rate}
                    onChange={(e) => setForm((p) => ({ ...p, gst_rate: Number(e.target.value) }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                  >
                    {[0, 5, 12, 18, 28].map((g) => (
                      <option key={g} value={g}>{g}%</option>
                    ))}
                  </select>
                </div>

                {!editingId && (
                  <div className="col-span-2 sm:col-span-4 space-y-2 pt-2 border-t border-zinc-200 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-zinc-700">TDS Deduction (Sec 194C):</span>
                      <select
                        value={form.tds_rate}
                        onChange={(e) => setForm((p) => ({ ...p, tds_rate: Number(e.target.value) }))}
                        className="h-8 px-2.5 rounded-lg border border-zinc-300 bg-white text-[11px] font-semibold"
                      >
                        <option value={0}>0% (No TDS)</option>
                        <option value={1}>1% (Sec 194C — Individual/HUF)</option>
                        <option value={2}>2% (Sec 194C — Company/Firm)</option>
                      </select>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-zinc-600">Total Bill (incl. GST):</span>
                      <span className="font-mono font-bold text-zinc-800">{formatINR(initialPreviewTotal)}</span>
                    </div>
                    {initialPreviewTds > 0 && (
                      <div className="flex items-center justify-between text-amber-700">
                        <span className="font-semibold">Less: TDS 194C ({form.tds_rate}% on base):</span>
                        <span className="font-mono font-bold">-{formatINR(initialPreviewTds)}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-zinc-800">Net Payable to Vendor:</span>
                      <span className="font-mono font-black text-base text-red-700">{formatINR(initialPreviewNetPayable)}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Vendor Bill / Invoice #</label>
                  <input
                    placeholder="e.g. INV-884"
                    value={form.last_bill_no}
                    onChange={(e) => setForm((p) => ({ ...p, last_bill_no: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Purchase Date</label>
                  <input
                    type="date"
                    value={form.last_purchase_date}
                    onChange={(e) => setForm((p) => ({ ...p, last_purchase_date: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">HSN / SAC Code</label>
                  <input
                    list="hsn-sac-presets"
                    placeholder="8509 / 8501 / 9984 / 9983"
                    value={form.hsn_code}
                    onChange={(e) => setForm((p) => ({ ...p, hsn_code: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 font-mono"
                  />
                  <datalist id="hsn-sac-presets">
                    <option value="8509">8509 — Electric Coconut Scraper</option>
                    <option value="8501">8501 — Electric Motor</option>
                    <option value="9984">9984 — WhatsApp API / Telecom</option>
                    <option value="9983">9983 — Other Services / IT</option>
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  placeholder="Specification, color, quality grade, transport note..."
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full p-3 rounded-xl border border-zinc-300"
                />
              </div>

              {!editingId && renderPaymentEditor(formPayments, setFormPayments, initialPreviewNetPayable)}

              <div className="flex justify-end gap-2.5 pt-3 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-zinc-200 bg-white font-bold text-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black shadow-sm disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Save & Add Purchase'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESTOCK / LOG USAGE MODAL */}
      {txModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl border border-zinc-200 shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 bg-zinc-50">
              <div>
                <h3 className="text-sm font-black text-zinc-900">
                  {txModal.mode === 'restock' ? `Purchase More — ${txModal.material.name}` : `Log Usage — ${txModal.material.name}`}
                </h3>
                <p className="text-[11px] text-zinc-500">
                  Available Stock: <strong>{txModal.material.stock_qty} {txModal.material.unit}</strong>
                </p>
              </div>
              <button onClick={() => setTxModal(null)} className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleTxSubmit} className="overflow-y-auto p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">
                    Quantity ({txModal.material.unit}) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={txQty}
                    onChange={(e) => setTxQty(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Rate / {txModal.material.unit} (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={txPrice}
                    onChange={(e) => setTxPrice(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 font-mono"
                  />
                </div>
              </div>

              {txModal.mode === 'restock' && (
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Vendor</label>
                    <select
                      value={txVendorId}
                      onChange={(e) => setTxVendorId(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                    >
                      <option value="">Same Vendor</option>
                      {vendors.map((v) => (
                        <option key={v._id} value={v._id}>{v.business_name || v.vendor_name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">GST %</label>
                    <select
                      value={txGst}
                      onChange={(e) => setTxGst(Number(e.target.value))}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                    >
                      {[0, 5, 12, 18, 28].map((g) => (
                        <option key={g} value={g}>{g}%</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">TDS (194C)</label>
                    <select
                      value={txTds}
                      onChange={(e) => setTxTds(Number(e.target.value))}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                    >
                      <option value={0}>0%</option>
                      <option value={1}>1% (194C)</option>
                      <option value={2}>2% (194C)</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">
                    {txModal.mode === 'restock' ? 'Vendor Bill #' : 'Batch / Ref #'}
                  </label>
                  <input
                    placeholder={txModal.mode === 'restock' ? 'Bill No.' : 'e.g. Batch #12'}
                    value={txBillNo}
                    onChange={(e) => setTxBillNo(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 mb-1">Notes</label>
                <input
                  placeholder="Optional notes..."
                  value={txNotes}
                  onChange={(e) => setTxNotes(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-zinc-300"
                />
              </div>

              <div className="bg-zinc-50 rounded-xl p-3 space-y-1 border border-zinc-200">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-600">
                    {txModal.mode === 'restock' ? 'Total Bill (incl. GST):' : 'Total Used Value:'}
                  </span>
                  <span className={`font-mono font-black text-sm ${txModal.mode === 'restock' ? 'text-red-700' : 'text-blue-700'}`}>
                    {formatINR(txQty * txPrice * (1 + txGst / 100))}
                  </span>
                </div>
                {txModal.mode === 'restock' && txTds > 0 && (
                  <>
                    <div className="flex items-center justify-between text-amber-700">
                      <span className="font-semibold">Less TDS 194C ({txTds}%):</span>
                      <span className="font-mono font-bold">-{formatINR((txQty * txPrice * txTds) / 100)}</span>
                    </div>
                    <div className="flex items-center justify-between border-t border-zinc-200 pt-1">
                      <span className="font-bold text-zinc-800">Net Payable:</span>
                      <span className="font-mono font-black text-sm text-red-700">
                        {formatINR(Math.max(0, txQty * txPrice * (1 + txGst / 100) - (txQty * txPrice * txTds) / 100))}
                      </span>
                    </div>
                  </>
                )}
              </div>

              {txModal.mode === 'restock' &&
                renderPaymentEditor(
                  txPayments,
                  setTxPayments,
                  Math.max(0, txQty * txPrice * (1 + txGst / 100) - (txQty * txPrice * txTds) / 100)
                )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTxModal(null)}
                  className="px-4 py-2 rounded-xl border border-zinc-200 bg-white font-semibold text-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={txSubmitting}
                  className={`px-5 py-2 rounded-xl font-bold text-white shadow-sm disabled:opacity-50 ${
                    txModal.mode === 'restock' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {txSubmitting ? 'Saving...' : txModal.mode === 'restock' ? 'Record Purchase' : 'Record Usage'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ADD / VIEW PAYMENTS MODAL FOR EXISTING PURCHASE LOG */}
      {payModalLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl border border-zinc-200 shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 bg-zinc-50">
              <div>
                <h3 className="text-sm font-black text-zinc-900">
                  Payments — {payModalLog.material_name}
                </h3>
                <p className="text-[11px] text-zinc-500">
                  Bill Total: <strong className="font-mono">{formatINR(payModalLog.total_amount)}</strong> · Paid:{' '}
                  <strong className="font-mono text-emerald-700">{formatINR(payModalLog.paid_amount || 0)}</strong> · Balance:{' '}
                  <strong className="font-mono text-red-600">
                    {formatINR(Math.max(0, Number(payModalLog.total_amount || 0) - Number(payModalLog.paid_amount || 0)))}
                  </strong>
                </p>
              </div>
              <button onClick={() => setPayModalLog(null)} className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveExtraPayments} className="overflow-y-auto p-6 space-y-4 text-xs">
              {Array.isArray(payModalLog.payments) && payModalLog.payments.length > 0 && (
                <div className="space-y-2">
                  <p className="font-bold text-zinc-700">Recorded Payments ({payModalLog.payments.length})</p>
                  <div className="space-y-1.5">
                    {payModalLog.payments.map((p: any, i: number) => (
                      <div key={p._id || i} className="flex items-center justify-between bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 font-mono">
                            <span className="font-black text-emerald-700">{formatINR(p.amount)}</span>
                            <span className="px-1.5 py-0.5 rounded bg-white border border-zinc-200 text-[10px] font-bold">
                              {methodLabel(p.payment_method)}
                            </span>
                            <span className="text-zinc-700">
                              {p.payment_method === 'cash' ? 'Cash' : `Txn: ${p.txn_id || '—'}`}
                            </span>
                            {p.paid_by && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-sans font-bold">
                                From: {p.paid_by}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-zinc-500">
                            {p.date ? new Date(p.date).toLocaleDateString('en-IN') : ''} · Added by: {p.added_by || 'Admin'}
                          </p>
                        </div>
                        {p._id && (
                          <button
                            type="button"
                            onClick={() => handleDeletePaymentEntry(payModalLog._id, p._id)}
                            className="p-1.5 rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600"
                            title="Delete payment entry"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {renderPaymentEditor(
                payModalEntries,
                setPayModalEntries,
                Math.max(0, Number(payModalLog.total_amount || 0) - Number(payModalLog.paid_amount || 0))
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={() => setPayModalLog(null)}
                  className="px-4 py-2 rounded-xl border border-zinc-200 bg-white font-semibold text-zinc-700"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={paySaving}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black shadow-sm disabled:opacity-50"
                >
                  {paySaving ? 'Saving...' : 'Save Payment(s)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
