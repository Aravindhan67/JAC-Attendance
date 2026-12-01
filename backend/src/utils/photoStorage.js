const fs = require('fs');
const path = require('path');
const { v2: cloudinary } = require('cloudinary');

const uploadDir = path.join(__dirname, '../../uploads');

// Ensure local fallback uploads folder exists
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure Cloudinary if credentials are present in environment variables
const isCloudinaryConfigured = () => {
  if (process.env.CLOUDINARY_URL) {
    return true;
  }
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
};

if (
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

// Map prefix to an organized Cloudinary subfolder
const getCloudinaryFolder = (prefix = 'photo') => {
  const lower = String(prefix).toLowerCase();
  if (lower.startsWith('profile')) return 'jac-attendance/profiles';
  if (lower.startsWith('clockin')) return 'jac-attendance/clockin';
  if (lower.startsWith('clockout')) return 'jac-attendance/clockout';
  return 'jac-attendance/misc';
};

/**
 * Save base64 image locally as fallback when Cloudinary is unavailable.
 */
const saveToLocalDisk = (base64Data, prefix = 'photo') => {
  const matches = base64Data.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!matches || matches.length < 3) return null;

  const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
  const buffer = Buffer.from(matches[2], 'base64');
  const filename = `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e6)}.${ext}`;
  const filePath = path.join(uploadDir, filename);

  fs.writeFileSync(filePath, buffer);
  return `/uploads/${filename}`;
};

/**
 * Uploads a base64 image string (data:image/jpeg;base64,...) to Cloudinary,
 * falling back to local disk storage if Cloudinary is not configured or fails.
 * @param {string} base64Data
 * @param {string} prefix ('clockin-...' | 'clockout-...' | 'profile')
 * @returns {Promise<string|null>} Cloudinary HTTPS URL or local '/uploads/...' path
 */
const saveBase64Image = async (base64Data, prefix = 'photo') => {
  if (!base64Data || typeof base64Data !== 'string') return null;

  // If it's already a hosted URL or local upload path, keep it as-is
  if (base64Data.startsWith('http') || base64Data.startsWith('/uploads')) {
    return base64Data;
  }

  // Validate data URL format
  const matches = base64Data.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!matches || matches.length < 3) {
    return null;
  }

  if (isCloudinaryConfigured()) {
    try {
      const folder = getCloudinaryFolder(prefix);
      const publicId = `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e6)}`;

      const result = await cloudinary.uploader.upload(base64Data, {
        folder,
        public_id: publicId,
        resource_type: 'image',
        transformation: [{ quality: 'auto', fetch_format: 'auto' }],
      });

      if (result?.secure_url) {
        return result.secure_url;
      }
    } catch (err) {
      console.error('[Cloudinary Upload Error] Falling back to local storage:', err.message);
    }
  }

  return saveToLocalDisk(base64Data, prefix);
};

/**
 * Map a MIME type or filename extension to a safe extension and category.
 */
const resolveFileMeta = (fileName = '', mimeType = '') => {
  const lowerMime = String(mimeType).toLowerCase();
  const extMatch = String(fileName).toLowerCase().match(/\.([a-z0-9]+)$/);
  const rawExt = extMatch ? extMatch[1] : '';

  if (lowerMime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(rawExt)) {
    const imgExt = rawExt || (lowerMime.split('/')[1] === 'jpeg' ? 'jpg' : lowerMime.split('/')[1]) || 'jpg';
    return { category: 'image', ext: imgExt === 'jpeg' ? 'jpg' : imgExt };
  }
  if (lowerMime === 'application/pdf' || rawExt === 'pdf') {
    return { category: 'pdf', ext: 'pdf' };
  }
  if (
    lowerMime === 'application/msword' ||
    lowerMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    ['doc', 'docx'].includes(rawExt)
  ) {
    const wordExt = rawExt || (lowerMime.includes('openxmlformats') ? 'docx' : 'doc');
    return { category: 'word', ext: wordExt };
  }
  return { category: 'file', ext: rawExt || 'bin' };
};

/**
 * Uploads any task attachment (Image, PDF, Word doc) from base64 data URL
 * to Cloudinary (or local disk fallback).
 * @param {string} base64Data
 * @param {string} fileName
 * @param {string} mimeType
 * @param {string} prefix
 * @returns {Promise<{ url: string, fileType: string } | null>}
 */
const saveAttachmentFile = async (base64Data, fileName = 'attachment', mimeType = '', prefix = 'task') => {
  if (!base64Data || typeof base64Data !== 'string') return null;

  const { category, ext } = resolveFileMeta(fileName, mimeType);

  if (base64Data.startsWith('http') || base64Data.startsWith('/uploads')) {
    return { url: base64Data, fileType: category };
  }

  const matches = base64Data.match(/^data:([^;]+);base64,(.+)$/);
  if (!matches || matches.length < 3) {
    return null;
  }

  const detectedMime = mimeType || matches[1];
  const resolved = resolveFileMeta(fileName, detectedMime);
  const safeBase = String(fileName || prefix)
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 40);
  const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e5)}`;

  if (isCloudinaryConfigured()) {
    try {
      const isImage = resolved.category === 'image';
      const folder = isImage ? 'jac-attendance/tasks/images' : 'jac-attendance/tasks/docs';
      const publicId = isImage
        ? `${prefix}-${safeBase}-${uniqueSuffix}`
        : `${prefix}-${safeBase}-${uniqueSuffix}.${resolved.ext}`;

      const result = await cloudinary.uploader.upload(base64Data, {
        folder,
        public_id: publicId,
        resource_type: isImage ? 'image' : 'raw',
        ...(isImage ? { transformation: [{ quality: 'auto', fetch_format: 'auto' }] } : {}),
      });

      if (result?.secure_url) {
        return { url: result.secure_url, fileType: resolved.category };
      }
    } catch (err) {
      console.error('[Cloudinary Attachment Error] Falling back to local storage:', err.message);
    }
  }

  // Local disk fallback
  const buffer = Buffer.from(matches[2], 'base64');
  const localName = `${prefix}-${safeBase}-${uniqueSuffix}.${resolved.ext}`;
  const filePath = path.join(uploadDir, localName);
  fs.writeFileSync(filePath, buffer);
  return { url: `/uploads/${localName}`, fileType: resolved.category };
};

module.exports = { saveBase64Image, saveAttachmentFile, uploadDir, isCloudinaryConfigured };
