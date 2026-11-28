import { useState, useEffect, useMemo } from 'react';
import mediaLibraryApi from '../../api/mediaLibraryApi';
import { safeUrl } from '../../utils/booking';
import {
  Images,
  Upload,
  Search,
  LayoutGrid,
  List,
  Trash2,
  Pencil,
  X,
  Film,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
} from 'lucide-react';

const CATEGORY_LABELS = {
  ALL: 'Tất cả nhóm',
  MOVIE_POSTER: 'Poster phim',
  MOVIE_TRAILER: 'Trailer phim',
  BANNER: 'Banner',
  CINEMA_COVER: 'Ảnh đại diện rạp',
  CINEMA_GALLERY: 'Album rạp',
  AUDITORIUM: 'Phòng chiếu',
  PROMOTION: 'Ưu đãi',
  CONCESSION: 'Combo / Bắp nước',
  AVATAR: 'Avatar',
};

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ManageMediaLibraryPage() {
  const [items, setItems] = useState([]);
  const [s3Status, setS3Status] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [viewMode, setViewMode] = useState('grid');
  const [search, setSearch] = useState('');
  const [mediaType, setMediaType] = useState('ALL');
  const [category, setCategory] = useState('ALL');
  const [usage, setUsage] = useState('ALL');
  const [sortBy, setSortBy] = useState('newest');
  const [uploadCategory, setUploadCategory] = useState('MOVIE_POSTER');

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [previewItem, setPreviewItem] = useState(null);
  const [editingItem, setEditingItem] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [list, status] = await Promise.all([
        mediaLibraryApi.list({ search, mediaType, category, usage }),
        mediaLibraryApi.getStatus().catch(() => null),
      ]);
      setItems(Array.isArray(list) ? list : []);
      setS3Status(status);
    } catch (err) {
      setError(err?.response?.data?.message || 'Không thể tải Media Library.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [mediaType, category, usage]);

  const sortedItems = useMemo(() => {
    const arr = [...items];
    if (sortBy === 'size_desc') arr.sort((a, b) => (b.sizeBytes || 0) - (a.sizeBytes || 0));
    else if (sortBy === 'size_asc') arr.sort((a, b) => (a.sizeBytes || 0) - (b.sizeBytes || 0));
    else if (sortBy === 'oldest') arr.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    else arr.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return arr;
  }, [items, sortBy]);

  const handleMultiUpload = async (files) => {
    const list = Array.from(files || []);
    if (list.length === 0) return;
    setError('');
    setNotice('');
    setUploading(true);
    try {
      let count = 0;
      for (const file of list) {
        setUploadProgress(0);
        const isVideo = file.type.startsWith('video/');
        const cat = isVideo ? 'MOVIE_TRAILER' : uploadCategory;
        const task = mediaLibraryApi.uploadToS3(file, {
          category: cat,
          onProgress: (p) => setUploadProgress(p),
        });
        await task.promise;
        count += 1;
      }
      setNotice(`Đã tải lên ${count} tệp lên Amazon S3 thành công.`);
      await loadData();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Tải tệp lên Amazon S3 thất bại.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Xóa "${item.displayName}" khỏi Amazon S3?`)) return;
    setError('');
    setNotice('');
    try {
      await mediaLibraryApi.deleteAsset(item.id);
      setNotice(`Đã xóa "${item.displayName}" khỏi Amazon S3.`);
      setPreviewItem(null);
      await loadData();
    } catch (err) {
      setError(err?.response?.data?.message || 'Không thể xóa media đang được sử dụng.');
    }
  };

  const handleSaveMetadata = async (e) => {
    e.preventDefault();
    if (!editingItem) return;
    setError('');
    try {
      await mediaLibraryApi.updateMetadata(editingItem.id, {
        displayName: editingItem.displayName,
        caption: editingItem.caption || '',
        altText: editingItem.altText || '',
      });
      setEditingItem(null);
      setNotice('Đã cập nhật thông tin media.');
      await loadData();
    } catch (err) {
      setError(err?.response?.data?.message || 'Cập nhật thất bại.');
    }
  };

  return (
    <div className="space-y-6 text-zinc-100">
      {/* Header & S3 Status */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Images size={20} className="text-red-500" />
            THƯ VIỆN MEDIA (AMAZON S3)
          </h1>
          {s3Status && (
            <p className="text-xs text-zinc-400 mt-1 flex items-center gap-1.5">
              {s3Status.connected ? (
                <CheckCircle2 size={13} className="text-emerald-400" />
              ) : (
                <AlertCircle size={13} className="text-amber-400" />
              )}
              <span>
                Bucket: <strong className="text-zinc-200">{s3Status.bucket}</strong> · Region:{' '}
                <strong className="text-zinc-200">{s3Status.region}</strong> ·{' '}
                {s3Status.connected ? 'Đã kết nối S3' : 'Chưa kết nối S3 (kiểm tra credentials)'}
              </span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={uploadCategory}
            onChange={(e) => setUploadCategory(e.target.value)}
            className="bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100"
          >
            {Object.entries(CATEGORY_LABELS)
              .filter(([k]) => k !== 'ALL' && k !== 'MOVIE_TRAILER')
              .map(([k, v]) => (
                <option key={k} value={k}>
                  Nhóm upload ảnh: {v}
                </option>
              ))}
          </select>

          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold text-white cursor-pointer transition">
            {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            <span>{uploading ? `Đang tải ${uploadProgress}%` : 'Upload lên S3'}</span>
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
              className="hidden"
              disabled={uploading}
              onChange={(e) => {
                handleMultiUpload(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-red-400 bg-red-950/40 border border-red-800/60 px-4 py-2.5 rounded-lg">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-400 bg-emerald-950/40 border border-emerald-800/60 px-4 py-2.5 rounded-lg">{notice}</p>}

      {/* Filters & View Switcher */}
      <div className="flex flex-wrap items-center gap-3 bg-zinc-900/60 border border-zinc-800 p-3.5 rounded-xl">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadData()}
            placeholder="Tìm theo tên hiển thị, tên tệp..."
            className="w-full bg-zinc-950 border border-zinc-700 rounded-lg pl-9 pr-3 py-1.5 text-xs text-zinc-100"
          />
        </div>
        <button
          type="button"
          onClick={loadData}
          className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium cursor-pointer"
        >
          Tìm
        </button>

        <select value={mediaType} onChange={(e) => setMediaType(e.target.value)} className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs">
          <option value="ALL">Ảnh & Video</option>
          <option value="IMAGE">Chỉ Ảnh</option>
          <option value="VIDEO">Chỉ Video</option>
        </select>

        <select value={category} onChange={(e) => setCategory(e.target.value)} className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs">
          {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>

        <select value={usage} onChange={(e) => setUsage(e.target.value)} className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs">
          <option value="ALL">Mọi trạng thái sử dụng</option>
          <option value="USED">Đang được sử dụng</option>
          <option value="UNUSED">Chưa sử dụng</option>
        </select>

        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs">
          <option value="newest">Mới nhất</option>
          <option value="oldest">Cũ nhất</option>
          <option value="size_desc">Dung lượng giảm dần</option>
          <option value="size_asc">Dung lượng tăng dần</option>
        </select>

        <div className="flex items-center border border-zinc-700 rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`p-1.5 cursor-pointer ${viewMode === 'grid' ? 'bg-red-600 text-white' : 'bg-zinc-950 text-zinc-400'}`}
            title="Dạng lưới"
          >
            <LayoutGrid size={14} />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`p-1.5 cursor-pointer ${viewMode === 'list' ? 'bg-red-600 text-white' : 'bg-zinc-950 text-zinc-400'}`}
            title="Dạng danh sách"
          >
            <List size={14} />
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <p className="text-sm text-zinc-400">Đang tải Media Library…</p>
      ) : sortedItems.length === 0 ? (
        <div className="p-10 rounded-xl border border-dashed border-zinc-800 text-center text-sm text-zinc-400">
          Chưa có tệp nào trong Media Library. Hãy upload ảnh hoặc video trailer lên Amazon S3.
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {sortedItems.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-zinc-800 bg-zinc-900/70 overflow-hidden flex flex-col justify-between group"
            >
              <div
                onClick={() => setPreviewItem(item)}
                className="relative aspect-[16/10] bg-zinc-950 flex items-center justify-center overflow-hidden cursor-pointer"
              >
                {item.mediaType === 'VIDEO' ? (
                  <div className="flex flex-col items-center gap-1 text-zinc-400">
                    <Film size={26} className="text-red-500" />
                    <span className="text-[10px] uppercase">Video MP4</span>
                  </div>
                ) : (
                  <img src={safeUrl(item.previewUrl)} alt={item.altText || item.displayName} className="w-full h-full object-cover" />
                )}
                <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-[10px] text-zinc-200">
                  {CATEGORY_LABELS[item.category] || item.category}
                </span>
                {item.usageCount > 0 && (
                  <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-emerald-600/90 text-[10px] text-white">
                    {item.usageCount} liên kết
                  </span>
                )}
              </div>

              <div className="p-3 space-y-2">
                <div>
                  <p className="text-xs font-semibold text-zinc-100 truncate">{item.displayName}</p>
                  <p className="text-[11px] text-zinc-500 truncate">{formatBytes(item.sizeBytes)}</p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setEditingItem({ ...item })}
                    className="text-[11px] text-blue-400 hover:text-blue-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil size={12} /> Sửa
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    className="text-[11px] text-red-400 hover:text-red-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 size={12} /> Xóa
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-zinc-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-900 text-zinc-400 uppercase">
              <tr>
                <th className="p-3">Tên hiển thị</th>
                <th>Loại / Nhóm</th>
                <th>Dung lượng</th>
                <th>Sử dụng tại</th>
                <th className="p-3">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {sortedItems.map((item) => (
                <tr key={item.id} className="border-t border-zinc-800 hover:bg-zinc-900/40">
                  <td className="p-3 flex items-center gap-3">
                    <div
                      onClick={() => setPreviewItem(item)}
                      className="w-12 h-8 rounded bg-zinc-950 overflow-hidden flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      {item.mediaType === 'VIDEO' ? (
                        <Film size={16} className="text-red-500" />
                      ) : (
                        <img src={safeUrl(item.previewUrl)} alt="" className="w-full h-full object-cover" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium text-zinc-100 truncate">{item.displayName}</p>
                      <p className="text-[11px] text-zinc-500 truncate">{item.objectKey}</p>
                    </div>
                  </td>
                  <td>{item.mediaType} · {CATEGORY_LABELS[item.category] || item.category}</td>
                  <td>{formatBytes(item.sizeBytes)}</td>
                  <td className="max-w-xs truncate text-zinc-400">
                    {item.usedIn?.length ? item.usedIn.join(', ') : 'Chưa gắn vào mục nào'}
                  </td>
                  <td className="p-3 flex items-center gap-3">
                    <button type="button" onClick={() => setEditingItem({ ...item })} className="text-blue-400 cursor-pointer">Sửa</button>
                    <button type="button" onClick={() => handleDelete(item)} className="text-red-400 cursor-pointer">Xóa</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4" onClick={() => setPreviewItem(null)}>
          <div className="bg-zinc-900 border border-zinc-700 rounded-2xl max-w-3xl w-full p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-zinc-100">{previewItem.displayName}</h3>
                <p className="text-xs text-zinc-400">{previewItem.objectKey} · {formatBytes(previewItem.sizeBytes)}</p>
              </div>
              <button type="button" onClick={() => setPreviewItem(null)} className="p-1.5 rounded-lg hover:bg-zinc-800"><X size={16} /></button>
            </div>
            <div className="aspect-[16/9] bg-black rounded-xl overflow-hidden flex items-center justify-center">
              {previewItem.mediaType === 'VIDEO' ? (
                <video src={safeUrl(previewItem.previewUrl)} controls autoPlay className="w-full h-full object-contain" />
              ) : (
                <img src={safeUrl(previewItem.previewUrl)} alt={previewItem.displayName} className="w-full h-full object-contain" />
              )}
            </div>
            {previewItem.usedIn?.length > 0 && (
              <p className="text-xs text-emerald-400">Đang được sử dụng tại: {previewItem.usedIn.join(' | ')}</p>
            )}
          </div>
        </div>
      )}

      {/* Edit Metadata Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setEditingItem(null)}>
          <form onSubmit={handleSaveMetadata} className="bg-zinc-900 border border-zinc-700 rounded-2xl max-w-md w-full p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Chỉnh sửa thông tin media</h3>
              <button type="button" onClick={() => setEditingItem(null)}><X size={16} /></button>
            </div>
            <label className="block text-xs space-y-1">
              Tên hiển thị
              <input className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm" value={editingItem.displayName} onChange={(e) => setEditingItem({ ...editingItem, displayName: e.target.value })} required />
            </label>
            <label className="block text-xs space-y-1">
              Caption
              <input className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm" value={editingItem.caption || ''} onChange={(e) => setEditingItem({ ...editingItem, caption: e.target.value })} />
            </label>
            <label className="block text-xs space-y-1">
              Alt Text
              <input className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm" value={editingItem.altText || ''} onChange={(e) => setEditingItem({ ...editingItem, altText: e.target.value })} />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingItem(null)} className="px-4 py-2 rounded-lg bg-zinc-800 text-xs">Hủy</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold">Lưu</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default ManageMediaLibraryPage;
