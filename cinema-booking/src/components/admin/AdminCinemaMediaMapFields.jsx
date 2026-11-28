import { useState, lazy, Suspense } from 'react';
import adminApi from '../../api/adminApi';
import { dataOf, safeUrl } from '../../utils/booking';
import { Upload, Trash2, MapPin, Search, GripVertical, Image as ImageIcon } from 'lucide-react';

const CinemaLeafletMap = lazy(() => import('../cinema/CinemaLeafletMap'));

export default function AdminCinemaMediaMapFields({
  cinemaForm,
  setCinemaForm,
  gallery,
  setGallery,
  onGalleryChanged,
}) {
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [geoSearching, setGeoSearching] = useState(false);
  const [geoQuery, setGeoQuery] = useState('');
  const [localError, setLocalError] = useState('');
  const [dragIdx, setDragIdx] = useState(null);

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLocalError('');
    setUploadingCover(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = dataOf(await adminApi.uploadCinemaImage(fd));
      if (res?.url) {
        setCinemaForm((f) => ({ ...f, coverImage: res.url }));
      }
    } catch (err) {
      setLocalError(err?.response?.data?.message || 'Tải ảnh đại diện thất bại.');
    } finally {
      setUploadingCover(false);
      e.target.value = '';
    }
  };

  const handleGalleryUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setLocalError('');
    setUploadingGallery(true);
    try {
      for (const file of files) {
        const fd = new FormData();
        fd.append('file', file);
        const uploaded = dataOf(await adminApi.uploadCinemaImage(fd));
        if (uploaded?.url) {
          if (cinemaForm.id) {
            const added = dataOf(
              await adminApi.addCinemaGalleryImage(cinemaForm.id, {
                imageUrl: uploaded.url,
                caption: file.name.replace(/\.[^.]+$/, ''),
              })
            );
            if (added) {
              setGallery((prev) => [...prev, added]);
            }
          } else {
            setGallery((prev) => [
              ...prev,
              {
                id: `pending-${Date.now()}-${Math.random()}`,
                imageUrl: uploaded.url,
                caption: file.name.replace(/\.[^.]+$/, ''),
                pending: true,
              },
            ]);
          }
        }
      }
      onGalleryChanged?.();
    } catch (err) {
      setLocalError(err?.response?.data?.message || 'Tải ảnh gallery thất bại.');
    } finally {
      setUploadingGallery(false);
      e.target.value = '';
    }
  };

  const handleDeleteGalleryItem = async (item) => {
    setLocalError('');
    if (cinemaForm.id && !item.pending) {
      try {
        await adminApi.deleteCinemaGalleryImage(cinemaForm.id, item.id);
        setGallery((prev) => prev.filter((g) => g.id !== item.id));
        onGalleryChanged?.();
      } catch (err) {
        setLocalError(err?.response?.data?.message || 'Không thể xóa ảnh.');
      }
    } else {
      setGallery((prev) => prev.filter((g) => g.id !== item.id));
    }
  };

  const handleDropReorder = async (targetIdx) => {
    if (dragIdx === null || dragIdx === targetIdx) {
      setDragIdx(null);
      return;
    }
    const next = [...gallery];
    const [moved] = next.splice(dragIdx, 1);
    next.splice(targetIdx, 0, moved);
    setGallery(next);
    setDragIdx(null);

    if (cinemaForm.id) {
      const persistedIds = next.filter((g) => !g.pending).map((g) => g.id);
      if (persistedIds.length > 0) {
        try {
          await adminApi.reorderCinemaGallery(cinemaForm.id, persistedIds);
          onGalleryChanged?.();
        } catch (err) {
          setLocalError(err?.response?.data?.message || 'Không thể cập nhật thứ tự ảnh.');
        }
      }
    }
  };

  const handleGeocodeSearch = async () => {
    const q = (geoQuery || cinemaForm.address || '').trim();
    if (!q) return;
    setLocalError('');
    setGeoSearching(true);
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`
      );
      const data = await resp.json();
      if (Array.isArray(data) && data.length > 0) {
        const lat = Number(parseFloat(data[0].lat).toFixed(6));
        const lon = Number(parseFloat(data[0].lon).toFixed(6));
        setCinemaForm((f) => ({ ...f, latitude: lat, longitude: lon }));
      } else {
        setLocalError('Không tìm thấy tọa độ cho địa chỉ này. Bạn có thể bấm trực tiếp lên bản đồ.');
      }
    } catch {
      setLocalError('Không thể kết nối dịch vụ tìm địa chỉ. Vui lòng chọn trực tiếp trên bản đồ.');
    } finally {
      setGeoSearching(false);
    }
  };

  const latNum = cinemaForm.latitude !== '' && cinemaForm.latitude != null ? Number(cinemaForm.latitude) : null;
  const lonNum = cinemaForm.longitude !== '' && cinemaForm.longitude != null ? Number(cinemaForm.longitude) : null;

  return (
    <div className="md:col-span-2 space-y-5 pt-3 border-t border-zinc-800">
      {localError && <p className="text-xs text-red-400">{localError}</p>}

      {/* Additional metadata */}
      <div className="grid md:grid-cols-2 gap-4">
        <label className="text-sm">
          Giờ hoạt động
          <input
            placeholder="VD: 08:30 - 23:30"
            className="mt-1 w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100"
            value={cinemaForm.openingHours ?? ''}
            onChange={(e) => setCinemaForm((f) => ({ ...f, openingHours: e.target.value }))}
          />
        </label>
        <label className="text-sm">
          Tiện ích (cách nhau bằng dấu phẩy)
          <input
            placeholder="VD: IMAX, Dolby Atmos, Bãi đỗ xe, Sweetbox"
            className="mt-1 w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100"
            value={
              Array.isArray(cinemaForm.amenities)
                ? cinemaForm.amenities.join(', ')
                : cinemaForm.amenities ?? ''
            }
            onChange={(e) => setCinemaForm((f) => ({ ...f, amenities: e.target.value }))}
          />
        </label>
        <label className="text-sm md:col-span-2">
          Mô tả không gian cụm rạp
          <textarea
            rows={2}
            placeholder="Giới thiệu kiến trúc, âm thanh, vị trí chi nhánh..."
            className="mt-1 w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100"
            value={cinemaForm.description ?? ''}
            onChange={(e) => setCinemaForm((f) => ({ ...f, description: e.target.value }))}
          />
        </label>
      </div>

      {/* Cover Image Upload */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-zinc-200">Ảnh đại diện cụm rạp</span>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 cursor-pointer transition">
            <Upload size={14} />
            <span>{uploadingCover ? 'Đang tải…' : cinemaForm.coverImage ? 'Thay ảnh đại diện' : 'Tải ảnh đại diện'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleCoverUpload}
              disabled={uploadingCover}
            />
          </label>
        </div>
        {cinemaForm.coverImage && safeUrl(cinemaForm.coverImage) ? (
          <div className="relative w-full max-w-sm aspect-[16/9] rounded-xl overflow-hidden border border-zinc-700 bg-zinc-900">
            <img src={safeUrl(cinemaForm.coverImage)} alt="Cover preview" className="w-full h-full object-cover" />
            <button
              type="button"
              onClick={() => setCinemaForm((f) => ({ ...f, coverImage: '' }))}
              className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/75 hover:bg-red-600 text-white transition"
              title="Gỡ ảnh đại diện"
            >
              <Trash2 size={14} />
            </button>
          </div>
        ) : (
          <div className="w-full max-w-sm h-24 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/50 flex items-center justify-center gap-2 text-xs text-zinc-500">
            <ImageIcon size={16} />
            <span>Chưa có ảnh đại diện (JPG/PNG/WEBP ≤ 5MB)</span>
          </div>
        )}
      </div>

      {/* Gallery Upload & Reorder */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-zinc-200">
            Album ảnh không gian ({gallery.length}) — kéo thả để sắp xếp
          </span>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 cursor-pointer transition">
            <Upload size={14} />
            <span>{uploadingGallery ? 'Đang tải…' : 'Thêm nhiều ảnh'}</span>
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleGalleryUpload}
              disabled={uploadingGallery}
            />
          </label>
        </div>

        {gallery.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {gallery.map((item, idx) => (
              <div
                key={item.id}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropReorder(idx)}
                className="relative group aspect-[16/10] rounded-lg overflow-hidden border border-zinc-700 bg-zinc-900 cursor-grab active:cursor-grabbing"
              >
                <img src={safeUrl(item.imageUrl)} alt={item.caption || ''} className="w-full h-full object-cover" />
                <div className="absolute top-1.5 left-1.5 p-1 rounded bg-black/65 text-zinc-300">
                  <GripVertical size={12} />
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteGalleryItem(item)}
                  className="absolute top-1.5 right-1.5 p-1 rounded bg-black/75 hover:bg-red-600 text-white transition"
                  title="Xóa ảnh"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Interactive Map Picker */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium text-zinc-200 flex items-center gap-1.5">
            <MapPin size={15} className="text-red-500" />
            Vị trí trên bản đồ (bấm hoặc kéo marker)
          </span>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={geoQuery}
              onChange={(e) => setGeoQuery(e.target.value)}
              placeholder={cinemaForm.address || 'Nhập địa chỉ để tìm tọa độ...'}
              className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 w-56"
            />
            <button
              type="button"
              onClick={handleGeocodeSearch}
              disabled={geoSearching}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
            >
              <Search size={13} />
              <span>{geoSearching ? 'Đang tìm…' : 'Tìm vị trí'}</span>
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-xs text-zinc-400">
            Latitude (Vĩ độ)
            <input
              type="number"
              step="0.000001"
              placeholder="10.776900"
              className="mt-1 w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-zinc-100"
              value={cinemaForm.latitude ?? ''}
              onChange={(e) => setCinemaForm((f) => ({ ...f, latitude: e.target.value }))}
            />
          </label>
          <label className="text-xs text-zinc-400">
            Longitude (Kinh độ)
            <input
              type="number"
              step="0.000001"
              placeholder="106.700900"
              className="mt-1 w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-zinc-100"
              value={cinemaForm.longitude ?? ''}
              onChange={(e) => setCinemaForm((f) => ({ ...f, longitude: e.target.value }))}
            />
          </label>
        </div>

        <div className="h-64 rounded-xl overflow-hidden border border-zinc-700">
          <Suspense fallback={<div className="w-full h-full bg-zinc-900" />}>
            <CinemaLeafletMap
              pickerMode
              pickerCoords={
                Number.isFinite(latNum) && Number.isFinite(lonNum)
                  ? { latitude: latNum, longitude: lonNum }
                  : null
              }
              onPickCoords={({ latitude, longitude }) =>
                setCinemaForm((f) => ({ ...f, latitude, longitude }))
              }
              className="w-full h-full"
            />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
