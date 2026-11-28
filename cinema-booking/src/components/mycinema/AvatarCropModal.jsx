import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Loader2, RotateCw, Upload, X, ZoomIn } from 'lucide-react';
import { CINEMA_EASE } from '../common/CinemaMotion';

const OUTPUT_SIZE = 512;
const STAGE_SIZE = 280;

export default function AvatarCropModal({ isOpen, onClose, onUpload }) {
  const [imageSrc, setImageSrc] = useState(null);
  const [zoom, setZoom] = useState(1.1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const imgRef = useRef(null);
  const dragStartRef = useRef({ x: 0, y: 0, origX: 0, origY: 0 });
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      setImageSrc(null);
      setZoom(1.1);
      setRotation(0);
      setOffset({ x: 0, y: 0 });
      setError('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Vui lòng chọn ảnh định dạng JPG, PNG hoặc WebP.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError('Dung lượng ảnh tối đa là 3MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageSrc(reader.result);
      setZoom(1.1);
      setRotation(0);
      setOffset({ x: 0, y: 0 });
    };
    reader.readAsDataURL(file);
  };

  const handlePointerDown = (e) => {
    if (!imageSrc) return;
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e) => {
    if (!dragging) return;
    setOffset({
      x: dragStartRef.current.origX + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.origY + (e.clientY - dragStartRef.current.y),
    });
  };

  const handlePointerUp = () => setDragging(false);

  const exportCroppedFile = async () => {
    const img = imgRef.current;
    if (!img) return null;

    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#101014';
    ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

    const scaleRatio = OUTPUT_SIZE / STAGE_SIZE;
    const baseScale = Math.max(STAGE_SIZE / img.naturalWidth, STAGE_SIZE / img.naturalHeight);
    const drawScale = baseScale * zoom * scaleRatio;

    ctx.save();
    ctx.translate(OUTPUT_SIZE / 2 + offset.x * scaleRatio, OUTPUT_SIZE / 2 + offset.y * scaleRatio);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(drawScale, drawScale);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    ctx.restore();

    return new Promise((resolve) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) return resolve(null);
          resolve(new File([blob], `avatar-${Date.now()}.png`, { type: 'image/png' }));
        },
        'image/png',
        0.92
      );
    });
  };

  const handleConfirmUpload = async () => {
    if (!imageSrc || uploading) return;
    setUploading(true);
    setError('');
    try {
      const croppedFile = await exportCroppedFile();
      if (!croppedFile) throw new Error('Không thể xử lý ảnh đã cắt.');
      await onUpload(croppedFile);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Tải ảnh đại diện thất bại.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.28, ease: CINEMA_EASE }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#101014] border border-white/15 p-6 text-[#F5F3EF] shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold">Cập nhật ảnh đại diện</h3>
            <p className="text-xs text-[#71717A] mt-0.5">Kéo để căn chỉnh, phóng to/xoay và lưu trực tiếp lên S3</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#A1A1AA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />

        {!imageSrc ? (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full h-56 rounded-2xl border-2 border-dashed border-white/15 hover:border-[#D71932]/60 bg-white/[0.02] flex flex-col items-center justify-center gap-3 transition cursor-pointer"
          >
            <div className="w-12 h-12 rounded-full bg-[#D71932]/15 text-[#D71932] flex items-center justify-center">
              <Upload className="w-5 h-5" />
            </div>
            <div className="text-center">
              <p className="text-sm font-semibold">Chọn ảnh từ máy tính</p>
              <p className="text-xs text-[#71717A] mt-1">Hỗ trợ JPG, PNG, WebP • Tối đa 3MB</p>
            </div>
          </button>
        ) : (
          <div className="space-y-4">
            <div className="flex justify-center">
              <div
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerUp}
                style={{ width: STAGE_SIZE, height: STAGE_SIZE }}
                className="relative rounded-2xl overflow-hidden bg-[#09090B] border border-white/15 cursor-grab active:cursor-grabbing select-none touch-none flex items-center justify-center"
              >
                <img
                  ref={imgRef}
                  src={imageSrc}
                  alt="Preview crop"
                  draggable={false}
                  style={{
                    transform: `translate(${offset.x}px, ${offset.y}px) rotate(${rotation}deg) scale(${zoom})`,
                    maxWidth: 'none',
                  }}
                  className="pointer-events-none select-none min-w-full min-h-full object-cover"
                />
                {/* Circular crop mask overlay */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-2xl shadow-[0_0_0_9999px_rgba(9,9,11,0.55)]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-3 rounded-full border border-white/50"
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <ZoomIn className="w-4 h-4 text-[#A1A1AA] shrink-0" />
              <input
                type="range"
                min="1"
                max="3"
                step="0.05"
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                className="w-full accent-[#D71932]"
              />
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                title="Xoay 90 độ"
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-[#F5F3EF] cursor-pointer shrink-0"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-[#A1A1AA] cursor-pointer"
              >
                Chọn ảnh khác
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={handleConfirmUpload}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D71932] hover:bg-[#b8152b] text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {uploading ? 'Đang tải lên S3...' : 'Lưu ảnh đại diện'}
              </button>
            </div>
          </div>
        )}

        {error && (
          <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3.5 py-2.5">
            {error}
          </p>
        )}
      </motion.div>
    </div>
  );
}
