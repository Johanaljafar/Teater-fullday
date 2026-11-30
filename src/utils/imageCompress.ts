export async function compressImageToDataUrl(
  file: File,
  maxWidth = 640,
  maxBytes = 380000
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File yang dipilih harus berupa gambar.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Format gambar tidak didukung.'));
    image.src = dataUrl;
  });

  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pemrosesan gambar.');
  }
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let quality = 0.72;
  let output = canvas.toDataURL('image/jpeg', quality);
  while (output.length > maxBytes && quality > 0.3) {
    quality -= 0.12;
    output = canvas.toDataURL('image/jpeg', quality);
  }

  if (output.length > 440000) {
    throw new Error('Ukuran foto masih terlalu besar setelah dikompresi.');
  }

  return output;
}

export async function compressAvatarToDataUrl(
  file: File,
  size = 256,
  maxBytes = 120000
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File foto profil harus berupa gambar (JPG, PNG, atau WebP).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file foto profil.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file foto profil.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Format gambar tidak didukung.'));
    image.src = dataUrl;
  });

  const renderSquare = (dim: number, qualityStart: number): string => {
    const canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar.');
    }

    ctx.fillStyle = '#171822';
    ctx.fillRect(0, 0, dim, dim);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const side = Math.min(img.width, img.height);
    const sx = Math.max(0, Math.floor((img.width - side) / 2));
    const sy = Math.max(0, Math.floor((img.height - side) / 2));
    ctx.drawImage(img, sx, sy, side, side, 0, 0, dim, dim);

    let quality = qualityStart;
    let output = canvas.toDataURL('image/jpeg', quality);
    while (output.length > maxBytes && quality > 0.35) {
      quality -= 0.1;
      output = canvas.toDataURL('image/jpeg', quality);
    }
    return output;
  };

  let result = renderSquare(size, 0.84);
  if (result.length > maxBytes) {
    result = renderSquare(192, 0.72);
  }

  if (result.length > 145000) {
    throw new Error('Ukuran foto profil masih terlalu besar. Pilih gambar lain.');
  }

  return result;
}

