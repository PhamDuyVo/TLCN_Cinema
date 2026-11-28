import { useState, useRef } from 'react';
import mediaLibraryApi from '../../api/mediaLibraryApi';
import { safeUrl } from '../../utils/booking';
import { Upload, FolderOpen, X, Trash2, Film, Image as ImageIcon, Check, Loader2 } from 'lucide-react';

/**
 * Shared Unified Media Picker for Admin forms (Movies, Banners, Cinemas, Promotions, Combos).
 * Supports direct S3 Presigned PUT upload with progress/cancel AND selecting from Media Library.
 */
export default function MediaPicker({
  label = 'Media',
  category = 'MOVIE_POSTER',
  mediaType = 'IMAGE', // 'IMAGE' | 'VIDEO'
  assetId = '',
  previewUrl = '',
  onSelect, // ({ assetId, previewUrl, durationSeconds }) => void
  onClear,
  aspectClass = 'aspect-[16/9]',
}) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryItems, setLibraryItems] = useState([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');
  const cancelRef = useRef(null);

  const accept = mediaType === 'VIDEO' ? 'video/mp4,video/webm' : 'image/jpeg,image/png,image/webp';

  const handleFile = async (file) => {
    if (!file) return;
    setError('');
    setProgress(0);
    setUploading(true);

    let durationSeconds = null;
    if (mediaType === 'VIDEO') {
      try {
        durationSeconds = await new Promise((resolve) => {
          const vid = document.createElement('video');
          vid.preload = 'metadata';
          const objUrl = URL.createObjectURL(file);
          vid.onloadedmetadata = () => {
            const d = Number.isFinite(vid.duration) ? Math.round(vid.duration) : null;
            URL.revokeObjectURL(objUrl);
            resolve(d);
          };
          vid.onerror = () => {
            URL.revokeObjectURL(objUrl);
            resolve(null);
          };
          vid.src = objUrl;
        });
      } catch {
        durationSeconds = null;
      }
    }

    const task = mediaLibraryApi.uploadToS3(file, {
      category,
      durationSeconds,
      onProgress: (pct) => setProgress(pct),
    });
    cancelRef.current = task.cancel;

    try {
      const asset = await task.promise;
      onSelect?.({
        assetId: asset.id,
        previewUrl: asset.previewUrl,
        durationSeconds: asset.durationSeconds || durationSeconds,
        originalFilename: asset.originalFilename,
        sizeBytes: asset.sizeBytes,
      });
    } catch (err) {
      if (err?.message?.includes('hủy')) {
        setError('Đã hủy tải lên.');
      } else {
        setError(err?.response?.data?.message || err?.message || 'Tải lên Amazon S3 thất bại.');
      }
    } finally {
      setUploading(false);
      cancelRef.current = null;
    }
  };

  const openLibrary = async () => {
    setLibraryOpen(true);
    setLibraryLoading(true);
    try {
      const list = await mediaLibraryApi.list({ mediaType, search: librarySearch });
      setLibraryItems(Array.isArray(list) ? list : []);
    } catch {
      setLibraryItems([]);
    } finally {
      setLibraryLoading(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-zinc-300">{label}</span>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 cursor-pointer transition">
            <Upload size={13} />
            <span>{uploading ? `Đang tải ${progress}%` : 'Tải lên S3'}</span>
            <input
              type="file"
              accept={accept}
              className="hidden"
              disabled={uploading}
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
          <button
            type="button"
            onClick={openLibrary}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 cursor-pointer transition"
          >
            <FolderOpen size={13} />
            <span>Media Library</span>
          </button>
          {(previewUrl || assetId) && onClear && (
            <button
              type="button"
              onClick={onClear}
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-red-600 text-zinc-300 hover:text-white transition"
              title="Gỡ media"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>

      {uploading && (
        <div className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-700 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-zinc-300">
            <span className="flex items-center gap-1.5">
              <Loader2 size={13} className="animate-spin text-red-500" />
              Đang tải trực tiếp lên Amazon S3… ({progress}%)
            </span>
            <button
              type="button"
              onClick={() => cancelRef.current?.()}
              className="text-red-400 hover:text-red-300 text-xs cursor-pointer"
            >
              Hủy
            </button>
          </div>
          <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
            <div className="h-full bg-red-600 transition-all duration-150" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}

      {error && <p className="text-xs text-red-400">{error}</p>}

      {previewUrl && safeUrl(previewUrl) ? (
        <div className={`relative w-full max-w-xs ${aspectClass} rounded-xl overflow-hidden border border-zinc-700 bg-zinc-950`}>
          {mediaType === 'VIDEO' ? (
            <video src={safeUrl(previewUrl)} controls className="w-full h-full object-contain" />
          ) : (
            <img src={safeUrl(previewUrl)} alt={label} className="w-full h-full object-cover" />
          )}
        </div>
      ) : (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFile(e.dataTransfer.files?.[0]);
          }}
          className="w-full max-w-xs h-20 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/50 flex items-center justify-center gap-2 text-xs text-zinc-500 px-3 text-center"
        >
          {mediaType === 'VIDEO' ? <Film size={15} /> : <ImageIcon size={15} />}
          <span>Kéo thả tệp vào đây hoặc chọn từ Media Library</span>
        </div>
      )}

      {libraryOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLibraryOpen(false)}
        >
          <div
            className="bg-[#18181b] border border-zinc-700 rounded-2xl max-w-3xl w-full max-h-[82vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-zinc-800 flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-zinc-100">
                Chọn {mediaType === 'VIDEO' ? 'Video' : 'Ảnh'} từ Media Library (Amazon S3)
              </h3>
              <button
                type="button"
                onClick={() => setLibraryOpen(false)}
                className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400"
              >
                <X size={16} />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-zinc-800 flex gap-2">
              <input
                type="text"
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
                placeholder="Tìm theo tên tệp..."
                className="flex-1 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-zinc-100"
              />
              <button
                type="button"
                onClick={openLibrary}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-100 cursor-pointer"
              >
                Tìm
              </button>
            </div>

            <div className="p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {libraryLoading ? (
                <p className="col-span-full text-xs text-zinc-400">Đang tải Media Library…</p>
              ) : libraryItems.length === 0 ? (
                <p className="col-span-full text-xs text-zinc-400">Chưa có tệp nào trong Media Library.</p>
              ) : (
                libraryItems.map((item) => {
                  const selected = String(item.id) === String(assetId);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelect?.({
                          assetId: item.id,
                          previewUrl: item.previewUrl,
                          durationSeconds: item.durationSeconds,
                          originalFilename: item.originalFilename,
                          sizeBytes: item.sizeBytes,
                        });
                        setLibraryOpen(false);
                      }}
                      className={`group relative rounded-xl overflow-hidden border text-left transition cursor-pointer ${
                        selected ? 'border-red-500 ring-1 ring-red-500' : 'border-zinc-700 hover:border-zinc-500'
                      }`}
                    >
                      <div className="aspect-[16/10] bg-zinc-950 flex items-center justify-center overflow-hidden">
                        {item.mediaType === 'VIDEO' ? (
                          <Film size={24} className="text-zinc-500" />
                        ) : (
                          <img src={safeUrl(item.previewUrl)} alt={item.displayName} className="w-full h-full object-cover" />
                        )}
                      </div>
                      <div className="p-2 bg-zinc-900">
                        <p className="text-[11px] font-medium text-zinc-200 truncate">{item.displayName}</p>
                        <p className="text-[10px] text-zinc-500 truncate">
                          {(item.sizeBytes / 1024).toFixed(0)} KB · {item.category}
                        </p>
                      </div>
                      {selected && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center">
                          <Check size={12} />
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
