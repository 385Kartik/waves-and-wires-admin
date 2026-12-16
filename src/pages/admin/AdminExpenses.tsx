import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ListChecks, Layers, Plus, Search, ChevronRight, ChevronDown,
  Pencil, Trash2, Highlighter, RotateCcw, FolderPlus, X, Check, Calendar, CreditCard,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiClient } from '@/api/client';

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

interface ExpenseCategory {
  _id: string;
  name: string;
  color: string;
}

interface ExpenseItem {
  _id: string;
  title: string;
  amount: number;
  paid_amount?: number;
  payment_status?: 'pending' | 'partial' | 'paid';
  payments?: PaymentEntry[];
  category_id?: string;
  category_name: string;
  payment_method: string;
  txn_id: string;
  details: string;
  date: string;
  is_highlighted: boolean;
  is_deleted: boolean;
  created_by: string;
  created_at: string;
}

const COLOR_MAP: Record<string, {
  dot: string;
  border: string;
  headerBg: string;
  badgeBg: string;
  badgeText: string;
  pillRing: string;
}> = {
  blue: {
    dot: 'bg-blue-500',
    border: 'border-l-blue-500',
    headerBg: 'bg-blue-50/70',
    badgeBg: 'bg-blue-100',
    badgeText: 'text-blue-700',
    pillRing: 'ring-blue-400',
  },
  emerald: {
    dot: 'bg-emerald-500',
    border: 'border-l-emerald-500',
    headerBg: 'bg-emerald-50/70',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-700',
    pillRing: 'ring-emerald-400',
  },
  purple: {
    dot: 'bg-purple-500',
    border: 'border-l-purple-500',
    headerBg: 'bg-purple-50/70',
    badgeBg: 'bg-purple-100',
    badgeText: 'text-purple-700',
    pillRing: 'ring-purple-400',
  },
  pink: {
    dot: 'bg-pink-500',
    border: 'border-l-pink-500',
    headerBg: 'bg-pink-50/70',
    badgeBg: 'bg-pink-100',
    badgeText: 'text-pink-700',
    pillRing: 'ring-pink-400',
  },
  teal: {
    dot: 'bg-teal-500',
    border: 'border-l-teal-500',
    headerBg: 'bg-teal-50/70',
    badgeBg: 'bg-teal-100',
    badgeText: 'text-teal-700',
    pillRing: 'ring-teal-400',
  },
  orange: {
    dot: 'bg-orange-500',
    border: 'border-l-orange-500',
    headerBg: 'bg-orange-50/70',
    badgeBg: 'bg-orange-100',
    badgeText: 'text-orange-700',
    pillRing: 'ring-orange-400',
  },
  amber: {
    dot: 'bg-amber-500',
    border: 'border-l-amber-500',
    headerBg: 'bg-amber-50/70',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
    pillRing: 'ring-amber-400',
  },
  slate: {
    dot: 'bg-zinc-400',
    border: 'border-l-zinc-400',
    headerBg: 'bg-zinc-50',
    badgeBg: 'bg-zinc-200/80',
    badgeText: 'text-zinc-700',
    pillRing: 'ring-zinc-400',
  },
};

const PAYMENT_MODES = [
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'card', label: 'Card' },
  { value: 'cheque', label: 'Cheque' },
];

const modeLabel = (m: string) =>
  PAYMENT_MODES.find((x) => x.value === m)?.label || m?.toUpperCase() || 'Cash';

const emptyPaymentRow = (dateStr?: string): PaymentEntry => ({
  payment_method: 'upi',
  amount: '',
  txn_id: '',
  paid_by: '',
  isNewPaidBy: false,
  date: dateStr || new Date().toISOString().split('T')[0],
});

