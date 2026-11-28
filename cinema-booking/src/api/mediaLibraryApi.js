import axiosClient from './axiosClient';
import { dataOf } from '../utils/booking';

const mediaLibraryApi = {
  getStatus: async () => dataOf(await axiosClient.get('/admin/media-library/status')),

  list: async (params = {}) => dataOf(await axiosClient.get('/admin/media-library', { params })),

  createUploadSession: async (payload) =>
    dataOf(await axiosClient.post('/admin/media-library/upload-session', payload)),

  confirmUpload: async (assetId, durationSeconds) =>
    dataOf(
      await axiosClient.post(`/admin/media-library/${assetId}/confirm`, {
        durationSeconds: durationSeconds || null,
      })
    ),

  uploadDirect: async (file, { category, displayName, altText, caption }, onProgress) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('category', category || 'MOVIE_POSTER');
    if (displayName) fd.append('displayName', displayName);
    if (altText) fd.append('altText', altText);
    if (caption) fd.append('caption', caption);
    const res = await axiosClient.post('/admin/media-library/upload-direct', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (evt) => {
        if (evt.total && onProgress) {
          onProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      },
    });
    return dataOf(res);
  },

  /**
   * Direct browser -> Amazon S3 Presigned PUT upload with real progress and abort support.
   */
  uploadToS3: (file, options = {}) => {
    const { category = 'MOVIE_POSTER', displayName, altText, caption, onProgress, durationSeconds } = options;
    let activeXhr = null;
    let cancelled = false;

    const promise = (async () => {
      const session = await mediaLibraryApi.createUploadSession({
        filename: file.name,
        contentType: file.type,
        sizeBytes: file.size,
        category,
        displayName: displayName || file.name.replace(/\.[^.]+$/, ''),
        altText,
        caption,
      });

      if (cancelled) throw new Error('Đã hủy tải lên.');

      await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        activeXhr = xhr;
        xhr.open('PUT', session.uploadUrl, true);
        xhr.setRequestHeader('Content-Type', session.contentType);
        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable && onProgress) {
            onProgress(Math.min(99, Math.round((evt.loaded * 100) / evt.total)));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve();
          } else {
            reject(new Error(`S3 trả về mã lỗi ${xhr.status}`));
          }
        };
        xhr.onerror = () => reject(new Error('Lỗi kết nối trực tiếp tới Amazon S3 (kiểm tra CORS).'));
        xhr.onabort = () => reject(new Error('Đã hủy tải lên.'));
        xhr.send(file);
      });

      const confirmed = await mediaLibraryApi.confirmUpload(session.assetId, durationSeconds);
      if (onProgress) onProgress(100);
      return confirmed;
    })();

    return {
      promise,
      cancel: () => {
        cancelled = true;
        activeXhr?.abort();
      },
    };
  },

  updateMetadata: async (assetId, payload) =>
    dataOf(await axiosClient.patch(`/admin/media-library/${assetId}`, payload)),

  deleteAsset: async (assetId) =>
    dataOf(await axiosClient.delete(`/admin/media-library/${assetId}`)),

  getPublicMediaUrl: async (assetId) =>
    dataOf(await axiosClient.get(`/media/public/${assetId}`)),

  // Banners
  getPublicBanners: async () => dataOf(await axiosClient.get('/banners')),
  getAdminBanners: async () => dataOf(await axiosClient.get('/admin/banners')),
  createBanner: async (payload) => dataOf(await axiosClient.post('/admin/banners', payload)),
  updateBanner: async (id, payload) => dataOf(await axiosClient.put(`/admin/banners/${id}`, payload)),
  deleteBanner: async (id) => dataOf(await axiosClient.delete(`/admin/banners/${id}`)),
};

export default mediaLibraryApi;
