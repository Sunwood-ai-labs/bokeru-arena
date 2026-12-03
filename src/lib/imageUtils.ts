export function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('お題画像の読み込みに失敗しました。'));
    img.src = src;
  });
}

export async function imageUrlToBase64Jpeg(
  src: string,
  maxWidth = 768,
): Promise<{ base64: string; mimeType: string; image: HTMLImageElement }> {
  const img = await loadHtmlImage(src);
  const naturalW = img.naturalWidth || 1280;
  const naturalH = img.naturalHeight || 720;
  const scale = Math.min(1, maxWidth / naturalW);
  const w = Math.max(16, Math.round(naturalW * scale));
  const h = Math.max(16, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvasの初期化に失敗しました。');
  }

  ctx.fillStyle = '#09080A';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  const base64 = dataUrl.split(',')[1] ?? '';
  return { base64, mimeType: 'image/jpeg', image: img };
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('画像ファイルの読み込みに失敗しました。'));
      }
    };
    reader.onerror = () => reject(new Error('画像ファイルの読み込みに失敗しました。'));
    reader.readAsDataURL(file);
  });
}
