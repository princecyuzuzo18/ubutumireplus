import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  FolderPlus,
  Plus,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { PageHeader } from '../../components/ui/PageHeader';
import { useToast } from '../../contexts/ToastContext';
import { apiRequest } from '../../services/api';
import type { EventCategory, EventSubcategory } from '../../types';

export function AdminCategoriesConsole() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'all' | 'active' | 'custom_pending' | 'inactive'>('all');
  const [expandedCatId, setExpandedCatId] = useState<number | null>(null);

  const [categoryForm, setCategoryForm] = useState({
    nameEn: '',
    nameRw: '',
    descriptionEn: '',
    descriptionRw: '',
    iconName: 'Sparkles',
  });
  const [editingCat, setEditingCat] = useState<EventCategory | null>(null);

  const [newSubForm, setNewSubForm] = useState({
    nameEn: '',
    nameRw: '',
    descriptionEn: '',
    descriptionRw: '',
  });
  const [editingSub, setEditingSub] = useState<EventSubcategory | null>(null);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    destructive: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: () => apiRequest<{ categories: EventCategory[] }>('/api/admin/categories'),
  });

  const allCategories = data?.categories || [];

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allCategories.filter((cat) => {
      if (tab === 'active' && !cat.is_active) return false;
      if (tab === 'inactive' && cat.is_active) return false;
      if (tab === 'custom_pending' && !(cat.is_custom === 1 && cat.review_status === 'pending')) return false;

      if (q) {
        const matchCat =
          cat.name_en.toLowerCase().includes(q) ||
          cat.name_rw.toLowerCase().includes(q) ||
          cat.slug.toLowerCase().includes(q) ||
          (cat.description_en || '').toLowerCase().includes(q);
        const matchSub = (cat.subcategories || []).some(
          (s) => s.name_en.toLowerCase().includes(q) || s.name_rw.toLowerCase().includes(q),
        );
        if (!matchCat && !matchSub) return false;
      }
      return true;
    });
  }, [allCategories, search, tab]);

  const pendingCustomCount = useMemo(
    () => allCategories.filter((c) => c.is_custom === 1 && c.review_status === 'pending').length,
    [allCategories],
  );

  const refreshAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
    await queryClient.invalidateQueries({ queryKey: ['public-bootstrap'] });
    await queryClient.invalidateQueries({ queryKey: ['public-categories'] });
    await queryClient.invalidateQueries({ queryKey: ['organizer-categories'] });
  };

  const createCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify(categoryForm),
      });
      showToast('Event category created with EN/RW translations.', 'success');
      setCategoryForm({ nameEn: '', nameRw: '', descriptionEn: '', descriptionRw: '', iconName: 'Sparkles' });
      await refreshAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const saveEditCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCat) return;
    try {
      await apiRequest(`/api/admin/categories/${editingCat.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          nameEn: editingCat.name_en,
          nameRw: editingCat.name_rw,
          descriptionEn: editingCat.description_en || '',
          descriptionRw: editingCat.description_rw || '',
          iconName: editingCat.icon_name || 'Sparkles',
          isActive: Boolean(editingCat.is_active),
          reviewStatus: editingCat.review_status || 'approved',
        }),
      });
      showToast('Category updated.', 'success');
      setEditingCat(null);
      await refreshAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const toggleCategoryActive = async (cat: EventCategory) => {
    try {
      await apiRequest(`/api/admin/categories/${cat.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !cat.is_active }),
      });
      showToast(cat.is_active ? 'Category deactivated (existing events preserved).' : 'Category activated.', 'success');
      await refreshAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const reviewCustomCategory = async (cat: EventCategory, reviewStatus: 'approved' | 'rejected') => {
    try {
      await apiRequest(`/api/admin/categories/${cat.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          reviewStatus,
          isActive: reviewStatus === 'approved',
        }),
      });
      showToast(`Custom category ${reviewStatus}.`, 'success');
      await refreshAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const moveCategory = async (cat: EventCategory, direction: -1 | 1) => {
    const idx = allCategories.findIndex((c) => c.id === cat.id);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= allCategories.length) return;
    const reordered = [...allCategories];
    const [removed] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, removed);
    try {
      await apiRequest('/api/admin/categories/reorder', {
        method: 'PATCH',
        body: JSON.stringify({ orderedIds: reordered.map((c) => c.id) }),
      });
      await refreshAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const requestDeleteCategory = (cat: EventCategory) => {
    setConfirmState({
      open: true,
      title: 'Delete Event Category',
      message: `Attempt to delete "${cat.name_en}"? Categories linked to existing events cannot be deleted and should be deactivated instead.`,
      confirmLabel: 'Delete Category',
      destructive: true,
      onConfirm: async () => {
        await apiRequest(`/api/admin/categories/${cat.id}`, { method: 'DELETE' });
        showToast('Category deleted.', 'success');
        await refreshAll();
      },
    });
  };

  const createSubcategory = async (e: React.FormEvent, categoryId: number) => {
    e.preventDefault();
    try {
      await apiRequest(`/api/admin/categories/${categoryId}/subcategories`, {
        method: 'POST',
        body: JSON.stringify(newSubForm),
      });
      showToast('Subcategory added.', 'success');
      setNewSubForm({ nameEn: '', nameRw: '', descriptionEn: '', descriptionRw: '' });
      await refreshAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const saveEditSubcategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSub) return;
    try {
      await apiRequest(`/api/admin/subcategories/${editingSub.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          nameEn: editingSub.name_en,
          nameRw: editingSub.name_rw,
          descriptionEn: editingSub.description_en || '',
          descriptionRw: editingSub.description_rw || '',
          isActive: Boolean(editingSub.is_active),
        }),
      });
      showToast('Subcategory updated.', 'success');
      setEditingSub(null);
      await refreshAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const toggleSubActive = async (sub: EventSubcategory) => {
    try {
      await apiRequest(`/api/admin/subcategories/${sub.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !sub.is_active }),
      });
      showToast(sub.is_active ? 'Subcategory deactivated.' : 'Subcategory activated.', 'success');
      await refreshAll();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const requestDeleteSub = (sub: EventSubcategory) => {
    setConfirmState({
      open: true,
      title: 'Delete Subcategory',
      message: `Delete "${sub.name_en}"? Subcategories used by existing events will be protected.`,
      confirmLabel: 'Delete Subcategory',
      destructive: true,
      onConfirm: async () => {
        await apiRequest(`/api/admin/subcategories/${sub.id}`, { method: 'DELETE' });
        showToast('Subcategory deleted.', 'success');
        await refreshAll();
      },
    });
  };

  const runConfirm = async () => {
    if (!confirmState) return;
    setConfirmLoading(true);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setConfirmLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <PageHeader
        eyebrow="Platform Governance"
        title="Categories & Subcategories Governance"
        subtitle="Manage bilingual EN/RW categories, nested subcategories, display order, and organizer-submitted custom categories."
        actions={
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter categories or subcategories..."
              className="w-full pl-9 pr-3 py-2 text-[13px] rounded-lg border border-[#E5E7EB] bg-white focus:outline-none focus:border-[#172554]"
            />
          </div>
        }
      />

      {/* Add Category Form */}
      <form
        onSubmit={createCategory}
        className="bg-white rounded-xl border border-[#E5E7EB] p-5 space-y-3 text-xs"
      >
        <p className="font-semibold text-[#172554]">Create New Main Category</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            required
            placeholder="Name (English) *"
            value={categoryForm.nameEn}
            onChange={(e) => setCategoryForm({ ...categoryForm, nameEn: e.target.value })}
            className="px-3 py-2 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
          />
          <input
            required
            placeholder="Izina (Kinyarwanda) *"
            value={categoryForm.nameRw}
            onChange={(e) => setCategoryForm({ ...categoryForm, nameRw: e.target.value })}
            className="px-3 py-2 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
          />
          <input
            placeholder="Description (EN)"
            value={categoryForm.descriptionEn}
            onChange={(e) => setCategoryForm({ ...categoryForm, descriptionEn: e.target.value })}
            className="px-3 py-2 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
          />
          <input
            placeholder="Ibisobanuro (RW)"
            value={categoryForm.descriptionRw}
            onChange={(e) => setCategoryForm({ ...categoryForm, descriptionRw: e.target.value })}
            className="px-3 py-2 rounded-lg border border-[#E5E7EB] focus:outline-none focus:border-[#172554]"
          />
          <Button type="submit" variant="gold" size="sm" leftIcon={<FolderPlus className="w-3.5 h-3.5" />}>
            Add Category
          </Button>
        </div>
      </form>

      {/* Filter Tabs */}
      <div className="inline-flex flex-wrap gap-1 bg-white rounded-lg border border-[#E5E7EB] p-1 text-xs">
        {[
          { id: 'all', label: `All (${allCategories.length})` },
          { id: 'active', label: `Active (${allCategories.filter((c) => c.is_active).length})` },
          { id: 'custom_pending', label: `Custom Pending Review (${pendingCustomCount})` },
          { id: 'inactive', label: `Inactive (${allCategories.filter((c) => !c.is_active).length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as any)}
            className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap cursor-pointer ${
              tab === item.id ? 'bg-[#172554] text-white' : 'text-[#6B7280] hover:text-[#172554]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Category Edit Drawer/Modal */}
      {editingCat && (
        <form
          onSubmit={saveEditCategory}
          className="bg-[#FAF8F2] rounded-xl border border-[#D4AF37] p-5 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-[#172554]">Edit Category: {editingCat.slug}</h2>
            <button
              type="button"
              onClick={() => setEditingCat(null)}
              className="text-slate-500 hover:text-slate-800"
              aria-label="Close edit category"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Name (EN)</label>
              <input
                required
                value={editingCat.name_en}
                onChange={(e) => setEditingCat({ ...editingCat, name_en: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Name (RW)</label>
              <input
                required
                value={editingCat.name_rw}
                onChange={(e) => setEditingCat({ ...editingCat, name_rw: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Description (EN)</label>
              <input
                value={editingCat.description_en || ''}
                onChange={(e) => setEditingCat({ ...editingCat, description_en: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Description (RW)</label>
              <input
                value={editingCat.description_rw || ''}
                onChange={(e) => setEditingCat({ ...editingCat, description_rw: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingCat(null)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-[#172554] text-white font-semibold"
            >
              Save Changes
            </button>
          </div>
        </form>
      )}

      {/* Categories Table & Expandable Subcategory Manager */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-x-auto">
        {isLoading ? (
          <div className="p-6 text-xs text-[#6B7280]">Loading categories...</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF8F2] text-[#6B7280] border-b border-[#E5E7EB]">
              <tr>
                <th className="py-3 px-4 font-semibold">Category (EN / RW)</th>
                <th className="py-3 px-4 font-semibold">Subcategories</th>
                <th className="py-3 px-4 font-semibold">Events</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]/60">
              {filteredCategories.map((c) => {
                const isExpanded = expandedCatId === c.id;
                const subs = c.subcategories || [];

                return (
                  <React.Fragment key={c.id}>
                    <tr className="hover:bg-[#FAF8F2]/60">
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => setExpandedCatId(isExpanded ? null : c.id)}
                          className="flex items-start gap-2 text-left cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4 text-[#172554] shrink-0 mt-0.5" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-[#6B7280] shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className="font-semibold text-[#172554] flex items-center gap-2 flex-wrap">
                              <span>{c.name_en}</span>
                              {c.is_custom === 1 && (
                                <Badge tone={c.review_status === 'pending' ? 'gold' : c.review_status === 'approved' ? 'success' : 'danger'}>
                                  Custom · {c.created_by_organization_name || 'Organizer'} ({c.review_status})
                                </Badge>
                              )}
                            </div>
                            <div className="text-[#6B7280]">{c.name_rw}</div>
                          </div>
                        </button>
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <button
                          type="button"
                          onClick={() => setExpandedCatId(isExpanded ? null : c.id)}
                          className="text-[#172554] underline font-medium cursor-pointer"
                        >
                          {subs.length} subcategories
                        </button>
                      </td>
                      <td className="py-3 px-4 tabular-nums font-medium text-[#1F2937]">
                        {c.event_count ?? 0}
                      </td>
                      <td className="py-3 px-4">
                        <Badge tone={c.is_active ? 'success' : 'neutral'}>
                          {c.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {c.is_custom === 1 && c.review_status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => reviewCustomCategory(c, 'approved')}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 font-semibold"
                              >
                                <CheckCircle2 className="w-3 h-3" /> Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => reviewCustomCategory(c, 'rejected')}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-red-200 bg-red-50 text-red-700 font-semibold"
                              >
                                <XCircle className="w-3 h-3" /> Reject
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => moveCategory(c, -1)}
                            title="Move up"
                            className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveCategory(c, 1)}
                            title="Move down"
                            className="p-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCat(c)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-50"
                          >
                            <Edit3 className="w-3 h-3" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleCategoryActive(c)}
                            className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-50"
                          >
                            {c.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDeleteCategory(c)}
                            title="Delete category"
                            className="p-1.5 rounded border border-red-200 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {/* Expanded Subcategory Manager */}
                    {isExpanded && (
                      <tr>
                        <td colSpan={5} className="bg-[#FAF8F2] px-6 py-5 border-t border-[#E5E7EB]">
                          <div className="space-y-4">
                            <div className="flex items-center justify-between">
                              <h3 className="font-semibold text-[#172554]">
                                Subcategories under {c.name_en} ({subs.length})
                              </h3>
                            </div>

                            {editingSub && editingSub.category_id === c.id && (
                              <form
                                onSubmit={saveEditSubcategory}
                                className="bg-white border border-[#D4AF37] rounded-lg p-3 grid grid-cols-1 sm:grid-cols-5 gap-2"
                              >
                                <input
                                  required
                                  value={editingSub.name_en}
                                  onChange={(e) => setEditingSub({ ...editingSub, name_en: e.target.value })}
                                  placeholder="Subcategory EN"
                                  className="px-2.5 py-1.5 rounded border border-slate-200"
                                />
                                <input
                                  required
                                  value={editingSub.name_rw}
                                  onChange={(e) => setEditingSub({ ...editingSub, name_rw: e.target.value })}
                                  placeholder="Subcategory RW"
                                  className="px-2.5 py-1.5 rounded border border-slate-200"
                                />
                                <input
                                  value={editingSub.description_en || ''}
                                  onChange={(e) => setEditingSub({ ...editingSub, description_en: e.target.value })}
                                  placeholder="Desc EN"
                                  className="px-2.5 py-1.5 rounded border border-slate-200"
                                />
                                <input
                                  value={editingSub.description_rw || ''}
                                  onChange={(e) => setEditingSub({ ...editingSub, description_rw: e.target.value })}
                                  placeholder="Desc RW"
                                  className="px-2.5 py-1.5 rounded border border-slate-200"
                                />
                                <div className="flex gap-1.5">
                                  <button type="submit" className="px-3 py-1.5 rounded bg-[#172554] text-white font-semibold">
                                    Save
                                  </button>
                                  <button type="button" onClick={() => setEditingSub(null)} className="px-2.5 py-1.5 rounded border border-slate-200">
                                    Cancel
                                  </button>
                                </div>
                              </form>
                            )}

                            <div className="divide-y divide-slate-200 bg-white rounded-lg border border-slate-200">
                              {subs.length === 0 ? (
                                <div className="p-3 text-slate-500">No subcategories defined yet.</div>
                              ) : (
                                subs.map((s) => (
                                  <div key={s.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div>
                                      <div className="font-semibold text-[#172554]">
                                        {s.name_en} <span className="font-normal text-slate-500">· {s.name_rw}</span>
                                      </div>
                                      {(s.description_en || s.description_rw) && (
                                        <div className="text-[11px] text-slate-500 mt-0.5">{s.description_en}</div>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <span className="text-[11px] text-slate-500 tabular-nums">
                                        {s.event_count ?? 0} events · {s.is_active ? 'Active' : 'Inactive'}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => setEditingSub(s)}
                                        className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-50"
                                      >
                                        Edit
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => toggleSubActive(s)}
                                        className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-50"
                                      >
                                        {s.is_active ? 'Deactivate' : 'Activate'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => requestDeleteSub(s)}
                                        className="p-1 rounded border border-red-200 text-red-600 hover:bg-red-50"
                                        aria-label="Delete subcategory"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>

                            {/* Add Subcategory Inline Form */}
                            <form
                              onSubmit={(e) => createSubcategory(e, c.id)}
                              className="grid grid-cols-1 sm:grid-cols-5 gap-2"
                            >
                              <input
                                required
                                placeholder="Subcategory (EN) *"
                                value={newSubForm.nameEn}
                                onChange={(e) => setNewSubForm({ ...newSubForm, nameEn: e.target.value })}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                              />
                              <input
                                required
                                placeholder="Subcategory (RW) *"
                                value={newSubForm.nameRw}
                                onChange={(e) => setNewSubForm({ ...newSubForm, nameRw: e.target.value })}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                              />
                              <input
                                placeholder="Description (EN)"
                                value={newSubForm.descriptionEn}
                                onChange={(e) => setNewSubForm({ ...newSubForm, descriptionEn: e.target.value })}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                              />
                              <input
                                placeholder="Ibisobanuro (RW)"
                                value={newSubForm.descriptionRw}
                                onChange={(e) => setNewSubForm({ ...newSubForm, descriptionRw: e.target.value })}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                              />
                              <button
                                type="submit"
                                className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-[#172554] text-white font-semibold"
                              >
                                <Plus className="w-3.5 h-3.5" /> Add Subcategory
                              </button>
                            </form>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {confirmState && (
        <ConfirmDialog
          open={confirmState.open}
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          destructive={confirmState.destructive}
          loading={confirmLoading}
          onCancel={() => setConfirmState(null)}
          onConfirm={runConfirm}
        />
      )}
    </div>
  );
}
