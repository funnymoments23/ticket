import { randomBytes } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { config } from '../../config.js';
import { AppError } from '../../errors/app-error.js';

export const BANNER_MAX_BYTES = 2 * 1024 * 1024;
const BANNER_URL_PREFIX = '/uploads/banners/';
const bannerDir = path.join(config.uploadDir, 'banners');

// Loại ảnh được nhận diện qua các byte đầu của file. Tên file và Content-Type
// do trình duyệt gửi lên có thể bị giả nên không dùng để quyết định.
function detectImageExtension(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  if (
    buffer.length >= 12 &&
    buffer.toString('latin1', 0, 4) === 'RIFF' &&
    buffer.toString('latin1', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: BANNER_MAX_BYTES, files: 1 },
}).single('banner');

function invalidBanner(message) {
  return new AppError(422, 'VALIDATION_ERROR', message, [{ field: 'banner', message }]);
}

// Đọc file trong trường "banner" của form multipart và trả về nội dung của nó.
export function receiveBanner(req, res) {
  return new Promise((resolve, reject) => {
    upload(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        const message =
          err.code === 'LIMIT_FILE_SIZE' ? 'Ảnh bìa tối đa 2MB.' : 'Chỉ được gửi một ảnh trong trường "banner".';
        return reject(invalidBanner(message));
      }
      if (err) return reject(err);
      if (!req.file) return reject(invalidBanner('Vui lòng chọn một ảnh bìa.'));
      resolve(req.file.buffer);
    });
  });
}

// Lưu ảnh dưới một tên ngẫu nhiên và trả về đường dẫn công khai của nó.
export async function saveBanner(buffer) {
  const extension = detectImageExtension(buffer);
  if (!extension) throw invalidBanner('Ảnh bìa phải là file JPG, PNG hoặc WebP.');

  const fileName = `${randomBytes(16).toString('hex')}.${extension}`;
  await mkdir(bannerDir, { recursive: true });
  await writeFile(path.join(bannerDir, fileName), buffer);
  return BANNER_URL_PREFIX + fileName;
}

// Xoá file ảnh cũ. Chỉ nhận đúng dạng đường dẫn do saveBanner sinh ra,
// nên không thể bị lợi dụng để xoá file khác trên máy chủ.
export async function deleteBanner(bannerUrl) {
  const match = /^\/uploads\/banners\/([a-f0-9]{32}\.(?:jpg|png|webp))$/.exec(bannerUrl ?? '');
  if (!match) return;
  await unlink(path.join(bannerDir, match[1])).catch(() => {});
}
