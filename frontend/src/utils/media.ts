/**
 * Resolves media URLs (images, annotated previews, reports) to ensure they are loaded
 * from the correct backend server host and port (e.g. http://127.0.0.1:8000/media/...)
 */
export const getMediaUrl = (path?: string | null): string => {
  if (!path) return '';

  // Already a fully qualified URL, blob, or data URL
  if (
    path.startsWith('http://') ||
    path.startsWith('https://') ||
    path.startsWith('blob:') ||
    path.startsWith('data:')
  ) {
    return path;
  }

  const cleanPath = path.startsWith('/') ? path : `/${path}`;

  // Get backend host from window.location.hostname
  const hostname =
    typeof window !== 'undefined' && window.location.hostname
      ? window.location.hostname
      : '127.0.0.1';

  return `http://${hostname}:8000${cleanPath}`;
};
