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

module.exports = { saveBase64Image, uploadDir, isCloudinaryConfigured };
