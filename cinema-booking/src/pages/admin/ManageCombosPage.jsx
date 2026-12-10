import { useEffect, useState } from 'react';
import { Popcorn, Plus, Pencil, Trash2, Search, CheckCircle, XCircle, RefreshCw, X } from 'lucide-react';
import adminApi from '../../api/adminApi';
import { dataOf, errorMessage } from '../../utils/booking';
import { formatCurrency } from '../../utils/format';

const PRESET_CATEGORIES = ['COMBO', 'POPCORN', 'DRINK', 'SNACK'];

const EMPTY_FORM = {
  id: null,
  name: '',
  category: 'COMBO',
  customCategory: '',
  price: '',
  description: '',
  imageUrl: '',
  isAvailable: true,
};

const fetchCombos = async () => {
  const res = await adminApi.getCombos();
  return dataOf(res) || [];
};

export default function ManageCombosPage() {
  const [combos, setCombos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const loadCombos = async () => {
    setLoading(true);
    setError('');
    try {
      setCombos(await fetchCombos());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchCombos()
      .then((items) => {
        if (active) setCombos(items);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const allCategories = Array.from(
    new Set([...PRESET_CATEGORIES, ...combos.map((c) => (c.category || 'COMBO').toUpperCase())])
  );

  const filtered = combos.filter((c) => {
    const cat = (c.category || 'COMBO').toUpperCase();
    const matchCat = catFilter === 'ALL' || cat === catFilter;
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      (c.name || '').toLowerCase().includes(q) ||
      (c.description || '').toLowerCase().includes(q) ||
      cat.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setError('');
    setNotice('');
    setModalOpen(true);
  };

  const openEdit = (combo) => {
    const cat = (combo.category || 'COMBO').toUpperCase();
    const isPreset = PRESET_CATEGORIES.includes(cat);
    setForm({
      id: combo.id,
      name: combo.name || '',
      category: isPreset ? cat : '__CUSTOM__',
      customCategory: isPreset ? '' : cat,
      price: combo.price != null ? String(combo.price) : '',
      description: combo.description || '',
      imageUrl: combo.imageUrl || '',
      isAvailable: combo.isAvailable !== false,
    });
    setError('');
    setNotice('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const finalCategory =
        form.category === '__CUSTOM__'
          ? (form.customCategory || 'COMBO').trim().toUpperCase()
          : form.category;
      const payload = {
        name: form.name.trim(),
        category: finalCategory || 'COMBO',
        price: Number(form.price || 0),
        description: form.description.trim() || null,
        imageUrl: form.imageUrl.trim() || null,
        isAvailable: form.isAvailable,
      };
      if (form.id) {
        await adminApi.updateCombo(form.id, payload);
        setNotice(`Đã cập nhật combo "${payload.name}".`);
      } else {
        await adminApi.createCombo(payload);
        setNotice(`Đã thêm combo "${payload.name}".`);
      }
      setModalOpen(false);
      await loadCombos();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (combo) => {
    setError('');
    setNotice('');
    try {
      const next = !combo.isAvailable;
      await adminApi.toggleComboAvailability(combo.id, next);
      setCombos((prev) => prev.map((c) => (c.id === combo.id ? { ...c, isAvailable: next } : c)));
      setNotice(next ? `Đã mở bán lại "${combo.name}".` : `Đã tạm tắt "${combo.name}" (hết hàng).`);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const handleDelete = async (combo) => {
    if (!window.confirm(`Xóa vĩnh viễn "${combo.name}"?`)) return;
    setError('');
    setNotice('');
    try {
      await adminApi.deleteCombo(combo.id);
      setCombos((prev) => prev.filter((c) => c.id !== combo.id));
      setNotice(`Đã xóa "${combo.name}".`);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="space-y-6 text-zinc-100">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2.5">
            <Popcorn className="w-6 h-6 text-red-500" /> Quản lý Combo & Bắp Nước
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Quản lý danh mục, giá bán và trạng thái còn hàng đồng bộ với trang Khách hàng & POS Nhân viên
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadCombos}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Làm mới
          </button>
          <button
            onClick={openCreate}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white shadow-lg shadow-red-900/20 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Thêm Combo / Loại mới
          </button>
        </div>
      </div>

      {error && <div className="p-3.5 rounded-xl bg-red-950/60 border border-red-800/70 text-red-300 text-sm">{error}</div>}
      {notice && <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-800/70 text-emerald-300 text-sm">{notice}</div>}

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between bg-[#141418] border border-zinc-800/80 p-4 rounded-2xl">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên combo, mô tả hoặc loại..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-red-500"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['ALL', ...allCategories].map((cat) => (
            <button
              key={cat}
              onClick={() => setCatFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                catFilter === cat
                  ? 'bg-red-600 text-white'
                  : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
              }`}
            >
              {cat === 'ALL' ? 'Tất cả' : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-[#141418] border border-zinc-800/80 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-900/90 text-zinc-400 text-xs uppercase border-b border-zinc-800">
              <tr>
                <th className="p-4">Combo / Sản phẩm</th>
                <th className="p-4">Loại</th>
                <th className="p-4">Giá bán</th>
                <th className="p-4">Trạng thái bán</th>
                <th className="p-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-zinc-900/40 transition">
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      {c.imageUrl ? (
                        <img src={c.imageUrl} alt={c.name} className="w-11 h-11 rounded-lg object-cover border border-zinc-800 shrink-0" />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
                          <Popcorn className="w-5 h-5 text-zinc-500" />
                        </div>
                      )}
                      <div>
                        <p className="font-semibold text-white">{c.name}</p>
                        {c.description && <p className="text-xs text-zinc-400 line-clamp-1">{c.description}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="p-4">
                    <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-zinc-800 text-zinc-300 border border-zinc-700">
                      {(c.category || 'COMBO').toUpperCase()}
                    </span>
                  </td>
                  <td className="p-4 font-bold text-emerald-400 whitespace-nowrap">{formatCurrency(c.price || 0)}</td>
                  <td className="p-4">
                    <button
                      onClick={() => handleToggle(c)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer transition ${
                        c.isAvailable
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25'
                          : 'bg-amber-500/15 text-amber-400 border border-amber-500/30 hover:bg-amber-500/25'
                      }`}
                    >
                      {c.isAvailable ? <><CheckCircle className="w-3.5 h-3.5" /> Đang bán</> : <><XCircle className="w-3.5 h-3.5" /> Tạm hết hàng</>}
                    </button>
                  </td>
                  <td className="p-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        onClick={() => openEdit(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Sửa
                      </button>
                      <button
                        onClick={() => handleDelete(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600 text-xs text-red-400 hover:text-white border border-red-600/30 cursor-pointer transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && !filtered.length && (
                <tr>
                  <td colSpan="5" className="p-8 text-center text-zinc-500">Không có combo nào phù hợp.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg bg-[#141418] border border-zinc-800 rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h2 className="text-base font-bold text-white">
                {form.id ? 'Chỉnh sửa Combo / Bắp nước' : 'Thêm Combo / Loại mới'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-zinc-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Tên combo / sản phẩm *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="VD: Combo Couple 2 Nước + 1 Bắp Lớn"
                  className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Loại sản phẩm *</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white"
                  >
                    {PRESET_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                    <option value="__CUSTOM__">+ Loại mới (tự nhập)...</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Giá bán (VNĐ) *</label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="1000"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    placeholder="89000"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white"
                  />
                </div>
              </div>

              {form.category === '__CUSTOM__' && (
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Nhập tên loại combo mới *</label>
                  <input
                    required
                    value={form.customCategory}
                    onChange={(e) => setForm({ ...form, customCategory: e.target.value })}
                    placeholder="VD: MERCHANDISE, SPECIAL_CUP..."
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Mô tả chi tiết</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Gồm 1 bắp phô mai lớn + 2 Pepsi vừa..."
                  className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">URL hình ảnh (tùy chọn)</label>
                <input
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-300 pt-1">
                <input
                  type="checkbox"
                  checked={form.isAvailable}
                  onChange={(e) => setForm({ ...form, isAvailable: e.target.checked })}
                  className="rounded border-zinc-700"
                />
                Đang mở bán (tắt nếu tạm hết hàng)
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Đang lưu...' : form.id ? 'Lưu thay đổi' : 'Tạo combo'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