const formatINR = (val: number) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const formatStamp = (d: string) => {
  if (!d) return '';
  return new Date(d).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

export default function AdminExpenses() {
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [paymentAccounts, setPaymentAccounts] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedCat, setSelectedCat] = useState<string>('all'); // 'all' | 'uncategorized' | cat._id
  const [modeTab, setModeTab] = useState<string>('all'); // 'all' | 'upi' | 'cash' | 'bank_transfer' | 'card' | 'deleted'
  const [highlightedOnly, setHighlightedOnly] = useState(false);
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month' | 'custom'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [amountFilter, setAmountFilter] = useState<'all' | 'desc' | 'asc' | 'gt1000' | 'gt5000' | 'gt10000'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Expanded accordions
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});

  // Quick-add bar state
  const [newCatId, setNewCatId] = useState<string>('auto');
  const [newTitle, setNewTitle] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newMode, setNewMode] = useState('upi');
  const [newTxnId, setNewTxnId] = useState('');
  const [newPaidBy, setNewPaidBy] = useState('');
  const [isNewQuickPaidBy, setIsNewQuickPaidBy] = useState(false);
  const [newDetails, setNewDetails] = useState('');
  const [newDate, setNewDate] = useState(new Date().toISOString().split('T')[0]);
  const [newPayType, setNewPayType] = useState<'paid' | 'pending' | 'split'>('paid');
  const [newPayments, setNewPayments] = useState<PaymentEntry[]>([]);
  const [adding, setAdding] = useState(false);

  // Add / View Payments Modal for existing expense
  const [payModalExp, setPayModalExp] = useState<ExpenseItem | null>(null);
  const [payModalEntries, setPayModalEntries] = useState<PaymentEntry[]>([emptyPaymentRow()]);
  const [paySaving, setPaySaving] = useState(false);
  const [editingPayment, setEditingPayment] = useState<{
    paymentId: string;
    payment_method: string;
    amount: string;
    txn_id: string;
    paid_by: string;
    date: string;
  } | null>(null);

  // Category modal state (add / edit)
  const [catModal, setCatModal] = useState<{ mode: 'add' | 'edit'; cat?: ExpenseCategory } | null>(null);
  const [catNameInput, setCatNameInput] = useState('');
  const [catColorInput, setCatColorInput] = useState('blue');
  const [catSaving, setCatSaving] = useState(false);

  // Inline cell edit state
  const [editingCell, setEditingCell] = useState<{
    id: string;
    field: 'title' | 'amount' | 'details' | 'date' | 'txn_id';
    value: string;
  } | null>(null);

  const fetchExpenses = useCallback(async () => {
    try {
      setLoading(true);
      const res: any = await apiClient.get('/expenses');
      const cats: ExpenseCategory[] = Array.isArray(res?.data?.categories) ? res.data.categories : [];
      const exps: ExpenseItem[] = Array.isArray(res?.data?.expenses) ? res.data.expenses : [];
      setCategories(cats);
      setExpenses(exps);
      if (Array.isArray(res?.data?.payment_accounts)) {
        setPaymentAccounts(res.data.payment_accounts);
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to load expenses');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchExpenses();
  }, [fetchExpenses]);

  const activeExpenses = useMemo(() => expenses.filter((e) => !e.is_deleted), [expenses]);
  const deletedExpenses = useMemo(() => expenses.filter((e) => e.is_deleted), [expenses]);

  // Date-filtered + search + amount-filtered expenses (excluding modeTab for tab counts, or applying date+cat)
  const matchesDate = useCallback(
    (dStr: string) => {
      if (dateFilter === 'all') return true;
      const d = new Date(dStr);
      if (isNaN(d.getTime())) return true;
      const now = new Date();
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());

      if (dateFilter === 'today') {
        return d >= startOfDay;
      }
      if (dateFilter === 'week') {
        const weekAgo = new Date(startOfDay);
        weekAgo.setDate(weekAgo.getDate() - 7);
        return d >= weekAgo;
      }
      if (dateFilter === 'month') {
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        return d >= monthStart;
      }
      if (dateFilter === 'custom') {
        if (dateFrom && d < new Date(dateFrom)) return false;
        if (dateTo) {
          const end = new Date(dateTo);
          end.setHours(23, 59, 59, 999);
          if (d > end) return false;
        }
        return true;
      }
      return true;
    },
    [dateFilter, dateFrom, dateTo]
  );

  const filteredExpenses = useMemo(() => {
    const base = modeTab === 'deleted' ? deletedExpenses : activeExpenses;
    let list = base.filter((e) => {
      if (selectedCat === 'uncategorized') {
        if (e.category_id) return false;
      } else if (selectedCat !== 'all') {
        if (String(e.category_id || '') !== selectedCat) return false;
      }

      if (modeTab !== 'all' && modeTab !== 'deleted') {
        if (e.payment_method !== modeTab) return false;
      }

      if (highlightedOnly && !e.is_highlighted) return false;
      if (!matchesDate(e.date)) return false;

      if (amountFilter === 'gt1000' && Number(e.amount) < 1000) return false;
      if (amountFilter === 'gt5000' && Number(e.amount) < 5000) return false;
      if (amountFilter === 'gt10000' && Number(e.amount) < 10000) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${e.title} ${e.details} ${e.category_name} ${e.txn_id} ${e.created_by}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (amountFilter === 'desc') {
      list = [...list].sort((a, b) => Number(b.amount) - Number(a.amount));
    } else if (amountFilter === 'asc') {
      list = [...list].sort((a, b) => Number(a.amount) - Number(b.amount));
    }
    return list;
  }, [
    modeTab,
    deletedExpenses,
    activeExpenses,
    selectedCat,
    highlightedOnly,
    matchesDate,
    amountFilter,
    searchQuery,
  ]);

  // Global KPI stats (respecting date filter so user sees total for selected date range too!)
  const dateScopedActive = useMemo(
    () => activeExpenses.filter((e) => matchesDate(e.date)),
    [activeExpenses, matchesDate]
  );

  const totalExpenseAmount = useMemo(
    () => dateScopedActive.reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [dateScopedActive]
  );

  const filteredTotalAmount = useMemo(
    () => filteredExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0),
    [filteredExpenses]
  );

  const modeCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: activeExpenses.length,
      upi: 0,
      cash: 0,
      bank_transfer: 0,
      card: 0,
      highlighted: 0,
      deleted: deletedExpenses.length,
    };
    for (const e of activeExpenses) {
      if (counts[e.payment_method] !== undefined) counts[e.payment_method] += 1;
      if (e.is_highlighted) counts.highlighted += 1;
    }
    return counts;
  }, [activeExpenses, deletedExpenses]);

  const sanitizePayments = (list: PaymentEntry[]) =>
    list
      .filter((p) => Number(p.amount) > 0)
      .map((p) => ({
        payment_method: p.payment_method,
        amount: Number(p.amount),
        txn_id: p.payment_method === 'cash' ? 'Cash' : (p.txn_id || '').trim(),
        paid_by: (p.paid_by || '').trim(),
        date: p.date || new Date().toISOString().split('T')[0],
      }));

  const handleQuickAdd = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newTitle.trim()) {
      toast.error('Expense name is required');
      return;
    }
    const splitSum = newPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const amt = newPayType === 'split' && !Number(newAmount) ? splitSum : Number(newAmount);
    if (!amt || amt <= 0) {
      toast.error('Enter a valid amount (> 0)');
      return;
    }

    let paymentsPayload: any[] = [];
    if (newPayType === 'paid') {
      paymentsPayload = [
        {
          payment_method: newMode,
          amount: amt,
          txn_id: newMode === 'cash' ? 'Cash' : newTxnId.trim(),
          paid_by: newPaidBy.trim(),
          date: newDate,
        },
      ];
    } else if (newPayType === 'split') {
      paymentsPayload = sanitizePayments(newPayments);
    }

    try {
      setAdding(true);
      const res: any = await apiClient.post('/expenses', {
        title: newTitle.trim(),
        amount: amt,
        category_id: newCatId,
        payment_method: newMode,
        txn_id: newMode === 'cash' ? 'Cash' : newTxnId.trim(),
        details: newDetails.trim(),
        date: newDate,
        payments: paymentsPayload,
      });
      toast.success(`Expense "${res?.data?.title || newTitle}" added (${res?.data?.category_name || 'Saved'})!`);
      setNewTitle('');
      setNewAmount('');
      setNewTxnId('');
      setNewPaidBy('');
      setIsNewQuickPaidBy(false);
      setNewDetails('');
      setNewPayType('paid');
      setNewPayments([]);
      if (res?.data?.category_id) {
        setExpandedCats((p) => ({ ...p, [String(res.data.category_id)]: true }));
      } else {
        setExpandedCats((p) => ({ ...p, uncategorized: true }));
      }
      fetchExpenses();
    } catch (err: any) {
      toast.error(err.message || 'Failed to add expense');
    } finally {
      setAdding(false);
    }
  };

  const handleSaveExtraPayments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalExp) return;
    const valid = sanitizePayments(payModalEntries);
    if (valid.length === 0) {
      toast.error('Enter at least one valid payment amount (> 0)');
      return;
    }
    try {
      setPaySaving(true);
      await apiClient.post(`/expenses/${payModalExp._id}/payments`, { payments: valid });
      toast.success('Payment recorded!');
      setPayModalExp(null);
      fetchExpenses();
    } catch (err: any) {
      toast.error(err.message || 'Failed to add payment');
    } finally {
      setPaySaving(false);
    }
  };

  const handleDeletePaymentEntry = async (expId: string, paymentId: string) => {
    if (!window.confirm('Remove this payment entry?')) return;
    try {
      const res: any = await apiClient.delete(`/expenses/${expId}/payments/${paymentId}`);
      toast.success('Payment removed');
      if (res?.data) setPayModalExp(res.data);
      fetchExpenses();
    } catch (err: any) {
      toast.error(err.message || 'Failed to remove payment');
    }
  };

  const handleUpdatePaymentEntry = async () => {
    if (!payModalExp || !editingPayment) return;
    const amt = Number(editingPayment.amount);
    if (!amt || amt <= 0) {
      toast.error('Amount must be > 0');
      return;
    }
    try {
      setPaySaving(true);
      const res: any = await apiClient.put(
        `/expenses/${payModalExp._id}/payments/${editingPayment.paymentId}`,
        {
          payment_method: editingPayment.payment_method,
          amount: amt,
          txn_id: editingPayment.payment_method === 'cash' ? 'Cash' : editingPayment.txn_id.trim(),
          paid_by: editingPayment.paid_by.trim(),
          date: editingPayment.date,
        }
      );
      toast.success('Payment updated');
      setEditingPayment(null);
      if (res?.data) setPayModalExp(res.data);
      fetchExpenses();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update payment');
    } finally {
      setPaySaving(false);
    }
  };

  const handleInlineSave = async () => {
    if (!editingCell) return;
    const { id, field, value } = editingCell;
    setEditingCell(null);
    try {
      const payload: any = {};
      payload[field] = field === 'amount' ? Number(value || 0) : value;
      await apiClient.put(`/expenses/${id}`, payload);
      setExpenses((prev) =>
        prev.map((x) => (x._id === id ? { ...x, [field]: payload[field] } : x))
      );
      toast.success('Updated');
    } catch (err: any) {
      toast.error(err.message || 'Update failed');
    }
  };

  const handleToggleHighlight = async (exp: ExpenseItem) => {
    try {
      const next = !exp.is_highlighted;
      await apiClient.put(`/expenses/${exp._id}`, { is_highlighted: next });
      setExpenses((prev) =>
        prev.map((x) => (x._id === exp._id ? { ...x, is_highlighted: next } : x))
      );
    } catch (err: any) {
      toast.error(err.message || 'Failed');
    }
  };

  const handleChangeExpenseCategory = async (exp: ExpenseItem, catId: string) => {
    try {
      const res: any = await apiClient.put(`/expenses/${exp._id}`, { category_id: catId });
      if (res?.data) {
        setExpenses((prev) => prev.map((x) => (x._id === exp._id ? res.data : x)));
      }
      toast.success('Category updated');
    } catch (err: any) {
      toast.error(err.message || 'Failed');
    }
  };

  const handleDeleteExpense = async (exp: ExpenseItem) => {
    if (exp.is_deleted && !window.confirm(`Permanently delete "${exp.title}"?`)) return;
    try {
      await apiClient.delete(`/expenses/${exp._id}${exp.is_deleted ? '?permanent=true' : ''}`);
      toast.success(exp.is_deleted ? 'Permanently deleted' : 'Moved to Deleted');
      fetchExpenses();
    } catch (err: any) {
      toast.error(err.message || 'Delete failed');
    }
  };

  const handleRestoreExpense = async (exp: ExpenseItem) => {
    try {
      await apiClient.post(`/expenses/${exp._id}/restore`);
      toast.success('Restored');
      fetchExpenses();
    } catch (err: any) {
      toast.error(err.message || 'Restore failed');
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catModal || !catNameInput.trim()) return;
    try {
      setCatSaving(true);
      if (catModal.mode === 'add') {
        await apiClient.post('/expenses/categories', {
          name: catNameInput.trim(),
          color: catColorInput,
        });
        toast.success(`Category "${catNameInput.trim()}" added!`);
      } else if (catModal.cat) {
        await apiClient.put(`/expenses/categories/${catModal.cat._id}`, {
          name: catNameInput.trim(),
          color: catColorInput,
        });
        toast.success('Category updated!');
      }
      setCatModal(null);
      fetchExpenses();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save category');
    } finally {
      setCatSaving(false);
    }
  };

  const handleDeleteCategory = async (cat: ExpenseCategory) => {
    if (!window.confirm(`Delete category "${cat.name}"? Its expenses will move to Uncategorized.`)) return;
    try {
      await apiClient.delete(`/expenses/categories/${cat._id}`);
      toast.success('Category deleted');
      if (selectedCat === cat._id) setSelectedCat('all');
      fetchExpenses();
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete category');
    }
  };

  // Group filteredExpenses by category (preserving category order, plus Uncategorized at the bottom)
  const groupedSections = useMemo(() => {
    const groups: Array<{
      key: string;
      cat?: ExpenseCategory;
      name: string;
      color: string;
      items: ExpenseItem[];
      total: number;
    }> = [];

    for (const cat of categories) {
      if (selectedCat !== 'all' && selectedCat !== cat._id) continue;
      const items = filteredExpenses.filter((e) => String(e.category_id || '') === cat._id);
      if (items.length === 0 && (searchQuery.trim() || modeTab !== 'all' || highlightedOnly || dateFilter !== 'all' || amountFilter !== 'all')) {
        continue;
      }
      const total = items.reduce((s, e) => s + Number(e.amount || 0), 0);
      groups.push({ key: cat._id, cat, name: cat.name, color: cat.color || 'blue', items, total });
    }

    const uncatItems = filteredExpenses.filter((e) => !e.category_id);
    if (uncatItems.length > 0 || selectedCat === 'uncategorized') {
      const total = uncatItems.reduce((s, e) => s + Number(e.amount || 0), 0);
      groups.push({ key: 'uncategorized', name: 'Uncategorized', color: 'slate', items: uncatItems, total });
    }

    return groups;
  }, [categories, filteredExpenses, selectedCat, searchQuery, modeTab, highlightedOnly, dateFilter, amountFilter]);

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
      <div className="bg-zinc-50 rounded-2xl p-3.5 border border-zinc-200/80 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-orange-600" />
            <span className="font-bold text-xs text-zinc-800">Payment Entries (Split / Partial Payments)</span>
          </div>
          <button
            type="button"
            onClick={() => setEntries((prev) => [...prev, emptyPaymentRow(newDate)])}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-bold text-[11px]"
          >
            <Plus className="h-3.5 w-3.5" /> Add Payment
          </button>
        </div>

        {entries.length === 0 ? (
          <p className="text-[11px] text-zinc-500 italic">
            No payment rows added. Click "+ Add Payment" to add UPI / Bank / Cash entries.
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
                    {PAYMENT_MODES.map((m) => (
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
                    title="Remove row"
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
    <div className="min-h-screen bg-[#faf7f2] p-4 sm:p-6 lg:p-7 space-y-4">
      <div className="max-w-[1600px] mx-auto space-y-4">
        {/* TOP HEADER + KPI CARDS */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-white border border-zinc-200/90 shadow-2xs flex items-center justify-center text-zinc-700">
              <ListChecks className="h-4 w-4" />
            </div>
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="text-xl font-black text-zinc-900 tracking-tight">Expenses</h1>
              <p className="text-xs text-zinc-500">
                Shared expense tracker. Type in the box and press Enter.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-white rounded-2xl border border-zinc-200/80 px-4 py-2.5 shadow-2xs min-w-[170px]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">TOTAL EXPENSE</p>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="text-xl font-black text-zinc-900 font-mono">{formatINR(totalExpenseAmount)}</span>
                <span className="text-[11px] text-zinc-500">{dateScopedActive.length} entries</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-zinc-200/80 px-4 py-2.5 shadow-2xs min-w-[140px]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">TOTAL CATEGORIES</p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-xl font-black text-zinc-900">{categories.length}</span>
                <Layers className="h-4 w-4 text-zinc-400" />
              </div>
            </div>
          </div>
        </div>

        {/* CATEGORY PILLS ROW */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCat('all')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all border ${
              selectedCat === 'all'
                ? 'bg-orange-50 text-orange-700 border-orange-400 shadow-2xs'
                : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
            }`}
          >
            <span>All</span>
            <span className="font-mono text-[11px] opacity-75">{dateScopedActive.length}</span>
          </button>

          {categories.map((cat) => {
            const c = COLOR_MAP[cat.color] || COLOR_MAP.blue;
            const catItems = dateScopedActive.filter((e) => String(e.category_id || '') === cat._id);
            const catSum = catItems.reduce((s, e) => s + Number(e.amount || 0), 0);
            const active = selectedCat === cat._id;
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
      <div className="bg-zinc-50 rounded-2xl p-3.5 border border-zinc-200/80 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-orange-600" />
            <span className="font-bold text-xs text-zinc-800">Payment Entries (Split / Partial Payments)</span>
          </div>
          <button
            type="button"
            onClick={() => setEntries((prev) => [...prev, emptyPaymentRow(newDate)])}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-bold text-[11px]"
          >
            <Plus className="h-3.5 w-3.5" /> Add Payment
          </button>
        </div>

        {entries.length === 0 ? (
          <p className="text-[11px] text-zinc-500 italic">
            No payment rows added. Click "+ Add Payment" to add UPI / Bank / Cash entries.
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
                    {PAYMENT_MODES.map((m) => (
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
                    title="Remove row"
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
              <button
                key={cat._id}
                type="button"
                onClick={() => setSelectedCat(active ? 'all' : cat._id)}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all border ${
                  active
                    ? `bg-white text-zinc-900 border-zinc-900 ring-2 ${c.pillRing} shadow-2xs`
                    : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${c.dot}`} />
                <span>{cat.name}</span>
                <span className="text-[11px] text-zinc-400 font-mono">{catItems.length}</span>
                {catSum > 0 && (
                  <span className="text-[11px] font-mono font-bold text-zinc-800">{formatINR(catSum)}</span>
                )}
              </button>
            );
          })}

          {dateScopedActive.some((e) => !e.category_id) && (
            <button
              type="button"
              onClick={() => setSelectedCat(selectedCat === 'uncategorized' ? 'all' : 'uncategorized')}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all border ${
                selectedCat === 'uncategorized'
                  ? 'bg-white text-zinc-900 border-zinc-800 shadow-2xs'
                  : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-zinc-400" />
              <span>Uncategorized</span>
              <span className="text-[11px] text-zinc-400 font-mono">
                {dateScopedActive.filter((e) => !e.category_id).length}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setCatModal({ mode: 'add' });
              setCatNameInput('');
              setCatColorInput('blue');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white text-zinc-700 border border-zinc-200 hover:bg-zinc-50"
          >
            <FolderPlus className="h-3.5 w-3.5 text-zinc-500" /> Add category
          </button>
        </div>

        {/* QUICK ADD INLINE BAR (DITTO LIKE SCREENSHOT) */}
        <form onSubmit={handleQuickAdd} className="space-y-2">
          <div className="bg-[#fdf6ed] border border-orange-200/80 rounded-2xl p-2 flex flex-wrap lg:flex-nowrap items-center gap-2 shadow-2xs">
            <button
              type="submit"
              disabled={adding}
              title="Add expense"
              className="h-8 w-8 rounded-xl flex items-center justify-center text-orange-600 hover:bg-orange-100 shrink-0 transition-colors"
            >
              <Plus className="h-4 w-4" />
            </button>

            <select
              value={newCatId}
              onChange={(e) => setNewCatId(e.target.value)}
              className="h-8 px-2.5 rounded-xl bg-white/90 border border-orange-200/60 text-xs font-medium text-zinc-700 focus:outline-none min-w-[130px]"
            >
              <option value="auto">Auto Category</option>
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
              <option value="uncategorized">Uncategorized</option>
            </select>

            <input
              type="text"
              placeholder="New expense... press Enter"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="flex-1 min-w-[160px] h-8 px-3 rounded-xl bg-white/80 border border-orange-200/50 text-xs text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:bg-white"
            />

            <input
              type="number"
              min="0"
              step="0.01"
              placeholder={newPayType === 'split' ? 'Total Bill ₹ (auto)' : '₹ Amount'}
              title={newPayType === 'split' ? 'Total bill amount (optional — auto-sums split rows if left blank)' : 'Expense amount'}
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
              className="w-32 h-8 px-2.5 rounded-xl bg-white/80 border border-orange-200/50 text-xs font-mono font-bold text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:bg-white"
            />

            <select
              value={newPayType}
              onChange={(e) => {
                const v = e.target.value as 'paid' | 'pending' | 'split';
                setNewPayType(v);
                if (v === 'split' && newPayments.length === 0) {
                  setNewPayments([emptyPaymentRow(newDate)]);
                }
              }}
              className="h-8 px-2 rounded-xl bg-white/90 border border-orange-200/60 text-xs font-semibold text-zinc-700 focus:outline-none"
            >
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="split">+ Split Pay</option>
            </select>

            {newPayType === 'paid' && (
              <>
                <select
                  value={newMode}
                  onChange={(e) => {
                    const m = e.target.value;
                    setNewMode(m);
                    if (m === 'cash') setNewTxnId('Cash');
                    else if (newTxnId === 'Cash') setNewTxnId('');
                  }}
                  className="h-8 px-2 rounded-xl bg-white/90 border border-orange-200/60 text-xs font-medium text-zinc-700 focus:outline-none"
                >
                  {PAYMENT_MODES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  readOnly={newMode === 'cash'}
                  placeholder={newMode === 'cash' ? 'Cash' : 'Txn ID'}
                  value={newMode === 'cash' ? 'Cash' : newTxnId}
                  onChange={(e) => setNewTxnId(e.target.value)}
                  className={`w-28 h-8 px-2.5 rounded-xl border text-xs font-mono focus:outline-none ${
                    newMode === 'cash'
                      ? 'bg-zinc-100/80 border-zinc-200 text-zinc-500 font-bold'
                      : 'bg-white/80 border-orange-200/50 text-zinc-800 focus:bg-white'
                  }`}
                />

                {paymentAccounts.length > 0 && !isNewQuickPaidBy ? (
                  <select
                    value={newPaidBy}
                    onChange={(e) => {
                      if (e.target.value === '__new__') {
                        setNewPaidBy('');
                        setIsNewQuickPaidBy(true);
                      } else {
                        setNewPaidBy(e.target.value);
                      }
                    }}
                    className="h-8 px-2 rounded-xl bg-white/90 border border-orange-200/60 text-xs font-medium text-zinc-700 focus:outline-none max-w-[140px]"
                  >
                    <option value="">Paid From...</option>
                    {paymentAccounts.map((acc) => (
                      <option key={acc} value={acc}>{acc}</option>
                    ))}
                    <option value="__new__">+ New Name...</option>
                  </select>
                ) : (
                  <div className="inline-flex items-center gap-1">
                    <input
                      type="text"
                      placeholder="Paid from (e.g. Mamta)"
                      value={newPaidBy}
                      onChange={(e) => setNewPaidBy(e.target.value)}
                      className="w-36 h-8 px-2.5 rounded-xl bg-white/80 border border-orange-200/50 text-xs text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:bg-white"
                    />
                    {paymentAccounts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => { setIsNewQuickPaidBy(false); setNewPaidBy(''); }}
                        className="px-1.5 h-8 rounded-lg border border-orange-200/60 bg-white text-[10px] font-semibold text-zinc-600"
                      >
                        List
                      </button>
                    )}
                  </div>
                )}
              </>
            )}

            <input
              type="text"
              placeholder="Details (optional)"
              value={newDetails}
              onChange={(e) => setNewDetails(e.target.value)}
              className="flex-1 min-w-[120px] h-8 px-3 rounded-xl bg-white/80 border border-orange-200/50 text-xs text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:bg-white"
            />

            <input
              type="date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="h-8 px-2 rounded-xl bg-white/90 border border-orange-200/60 text-xs text-zinc-700 focus:outline-none"
            />

            <button
              type="submit"
              disabled={adding}
              className="text-[11px] font-semibold text-zinc-500 hover:text-orange-700 px-2 whitespace-nowrap"
            >
              {adding ? 'Saving...' : 'Enter to save'}
            </button>
          </div>

          {newPayType === 'split' &&
            renderPaymentEditor(
              newPayments,
              setNewPayments,
              Number(newAmount || 0) || newPayments.reduce((s, p) => s + Number(p.amount || 0), 0)
            )}
        </form>

        {/* FILTER BAR: MODE TABS + HIGHLIGHTED + DATE FILTER + AMOUNT FILTER + SEARCH */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-white border border-zinc-200/80 rounded-full p-1 inline-flex items-center gap-1">
              {[
                { key: 'all', label: `All (${modeCounts.all})` },
                { key: 'upi', label: `UPI (${modeCounts.upi})` },
                { key: 'cash', label: `Cash (${modeCounts.cash})` },
                { key: 'bank_transfer', label: `Bank (${modeCounts.bank_transfer})` },
                { key: 'card', label: `Card (${modeCounts.card})` },
                { key: 'deleted', label: `Deleted (${modeCounts.deleted})` },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setModeTab(t.key)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                    modeTab === t.key
                      ? 'bg-zinc-100 text-zinc-900 font-bold shadow-2xs'
                      : 'text-zinc-500 hover:text-zinc-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setHighlightedOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                highlightedOnly
                  ? 'bg-amber-50 text-amber-800 border-amber-400'
                  : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
              }`}
            >
              <Highlighter className="h-3.5 w-3.5" /> Highlighted ({modeCounts.highlighted})
            </button>

            {/* Date-wise filter */}
            <div className="inline-flex items-center gap-1.5 bg-white border border-zinc-200 rounded-full px-3 py-1">
              <Calendar className="h-3.5 w-3.5 text-zinc-400" />
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as any)}
                className="text-xs font-semibold text-zinc-700 bg-transparent focus:outline-none"
              >
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="week">Last 7 Days</option>
                <option value="month">This Month</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>

            {dateFilter === 'custom' && (
              <div className="inline-flex items-center gap-1.5 bg-white border border-zinc-200 rounded-full px-3 py-1 text-xs">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="text-xs text-zinc-700 focus:outline-none"
                />
                <span className="text-zinc-400">to</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="text-xs text-zinc-700 focus:outline-none"
                />
              </div>
            )}

            {/* Expense-wise / Amount filter */}
            <select
              value={amountFilter}
              onChange={(e) => setAmountFilter(e.target.value as any)}
              className="h-8 px-3 rounded-full bg-white border border-zinc-200 text-xs font-semibold text-zinc-700 focus:outline-none"
            >
              <option value="all">Expense Filter: All</option>
              <option value="desc">Highest Amount First</option>
              <option value="asc">Lowest Amount First</option>
              <option value="gt1000">₹1,000 &amp; above</option>
              <option value="gt5000">₹5,000 &amp; above</option>
              <option value="gt10000">₹10,000 &amp; above</option>
            </select>
          </div>

          <div className="flex items-center gap-2.5">
            {(selectedCat !== 'all' || modeTab !== 'all' || dateFilter !== 'all' || amountFilter !== 'all' || highlightedOnly || searchQuery) && (
              <span className="text-xs font-mono font-bold text-zinc-700 bg-white border border-zinc-200 px-3 py-1.5 rounded-full">
                Filtered: {formatINR(filteredTotalAmount)}
              </span>
            )}
            <div className="relative min-w-[230px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search expense or name"
                className="w-full h-8 pl-8 pr-7 rounded-full bg-white border border-zinc-200 text-xs text-zinc-700 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-orange-300"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* CATEGORY ACCORDION GROUPS */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-zinc-200/80 py-16 text-center text-xs text-zinc-500">
            Loading expenses...
          </div>
        ) : groupedSections.length === 0 ? (
          <div className="bg-white rounded-2xl border border-zinc-200/80 py-16 text-center space-y-2">
            <p className="text-sm font-bold text-zinc-700">No expenses match the selected filters</p>
            <p className="text-xs text-zinc-400">Type an expense in the bar above and press Enter to add one.</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {groupedSections.map((sec) => {
              const c = COLOR_MAP[sec.color] || COLOR_MAP.blue;
              const isExpanded = Boolean(expandedCats[sec.key]);
              const pct = totalExpenseAmount > 0 ? Math.round((sec.total / totalExpenseAmount) * 100) : 0;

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
      <div className="bg-zinc-50 rounded-2xl p-3.5 border border-zinc-200/80 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-orange-600" />
            <span className="font-bold text-xs text-zinc-800">Payment Entries (Split / Partial Payments)</span>
          </div>
          <button
            type="button"
            onClick={() => setEntries((prev) => [...prev, emptyPaymentRow(newDate)])}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-bold text-[11px]"
          >
            <Plus className="h-3.5 w-3.5" /> Add Payment
          </button>
        </div>

        {entries.length === 0 ? (
          <p className="text-[11px] text-zinc-500 italic">
            No payment rows added. Click "+ Add Payment" to add UPI / Bank / Cash entries.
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
                    {PAYMENT_MODES.map((m) => (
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
                    title="Remove row"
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
                <div
                  key={sec.key}
                  className={`bg-white rounded-2xl border border-zinc-200/80 border-l-4 ${c.border} shadow-2xs overflow-hidden`}
                >
                  {/* Accordion Header */}
                  <div
                    onClick={() => setExpandedCats((p) => ({ ...p, [sec.key]: !p[sec.key] }))}
                    className={`${c.headerBg} px-4 py-3 flex items-center justify-between cursor-pointer select-none`}
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 text-zinc-600" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-zinc-600" />
                      )}
                      <span className={`h-2.5 w-2.5 rounded-full ${c.dot}`} />
                      <span className="text-sm font-bold text-zinc-900">{sec.name}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${c.badgeBg} ${c.badgeText}`}>
                        {sec.items.length} {sec.items.length === 1 ? 'expense' : 'expenses'}
                      </span>
                      <span className="text-xs font-mono font-bold text-zinc-700">
                        {formatINR(sec.total)}
                      </span>
                      {pct > 0 && (
                        <span className="text-[11px] text-zinc-500">· {pct}% of total</span>
                      )}
                    </div>

                    {sec.cat && (
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => {
                            setCatModal({ mode: 'edit', cat: sec.cat });
                            setCatNameInput(sec.cat!.name);
                            setCatColorInput(sec.cat!.color || 'blue');
                          }}
                          className="p-1.5 rounded-lg text-zinc-500 hover:bg-white/80 hover:text-zinc-900"
                          title="Edit category"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(sec.cat!)}
                          className="p-1.5 rounded-lg text-red-400 hover:bg-white/80 hover:text-red-600"
                          title="Delete category"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Expanded Table */}
                  {isExpanded && (
                    sec.items.length === 0 ? (
                      <div className="px-6 py-6 text-xs text-zinc-400 bg-white">
                        No expenses in this category yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto bg-white">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-y border-zinc-200/80 bg-zinc-50/70 text-[10.5px] font-bold text-zinc-500 uppercase tracking-wider">
                              <th className="py-2.5 px-4 w-10">#</th>
                              <th className="py-2.5 px-3">Expense</th>
                              <th className="py-2.5 px-3">Amount (₹)</th>
                              <th className="py-2.5 px-3">Payments &amp; Txn IDs</th>
                              <th className="py-2.5 px-3">Details</th>
                              <th className="py-2.5 px-3">Category</th>
                              <th className="py-2.5 px-3">Date</th>
                              <th className="py-2.5 px-3">Added By</th>
                              <th className="py-2.5 px-4 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100 text-xs">
                            {sec.items.map((exp, idx) => (
                              <tr
                                key={exp._id}
                                className={`transition-colors ${
                                  exp.is_highlighted ? 'bg-amber-50/70' : 'hover:bg-zinc-50/70'
                                }`}
                              >
                                <td className="py-2.5 px-4 text-zinc-400 font-mono">{idx + 1}</td>

                                {/* EXPENSE TITLE */}
                                <td className="py-2.5 px-3 font-semibold text-zinc-900 min-w-[180px]">
                                  {editingCell?.id === exp._id && editingCell.field === 'title' ? (
                                    <div className="flex items-center gap-1">
                                      <input
                                        autoFocus
                                        value={editingCell.value}
                                        onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') handleInlineSave();
                                          if (e.key === 'Escape') setEditingCell(null);
                                        }}
                                        onBlur={handleInlineSave}
                                        className="w-full h-7 px-2 rounded border border-orange-400 text-xs focus:outline-none"
                                      />
                                    </div>
                                  ) : (
                                    <div className="flex items-center justify-between gap-2 group">
                                      <span>{exp.title}</span>
                                      <button
                                        type="button"
                                        onClick={() => setEditingCell({ id: exp._id, field: 'title', value: exp.title })}
                                        className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-zinc-700"
                                      >
                                        <Pencil className="h-3 w-3" />
                                      </button>
                                    </div>
                                  )}
                                </td>

                                {/* AMOUNT */}
                                <td className="py-2.5 px-3 font-mono font-bold text-zinc-900 whitespace-nowrap">
                                  {editingCell?.id === exp._id && editingCell.field === 'amount' ? (
                                    <input
                                      autoFocus
                                      type="number"
                                      step="0.01"
                                      value={editingCell.value}
                                      onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleInlineSave();
                                        if (e.key === 'Escape') setEditingCell(null);
                                      }}
                                      onBlur={handleInlineSave}
                                      className="w-24 h-7 px-2 rounded border border-orange-400 text-xs font-mono focus:outline-none"
                                    />
                                  ) : (
                                    <div className="flex items-center gap-1.5 group">
                                      <span>{formatINR(exp.amount)}</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingCell({ id: exp._id, field: 'amount', value: String(exp.amount) })
                                        }
                                        className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-zinc-700"
                                      >
                                        <Pencil className="h-3 w-3" />
                                      </button>
                                    </div>
                                  )}
                                </td>

                                {/* PAYMENTS & TXN IDS */}
                                <td className="py-2.5 px-3">
                                  <div className="space-y-1">
                                    {(() => {
                                      const hasPaymentsArray = Array.isArray(exp.payments) && exp.payments.length > 0;
                                      const paid = exp.paid_amount !== undefined ? Number(exp.paid_amount) : 0;
                                      const total = Number(exp.amount || 0);
                                      const status =
                                        exp.payment_status ||
                                        (paid >= total && total > 0 ? 'paid' : paid > 0 ? 'partial' : 'pending');
                                      const badgeCls =
                                        status === 'paid'
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                          : status === 'partial'
                                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                                          : 'bg-red-50 text-red-700 border-red-200';
                                      return (
                                        <>
                                          <div className="flex items-center gap-1.5">
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${badgeCls}`}>
                                              {status}
                                            </span>
                                            <span className="font-mono text-[10.5px] text-zinc-700">
                                              {formatINR(paid)} / {formatINR(total)}
                                            </span>
                                          </div>
                                          {hasPaymentsArray ? (
                                            <div className="space-y-0.5">
                                              {exp.payments!.map((p, i) => (
                                                <div
                                                  key={p._id || i}
                                                  onClick={() => {
                                                    setPayModalExp(exp);
                                                    setPayModalEntries([emptyPaymentRow()]);
                                                    if (p._id) {
                                                      setEditingPayment({
                                                        paymentId: p._id,
                                                        payment_method: p.payment_method || 'upi',
                                                        amount: String(p.amount || ''),
                                                        txn_id: p.payment_method === 'cash' ? 'Cash' : (p.txn_id || ''),
                                                        paid_by: p.paid_by || '',
                                                        date: p.date ? new Date(p.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
                                                      });
                                                    }
                                                  }}
                                                  title="Click to edit Txn ID / Payment"
                                                  className="group cursor-pointer text-[10px] font-mono text-zinc-600 bg-zinc-50 hover:bg-amber-50/70 border border-zinc-200/70 hover:border-amber-300 rounded px-1.5 py-0.5 whitespace-nowrap inline-flex items-center gap-1.5"
                                                >
                                                  <span>
                                                    {formatINR(Number(p.amount))} · {modeLabel(p.payment_method)} ·{' '}
                                                    <span className="text-zinc-800 font-semibold">
                                                      {p.payment_method === 'cash' ? 'Cash' : p.txn_id || 'No Txn ID'}
                                                    </span>
                                                    {p.paid_by && (
                                                      <span className="ml-1 text-orange-700 font-sans font-semibold">
                                                        · From: {p.paid_by}
                                                      </span>
                                                    )}
                                                  </span>
                                                  <Pencil className="h-2.5 w-2.5 text-zinc-400 group-hover:text-amber-700" />
                                                </div>
                                              ))}
                                            </div>
                                          ) : (
                                            <div className="text-[10.5px] text-zinc-500 whitespace-nowrap">
                                              <span className="inline-block px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700 font-semibold mr-1">
                                                {modeLabel(exp.payment_method)}
                                              </span>
                                              <span className="font-mono">
                                                {exp.payment_method === 'cash' ? 'Cash' : exp.txn_id || '—'}
                                              </span>
                                            </div>
                                          )}
                                        </>
                                      );
                                    })()}
                                  </div>
                                </td>

                                {/* DETAILS */}
                                <td className="py-2.5 px-3 text-zinc-600 min-w-[140px]">
                                  {editingCell?.id === exp._id && editingCell.field === 'details' ? (
                                    <input
                                      autoFocus
                                      value={editingCell.value}
                                      onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleInlineSave();
                                        if (e.key === 'Escape') setEditingCell(null);
                                      }}
                                      onBlur={handleInlineSave}
                                      className="w-full h-7 px-2 rounded border border-orange-400 text-xs focus:outline-none"
                                    />
                                  ) : (
                                    <div className="flex items-center justify-between gap-2 group">
                                      <span className="truncate max-w-[180px]">{exp.details || '—'}</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingCell({ id: exp._id, field: 'details', value: exp.details || '' })
                                        }
                                        className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-zinc-700"
                                      >
                                        <Pencil className="h-3 w-3" />
                                      </button>
                                    </div>
                                  )}
                                </td>

                                {/* CATEGORY */}
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <select
                                    value={exp.category_id || 'uncategorized'}
                                    onChange={(e) => handleChangeExpenseCategory(exp, e.target.value)}
                                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border border-transparent cursor-pointer focus:outline-none ${c.badgeBg} ${c.badgeText}`}
                                  >
                                    {categories.map((cat) => (
                                      <option key={cat._id} value={cat._id}>
                                        {cat.name}
                                      </option>
                                    ))}
                                    <option value="uncategorized">Uncategorized</option>
                                  </select>
                                </td>

                                {/* DATE */}
                                <td className="py-2.5 px-3 font-mono text-[11px] text-zinc-600 whitespace-nowrap">
                                  {editingCell?.id === exp._id && editingCell.field === 'date' ? (
                                    <input
                                      autoFocus
                                      type="date"
                                      value={editingCell.value}
                                      onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleInlineSave();
                                        if (e.key === 'Escape') setEditingCell(null);
                                      }}
                                      onBlur={handleInlineSave}
                                      className="h-7 px-1.5 rounded border border-orange-400 text-[11px] font-mono focus:outline-none"
                                    />
                                  ) : (
                                    <div className="flex items-center gap-1.5 group">
                                      <span>
                                        {exp.date
                                          ? new Date(exp.date).toLocaleDateString('en-IN', {
                                              day: '2-digit',
                                              month: 'short',
                                              year: 'numeric',
                                            })
                                          : '—'}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingCell({
                                            id: exp._id,
                                            field: 'date',
                                            value: exp.date ? new Date(exp.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
                                          })
                                        }
                                        className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-zinc-700"
                                        title="Edit date"
                                      >
                                        <Pencil className="h-3 w-3" />
                                      </button>
                                    </div>
                                  )}
                                </td>

                                {/* ADDED BY */}
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <p className="text-[11px] font-semibold text-zinc-700 truncate max-w-[140px]" title={exp.created_by}>
                                    {exp.created_by || 'Admin'}
                                  </p>
                                  <p className="text-[10px] text-zinc-400">{formatStamp(exp.created_at)}</p>
                                </td>

                                {/* ACTIONS */}
                                <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPayModalExp(exp);
                                        setPayModalEntries([emptyPaymentRow()]);
                                      }}
                                      className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg text-[10.5px] font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
                                      title="Add / View Payments"
                                    >
                                      <Plus className="h-3 w-3" /> Pay
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleHighlight(exp)}
                                      className={`p-1.5 rounded-lg transition-colors ${
                                        exp.is_highlighted
                                          ? 'text-amber-600 bg-amber-100'
                                          : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700'
                                      }`}
                                      title="Highlight"
                                    >
                                      <Highlighter className="h-3.5 w-3.5" />
                                    </button>
                                    {exp.is_deleted && (
                                      <button
                                        type="button"
                                        onClick={() => handleRestoreExpense(exp)}
                                        className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50"
                                        title="Restore"
                                      >
                                        <RotateCcw className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteExpense(exp)}
                                      className="p-1.5 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600"
                                      title={exp.is_deleted ? 'Delete permanently' : 'Move to Deleted'}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ADD / VIEW PAYMENTS MODAL */}
      {payModalExp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl border border-zinc-200 shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 bg-zinc-50">
              <div>
                <h3 className="text-sm font-black text-zinc-900">
                  Payments — {payModalExp.title}
                </h3>
                <p className="text-[11px] text-zinc-500">
                  Total Expense: <strong className="font-mono">{formatINR(payModalExp.amount)}</strong> · Paid:{' '}
                  <strong className="font-mono text-emerald-700">{formatINR(payModalExp.paid_amount || 0)}</strong> · Balance:{' '}
                  <strong className="font-mono text-red-600">
                    {formatINR(Math.max(0, Number(payModalExp.amount || 0) - Number(payModalExp.paid_amount || 0)))}
                  </strong>
                </p>
              </div>
              <button onClick={() => setPayModalExp(null)} className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveExtraPayments} className="overflow-y-auto p-6 space-y-4 text-xs">
              {Array.isArray(payModalExp.payments) && payModalExp.payments.length > 0 && (
                <div className="space-y-2">
                  <p className="font-bold text-zinc-700">Recorded Payments ({payModalExp.payments.length})</p>
                  <div className="space-y-1.5">
                    {payModalExp.payments.map((p, i) => {
                      const isEditingThis = Boolean(p._id && editingPayment?.paymentId === p._id);
                      if (isEditingThis && editingPayment) {
                        return (
                          <div key={p._id || i} className="bg-amber-50/70 border border-amber-300 rounded-xl p-2.5 space-y-2">
                            <div className="grid grid-cols-12 gap-2 items-center">
                              <div className="col-span-4 sm:col-span-3">
                                <select
                                  value={editingPayment.payment_method}
                                  onChange={(e) => {
                                    const m = e.target.value;
                                    setEditingPayment({
                                      ...editingPayment,
                                      payment_method: m,
                                      txn_id: m === 'cash' ? 'Cash' : editingPayment.txn_id === 'Cash' ? '' : editingPayment.txn_id,
                                    });
                                  }}
                                  className="w-full h-8 px-2 rounded-lg border border-zinc-300 bg-white text-[11px] font-semibold"
                                >
                                  {PAYMENT_MODES.map((m) => (
                                    <option key={m.value} value={m.value}>{m.label}</option>
                                  ))}
                                </select>
                              </div>
                              <div className="col-span-4 sm:col-span-3">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={editingPayment.amount}
                                  onChange={(e) => setEditingPayment({ ...editingPayment, amount: e.target.value })}
                                  className="w-full h-8 px-2 rounded-lg border border-zinc-300 bg-white font-mono text-[11px]"
                                />
                              </div>
                              <div className="col-span-4 sm:col-span-3">
                                <input
                                  type="text"
                                  readOnly={editingPayment.payment_method === 'cash'}
                                  placeholder={editingPayment.payment_method === 'cash' ? 'Cash' : 'Txn ID / UTR'}
                                  value={editingPayment.payment_method === 'cash' ? 'Cash' : editingPayment.txn_id}
                                  onChange={(e) => setEditingPayment({ ...editingPayment, txn_id: e.target.value })}
                                  className={`w-full h-8 px-2 rounded-lg border font-mono text-[11px] ${
                                    editingPayment.payment_method === 'cash'
                                      ? 'border-zinc-200 bg-zinc-100 text-zinc-600 font-bold'
                                      : 'border-zinc-300 bg-white'
                                  }`}
                                />
                              </div>
                              <div className="col-span-12 sm:col-span-3">
                                <input
                                  type="date"
                                  value={editingPayment.date}
                                  onChange={(e) => setEditingPayment({ ...editingPayment, date: e.target.value })}
                                  className="w-full h-8 px-1.5 rounded-lg border border-zinc-300 bg-white text-[10.5px]"
                                />
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10.5px] font-bold text-zinc-500 whitespace-nowrap">Paid From:</span>
                              <input
                                type="text"
                                list="expense-paid-by-list"
                                placeholder="Account name (e.g. Mamta, Krish)"
                                value={editingPayment.paid_by}
                                onChange={(e) => setEditingPayment({ ...editingPayment, paid_by: e.target.value })}
                                className="flex-1 h-8 px-2.5 rounded-lg border border-zinc-300 bg-white text-[11px]"
                              />
                              <datalist id="expense-paid-by-list">
                                {paymentAccounts.map((acc) => (
                                  <option key={acc} value={acc} />
                                ))}
                              </datalist>
                            </div>
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingPayment(null)}
                                className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-white text-[11px] font-semibold text-zinc-600"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={paySaving}
                                onClick={handleUpdatePaymentEntry}
                                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                              >
                                {paySaving ? 'Saving...' : 'Update Payment'}
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div key={p._id || i} className="flex items-center justify-between bg-zinc-50 border border-zinc-200 rounded-xl px-3 py-2">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 font-mono">
                              <span className="font-black text-emerald-700">{formatINR(Number(p.amount))}</span>
                              <span className="px-1.5 py-0.5 rounded bg-white border border-zinc-200 text-[10px] font-bold">
                                {modeLabel(p.payment_method)}
                              </span>
                              <span className="text-zinc-700">
                                {p.payment_method === 'cash' ? 'Cash' : `Txn: ${p.txn_id || '—'}`}
                              </span>
                              {p.paid_by && (
                                <span className="px-1.5 py-0.5 rounded bg-orange-50 text-orange-800 border border-orange-200 text-[10px] font-sans font-bold">
                                  From: {p.paid_by}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-zinc-500">
                              {p.date ? new Date(p.date).toLocaleDateString('en-IN') : ''} · Added by: {p.added_by || 'Admin'}
                            </p>
                          </div>
                          {p._id && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingPayment({
                                    paymentId: p._id!,
                                    payment_method: p.payment_method || 'upi',
                                    amount: String(p.amount || ''),
                                    txn_id: p.payment_method === 'cash' ? 'Cash' : (p.txn_id || ''),
                                    paid_by: p.paid_by || '',
                                    date: p.date ? new Date(p.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
                                  })
                                }
                                className="p-1.5 rounded-lg text-zinc-400 hover:bg-amber-50 hover:text-amber-700"
                                title="Edit payment / Txn ID"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePaymentEntry(payModalExp._id, p._id!)}
                                className="p-1.5 rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600"
                                title="Delete payment entry"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {renderPaymentEditor(
                payModalEntries,
                setPayModalEntries,
                Math.max(0, Number(payModalExp.amount || 0) - Number(payModalExp.paid_amount || 0))
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={() => setPayModalExp(null)}
                  className="px-4 py-2 rounded-xl border border-zinc-200 bg-white font-semibold text-zinc-700"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={paySaving}
                  className="px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-black shadow-sm disabled:opacity-50"
                >
                  {paySaving ? 'Saving...' : 'Save Payment(s)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT CATEGORY MODAL */}
      {catModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl border border-zinc-200 shadow-2xl w-full max-w-sm overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-100">
              <h3 className="text-sm font-black text-zinc-900">
                {catModal.mode === 'add' ? 'Add Expense Category' : 'Edit Expense Category'}
              </h3>
              <button onClick={() => setCatModal(null)} className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCategory} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-zinc-700 mb-1">Category Name</label>
                <input
                  autoFocus
                  required
                  placeholder="e.g. Marketing & Ads, Office Rent..."
                  value={catNameInput}
                  onChange={(e) => setCatNameInput(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-zinc-300 focus:ring-2 focus:ring-orange-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-zinc-700 mb-1.5">Color Tag</label>
                <div className="flex flex-wrap gap-2">
                  {Object.keys(COLOR_MAP).map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setCatColorInput(col)}
                      className={`h-7 w-7 rounded-full flex items-center justify-center border-2 ${
                        COLOR_MAP[col].dot
                      } ${catColorInput === col ? 'border-zinc-900 scale-110' : 'border-transparent'}`}
                    >
                      {catColorInput === col && <Check className="h-3.5 w-3.5 text-white" />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCatModal(null)}
                  className="px-4 py-2 rounded-xl border border-zinc-200 font-semibold text-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={catSaving}
                  className="px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold disabled:opacity-50"
                >
                  {catSaving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
