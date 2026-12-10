// src/lib/image.ts
// 纯 canvas 图片压缩，零依赖

// 居中裁正方形后压到 size×size jpeg，返回 base64 dataURL
export async function compressAvatar(
  file: File,
  size = 200,
  quality = 0.85,
): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const sq = Math.min(img.width, img.height);
    const sx = (img.width - sq) / 2;
    const sy = (img.height - sq) / 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, sx, sy, sq, sq, 0, 0, size, size);
    return await canvasToDataURL(canvas, quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// 长边压到 maxLongSide，保持长宽比，返回 base64 dataURL。单张 ≤ 120KB（靠调用方控制 quality）
export async function compressImage(
  file: File,
  maxLongSide = 1200,
  quality = 0.8,
): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const long = Math.max(img.width, img.height);
    if (long <= maxLongSide) {
      // 已经够小，但还是再压一次确保 q 一致
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext('2d')!.drawImage(img, 0, 0);
      return await canvasToDataURL(canvas, quality);
    }
    const ratio = maxLongSide / long;
    const w = Math.round(img.width * ratio);
    const h = Math.round(img.height * ratio);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
    return await canvasToDataURL(canvas, quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('图片加载失败'));
    im.src = url;
  });
}

function canvasToDataURL(canvas: HTMLCanvasElement, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (!b) {
          reject(new Error('canvas toBlob 失败'));
          return;
        }
        const r = new FileReader();
        r.onload = () => resolve(r.result as string);
        r.onerror = reject;
        r.readAsDataURL(b);
      },
      'image/jpeg',
      quality,
    );
  });
}

// 估算 base64 dataURL 的字节大小（近似，可用来判断是否超限）
export function approxBytesOfDataURL(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  return Math.floor((base64.length * 3) / 4);
}
