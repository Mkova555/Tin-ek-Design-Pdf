import {
  CROP_ASPECT_PRESETS,
  ImageEditConfig,
  NormalizedStroke
} from '../types/lexarhiv';

export async function decodeImageFromBytes(bytes: Uint8Array, mimeType = 'image/png'): Promise<HTMLImageElement> {
  const blob = new Blob([bytes.slice()], { type: mimeType });
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Odabrana datoteka nije valjana slika.'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function renderEditedImageToCanvas(
  source: HTMLImageElement,
  config: ImageEditConfig,
  strokes: NormalizedStroke[],
  maxDim = 1600
): HTMLCanvasElement {
  const natW = source.naturalWidth || source.width;
  const natH = source.naturalHeight || source.height;
  const scale = Math.min(1, maxDim / Math.max(natW, natH, 1));
  const baseW = Math.max(1, Math.round(natW * scale));
  const baseH = Math.max(1, Math.round(natH * scale));

  // Step 1: Rotate & flip
  const rot = ((config.rotationDegrees % 360) + 360) % 360;
  const rotatedW = rot === 90 || rot === 270 ? baseH : baseW;
  const rotatedH = rot === 90 || rot === 270 ? baseW : baseH;

  const transformCanvas = document.createElement('canvas');
  transformCanvas.width = rotatedW;
  transformCanvas.height = rotatedH;
  const tCtx = transformCanvas.getContext('2d')!;
  tCtx.translate(rotatedW / 2, rotatedH / 2);
  tCtx.rotate((rot * Math.PI) / 180);
  tCtx.scale(config.flipHorizontal ? -1 : 1, config.flipVertical ? -1 : 1);
  tCtx.drawImage(source, -baseW / 2, -baseH / 2, baseW, baseH);

  // Step 2: Center aspect crop
  const preset = CROP_ASPECT_PRESETS.find((p) => p.id === config.cropPreset);
  let cropX = 0;
  let cropY = 0;
  let cropW = rotatedW;
  let cropH = rotatedH;
  if (preset?.ratio) {
    const srcRatio = rotatedW / rotatedH;
    if (srcRatio > preset.ratio) {
      cropW = Math.max(1, Math.round(rotatedH * preset.ratio));
      cropX = Math.floor((rotatedW - cropW) / 2);
    } else {
      cropH = Math.max(1, Math.round(rotatedW / preset.ratio));
      cropY = Math.floor((rotatedH - cropH) / 2);
    }
  }

  // Step 3: Filter adjustments (B&W scan, brightness, contrast, saturation)
  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW;
  outCanvas.height = cropH;
  const ctx = outCanvas.getContext('2d')!;

  const effContrast = config.documentScanBw
    ? Math.min(2.2, config.contrast * 1.35)
    : config.contrast;
  const effBrightness = 100 + config.brightness * 0.8;
  const effSaturation = config.documentScanBw ? 0 : Math.round(config.saturation * 100);

  ctx.filter = `grayscale(${config.documentScanBw ? 100 : 0}%) saturate(${effSaturation}%) contrast(${Math.round(effContrast * 100)}%) brightness(${Math.round(effBrightness)}%)`;
  ctx.drawImage(transformCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  ctx.filter = 'none';

  // Step 4: Draw pen / black redaction strokes
  const minDim = Math.min(cropW, cropH);
  for (const stroke of strokes) {
    if (stroke.points.length < 2) continue;
    if (stroke.isRedactionRect) {
      const first = stroke.points[0];
      const last = stroke.points[stroke.points.length - 1];
      const l = Math.min(first.x, last.x) * cropW;
      const t = Math.min(first.y, last.y) * cropH;
      const r = Math.max(first.x, last.x) * cropW;
      const b = Math.max(first.y, last.y) * cropH;
      ctx.fillStyle = '#000000';
      ctx.fillRect(l, t, r - l, b - t);
    } else {
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = Math.max(4, stroke.strokeWidthRatio * minDim);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x * cropW, stroke.points[0].y * cropH);
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].x * cropW, stroke.points[i].y * cropH);
      }
      ctx.stroke();
    }
  }

  return outCanvas;
}

export async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) throw new Error('Neuspjelo kodiranje PNG slike.');
  return new Uint8Array(await blob.arrayBuffer());
}
