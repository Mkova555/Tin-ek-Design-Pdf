import { useEffect, useRef, useState } from 'react';
import {
  Brush,
  CloudUpload,
  Download,
  EyeOff,
  FileText,
  FlipHorizontal,
  Loader2,
  Replace,
  RotateCcw,
  RotateCw,
  Save,
  Scissors,
  Undo2
} from 'lucide-react';
import {
  ArchiveItem,
  ArchiveItemType,
  CROP_ASPECT_PRESETS,
  ImageEditConfig,
  LEX_DEFAULTS,
  NormalizedStroke
} from '../types/lexarhiv';
import {
  formatDateHr,
  formatMsDuration,
  triggerBrowserDownload
} from '../utils/formatters';
import {
  canvasToPngBytes,
  decodeImageFromBytes,
  renderEditedImageToCanvas
} from '../utils/imageProcessor';
import { generateTextPdf } from '../utils/lexPdfExporter';
import { decryptBlobToBytes } from '../utils/vaultCrypto';
import { probeVideoMetadata, processVideoInBrowser } from '../utils/videoProcessor';
import { LexEmptyState } from './LexCommon';

interface StudioViewProps {
  studioTarget: ArchiveItem | null;
  onClearStudioTarget: () => void;
  onSaveBytesToVault: (opts: {
    plainBytes: Uint8Array;
    title: string;
    rubrika: string;
    itemType: ArchiveItemType;
    fileName: string;
    mimeType: string;
    textContent?: string;
    encrypt: boolean;
  }) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function StudioView({
  studioTarget,
  onClearStudioTarget,
  onSaveBytesToVault,
  onNotify
}: StudioViewProps) {
  const [subTab, setSubTab] = useState<'image' | 'document' | 'video'>('image');

  // Image Studio State
  const [imgTitle, setImgTitle] = useState('Uređena slika');
  const [imgRubrika, setImgRubrika] = useState('Slike i video');
  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);
  const [imgConfig, setImgConfig] = useState<ImageEditConfig>({
    rotationDegrees: 0,
    flipHorizontal: false,
    flipVertical: false,
    cropPreset: 'ORIGINAL',
    brightness: 0,
    contrast: 1,
    saturation: 1,
    documentScanBw: false
  });
  const [drawMode, setDrawMode] = useState<'NONE' | 'PEN' | 'REDACT'>('NONE');
  const [strokes, setStrokes] = useState<NormalizedStroke[]>([]);
  const [activePoints, setActivePoints] = useState<Array<{ x: number; y: number }>>([]);
  const imgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgUploadRef = useRef<HTMLInputElement | null>(null);
  const drawingRef = useRef(false);

  // Document Studio State
  const [docTitle, setDocTitle] = useState('Novi dokument');
  const [docRubrika, setDocRubrika] = useState('Dokumenti');
  const [docContent, setDocContent] = useState('');
  const [showReplace, setShowReplace] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [docEncrypt, setDocEncrypt] = useState(true);
  const docImportRef = useRef<HTMLInputElement | null>(null);

  // Video Studio State
  const [vidTitle, setVidTitle] = useState('Video dokaz');
  const [vidRubrika, setVidRubrika] = useState('Slike i video');
  const [vidUrl, setVidUrl] = useState<string | null>(null);
  const [vidBytes, setVidBytes] = useState<Uint8Array | null>(null);
  const [vidMime, setVidMime] = useState('video/mp4');
  const [vidMeta, setVidMeta] = useState<{ durationMs: number; width: number; height: number } | null>(null);
  const [trimStartMs, setTrimStartMs] = useState(0);
  const [trimEndMs, setTrimEndMs] = useState(1000);
  const [muteAudio, setMuteAudio] = useState(false);
  const [vidRotation, setVidRotation] = useState(0);
  const [vidProcessing, setVidProcessing] = useState(false);
  const [vidProgress, setVidProgress] = useState(0);
  const vidUploadRef = useRef<HTMLInputElement | null>(null);
  const activeVidUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (activeVidUrlRef.current) URL.revokeObjectURL(activeVidUrlRef.current);
    };
  }, []);

  // Load studio target from Archive
  useEffect(() => {
    if (!studioTarget) return;
    (async () => {
      try {
        if (studioTarget.itemType === 'IMAGE') {
          setSubTab('image');
          if (studioTarget.blobId) {
            const bytes = await decryptBlobToBytes(studioTarget.blobId, studioTarget.encrypted);
            const img = await decodeImageFromBytes(bytes, studioTarget.mimeType || 'image/png');
            setSourceImage(img);
            setImgTitle(`${studioTarget.title} (uređeno)`);
            setImgRubrika(studioTarget.rubrika || 'Slike i video');
            setStrokes([]);
          }
        } else if (studioTarget.itemType === 'VIDEO') {
          setSubTab('video');
          if (studioTarget.blobId) {
            const bytes = await decryptBlobToBytes(studioTarget.blobId, studioTarget.encrypted);
            await loadVideoFromBytes(bytes, studioTarget.title, studioTarget.mimeType || 'video/mp4');
            setVidRubrika(studioTarget.rubrika || 'Slike i video');
          }
        } else {
          setSubTab('document');
          setDocTitle(studioTarget.title);
          setDocRubrika(studioTarget.rubrika || 'Dokumenti');
          if (studioTarget.textContent) {
            setDocContent(studioTarget.textContent);
          } else if (studioTarget.blobId && studioTarget.mimeType.startsWith('text/')) {
            const bytes = await decryptBlobToBytes(studioTarget.blobId, studioTarget.encrypted);
            setDocContent(new TextDecoder().decode(bytes));
          }
        }
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Greška pri učitavanju stavke u Studio.');
      } finally {
        onClearStudioTarget();
      }
    })();
  }, [studioTarget, onClearStudioTarget, onNotify]);

  // Redraw image preview canvas whenever edits or active stroke change
  useEffect(() => {
    const canvas = imgCanvasRef.current;
    if (!canvas || !sourceImage) return;
    const allStrokes: NormalizedStroke[] =
      activePoints.length >= 2 && drawMode !== 'NONE'
        ? [
            ...strokes,
            {
              points: activePoints,
              color: drawMode === 'REDACT' ? '#000000' : '#B8261E',
              strokeWidthRatio: drawMode === 'REDACT' ? 0.03 : 0.012,
              isRedactionRect: drawMode === 'REDACT'
            }
          ]
        : strokes;
    const rendered = renderEditedImageToCanvas(sourceImage, imgConfig, allStrokes, 1600);
    canvas.width = rendered.width;
    canvas.height = rendered.height;
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(rendered, 0, 0);
  }, [sourceImage, imgConfig, strokes, activePoints, drawMode]);

  const loadVideoFromBytes = async (bytes: Uint8Array, title: string, mime: string) => {
    if (activeVidUrlRef.current) URL.revokeObjectURL(activeVidUrlRef.current);
    const blob = new Blob([bytes.slice()], { type: mime });
    const url = URL.createObjectURL(blob);
    activeVidUrlRef.current = url;
    const meta = await probeVideoMetadata(url);
    setVidUrl(url);
    setVidBytes(bytes);
    setVidMime(mime);
    setVidMeta(meta);
    setTrimStartMs(0);
    setTrimEndMs(meta.durationMs);
    setVidTitle(title.replace(/\.[^.]+$/, ''));
  };

  const getRelativeCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height))
    };
  };

  const wordCount = docContent.trim() ? docContent.trim().split(/\s+/).length : 0;

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 lg:px-10 py-6">
      <div className="max-w-5xl mx-auto space-y-5 pb-16">
        <div className="grid grid-cols-3 p-1 rounded-2xl bg-[#ECE8DD] dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] max-w-md">
          {(
            [
              ['image', 'Slike'],
              ['document', 'Dokumenti'],
              ['video', 'Video']
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
                subTab === id
                  ? 'bg-[#0F1E36] text-white dark:bg-[#E5B85C] dark:text-[#0F1E36] shadow-xs'
                  : 'text-[#5A6577] dark:text-[#A7B2C4]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* IMAGE STUDIO */}
        {subTab === 'image' && (
          <div className="rounded-2xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] p-5 sm:p-6 space-y-4 shadow-xs">
            <input
              ref={imgUploadRef}
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  try {
                    const bytes = new Uint8Array(await f.arrayBuffer());
                    const img = await decodeImageFromBytes(bytes, f.type || 'image/png');
                    setSourceImage(img);
                    setImgTitle(f.name.replace(/\.[^.]+$/, ''));
                    setStrokes([]);
                    setImgConfig({
                      rotationDegrees: 0,
                      flipHorizontal: false,
                      flipVertical: false,
                      cropPreset: 'ORIGINAL',
                      brightness: 0,
                      contrast: 1,
                      saturation: 1,
                      documentScanBw: false
                    });
                  } catch {
                    onNotify('Odabrana datoteka nije valjana slika.');
                  }
                }
                e.target.value = '';
              }}
              className="sr-only"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-editorial text-lg font-bold text-[#182230] dark:text-[#F1ECE1]">
                Uređivač slika i redakcija
              </h2>
              <button
                type="button"
                onClick={() => imgUploadRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold cursor-pointer"
              >
                <CloudUpload className="w-4 h-4" />
                <span>Uvezi sliku</span>
              </button>
            </div>

            {!sourceImage ? (
              <LexEmptyState
                title="Nema učitane slike"
                subtitle="Uvezite fotografiju dokumenta ili dokaza za rotaciju, obrezivanje, crno-bijeli sken i crnu redakciju podataka."
                actionLabel="Odaberi sliku"
                onAction={() => imgUploadRef.current?.click()}
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 rounded-2xl bg-black/95 border border-[#2D3E59] p-3 flex items-center justify-center overflow-hidden">
                  <canvas
                    ref={imgCanvasRef}
                    onPointerDown={(e) => {
                      if (drawMode === 'NONE') return;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      drawingRef.current = true;
                      setActivePoints([getRelativeCanvasCoords(e)]);
                    }}
                    onPointerMove={(e) => {
                      if (!drawingRef.current || drawMode === 'NONE') return;
                      setActivePoints((prev) => [...prev, getRelativeCanvasCoords(e)]);
                    }}
                    onPointerUp={() => {
                      if (!drawingRef.current) return;
                      drawingRef.current = false;
                      if (activePoints.length >= 2) {
                        setStrokes((prev) => [
                          ...prev,
                          {
                            points: activePoints,
                            color: drawMode === 'REDACT' ? '#000000' : '#B8261E',
                            strokeWidthRatio: drawMode === 'REDACT' ? 0.03 : 0.012,
                            isRedactionRect: drawMode === 'REDACT'
                          }
                        ]);
                      }
                      setActivePoints([]);
                    }}
                    className={`max-w-full max-h-[520px] w-auto h-auto rounded-lg touch-none ${
                      drawMode !== 'NONE' ? 'cursor-crosshair' : ''
                    }`}
                  />
                </div>

                <div className="lg:col-span-5 space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setImgConfig((c) => ({ ...c, rotationDegrees: (c.rotationDegrees + 270) % 360 }))
                      }
                      title="Rotiraj lijevo"
                      className="p-2 rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setImgConfig((c) => ({ ...c, rotationDegrees: (c.rotationDegrees + 90) % 360 }))
                      }
                      title="Rotiraj desno"
                      className="p-2 rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] cursor-pointer"
                    >
                      <RotateCw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setImgConfig((c) => ({ ...c, flipHorizontal: !c.flipHorizontal }))
                      }
                      title="Zrcali vodoravno"
                      className="p-2 rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] cursor-pointer"
                    >
                      <FlipHorizontal className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawMode((m) => (m === 'PEN' ? 'NONE' : 'PEN'))}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                        drawMode === 'PEN'
                          ? 'bg-[#0F1E36] text-white border-[#0F1E36] dark:bg-[#E5B85C] dark:text-[#0F1E36]'
                          : 'border-[#D4CEC0] dark:border-[#2D3E59]'
                      }`}
                    >
                      <Brush className="w-3.5 h-3.5" />
                      <span>Olovka</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawMode((m) => (m === 'REDACT' ? 'NONE' : 'REDACT'))}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                        drawMode === 'REDACT'
                          ? 'bg-[#0F1E36] text-white border-[#0F1E36] dark:bg-[#E5B85C] dark:text-[#0F1E36]'
                          : 'border-[#D4CEC0] dark:border-[#2D3E59]'
                      }`}
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Crna redakcija</span>
                    </button>
                    {strokes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                        title="Poništi potez"
                        className="p-2 rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] cursor-pointer"
                      >
                        <Undo2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
                      Obrezivanje (Omjer)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {CROP_ASPECT_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setImgConfig((c) => ({ ...c, cropPreset: preset.id }))}
                          className={`px-2.5 py-1 rounded-xl text-xs font-semibold border cursor-pointer ${
                            imgConfig.cropPreset === preset.id
                              ? 'bg-[#0F1E36] text-white border-[#0F1E36] dark:bg-[#1D3354] dark:border-[#E5B85C]/50'
                              : 'border-[#D4CEC0] dark:border-[#2D3E59] text-[#5A6577] dark:text-[#A7B2C4]'
                          }`}
                        >
                          {preset.labelHr}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center justify-between text-xs font-medium cursor-pointer">
                    <span>Crno-bijeli sken dokumenta</span>
                    <input
                      type="checkbox"
                      checked={imgConfig.documentScanBw}
                      onChange={(e) =>
                        setImgConfig((c) => ({ ...c, documentScanBw: e.target.checked }))
                      }
                      className="accent-[#B8862B] w-4 h-4"
                    />
                  </label>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span>Svjetlina</span>
                      <span className="font-mono-lex">{imgConfig.brightness}</span>
                    </div>
                    <input
                      type="range"
                      min={-80}
                      max={80}
                      step={2}
                      value={imgConfig.brightness}
                      onChange={(e) =>
                        setImgConfig((c) => ({ ...c, brightness: Number(e.target.value) }))
                      }
                      className="w-full accent-[#B8862B]"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span>Kontrast</span>
                      <span className="font-mono-lex">{imgConfig.contrast.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.0}
                      step={0.05}
                      value={imgConfig.contrast}
                      onChange={(e) =>
                        setImgConfig((c) => ({ ...c, contrast: Number(e.target.value) }))
                      }
                      className="w-full accent-[#B8862B]"
                    />
                  </div>

                  <input
                    type="text"
                    value={imgTitle}
                    onChange={(e) => setImgTitle(e.target.value)}
                    placeholder="Naziv slike"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
                  />
                  <select
                    value={imgRubrika}
                    onChange={(e) => setImgRubrika(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
                  >
                    {LEX_DEFAULTS.defaultRubrike.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!imgCanvasRef.current) return;
                        const bytes = await canvasToPngBytes(imgCanvasRef.current);
                        const safeTitle = imgTitle.trim() || 'Slika';
                        await onSaveBytesToVault({
                          plainBytes: bytes,
                          title: safeTitle,
                          rubrika: imgRubrika,
                          itemType: 'IMAGE',
                          fileName: `${safeTitle.slice(0, 30)}.png`,
                          mimeType: 'image/png',
                          encrypt: true
                        });
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>Spremi u arhiv</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!imgCanvasRef.current) return;
                        const bytes = await canvasToPngBytes(imgCanvasRef.current);
                        const name = `${(imgTitle.trim() || 'Slika').slice(0, 30)}.png`;
                        triggerBrowserDownload(name, 'image/png', bytes);
                        onNotify(`Preuzeto: ${name}`);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Preuzmi PNG</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* DOCUMENT STUDIO */}
        {subTab === 'document' && (
          <div className="max-w-4xl mx-auto rounded-2xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] p-5 sm:p-6 space-y-4 shadow-xs">
            <input
              ref={docImportRef}
              type="file"
              accept=".txt,.md,.csv,text/*"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setDocTitle(f.name.replace(/\.[^.]+$/, ''));
                  setDocContent(await f.text());
                  onNotify('Dokument učitan u uređivač.');
                }
                e.target.value = '';
              }}
              className="sr-only"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-editorial text-lg font-bold text-[#182230] dark:text-[#F1ECE1]">
                Uređivač dokumenata
              </h2>
              <button
                type="button"
                onClick={() => docImportRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] text-xs font-semibold cursor-pointer"
              >
                <CloudUpload className="w-4 h-4" />
                <span>Uvezi TXT/MD</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Naslov dokumenta"
                className="px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
              />
              <select
                value={docRubrika}
                onChange={(e) => setDocRubrika(e.target.value)}
                className="px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
              >
                {Array.from(new Set([...LEX_DEFAULTS.defaultRubrike, 'Dokumenti'])).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setDocContent((prev) => `Datum: ${formatDateHr(Date.now())}\n\n${prev}`)
                }
                className="px-3 py-1 rounded-xl text-xs font-semibold border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] cursor-pointer"
              >
                + Datum
              </button>
              <button
                type="button"
                onClick={() =>
                  setDocContent(
                    (prev) =>
                      `${prev}\n\nNapomena o povjerljivosti: Ovaj dokument sadrži povjerljive podatke zaštićene odvjetničkom/poslovnom tajnom.`
                  )
                }
                className="px-3 py-1 rounded-xl text-xs font-semibold border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] cursor-pointer"
              >
                + Klauzula tajnosti
              </button>
              <button
                type="button"
                onClick={() =>
                  setDocContent(
                    (prev) => `${prev}\n\nOvlašteni potpisnik:\n_________________________`
                  )
                }
                className="px-3 py-1 rounded-xl text-xs font-semibold border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] cursor-pointer"
              >
                + Potpisni blok
              </button>
              <button
                type="button"
                onClick={() => setShowReplace((v) => !v)}
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-semibold border cursor-pointer ${
                  showReplace
                    ? 'bg-[#0F1E36] text-white border-[#0F1E36] dark:bg-[#1D3354]'
                    : 'border-[#D4CEC0] dark:border-[#2D3E59]'
                }`}
              >
                <Replace className="w-3.5 h-3.5" />
                <span>Zamijeni tekst</span>
              </button>
            </div>

            {showReplace && (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={findText}
                  onChange={(e) => setFindText(e.target.value)}
                  placeholder="Pronađi"
                  className="flex-1 px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
                />
                <input
                  type="text"
                  value={replaceText}
                  onChange={(e) => setReplaceText(e.target.value)}
                  placeholder="Zamijeni s"
                  className="flex-1 px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
                />
                <button
                  type="button"
                  disabled={!findText}
                  onClick={() => {
                    setDocContent((prev) => prev.split(findText).join(replaceText));
                    onNotify('Tekst zamijenjen.');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#0F1E36] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Primijeni zamjenu
                </button>
              </div>
            )}

            <textarea
              value={docContent}
              onChange={(e) => setDocContent(e.target.value)}
              rows={13}
              placeholder="Sadržaj dokumenta..."
              className="w-full p-3.5 text-xs sm:text-sm leading-relaxed rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-[#F8F6F0]/50 dark:bg-[#0B1220]"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A6577] dark:text-[#A7B2C4]">
              <span className="font-mono-lex">
                Riječi: {wordCount} • Znakova: {docContent.length}
              </span>
              <label className="flex items-center gap-2 cursor-pointer text-[#182230] dark:text-[#F1ECE1]">
                <span>AES-256 enkripcija u trezoru</span>
                <input
                  type="checkbox"
                  checked={docEncrypt}
                  onChange={(e) => setDocEncrypt(e.target.checked)}
                  className="accent-[#B8862B] w-4 h-4"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={!docContent.trim() && !docTitle.trim()}
                onClick={async () => {
                  const safeTitle = docTitle.trim() || 'Dokument';
                  const pdf = await generateTextPdf({
                    title: safeTitle,
                    subtitle: docRubrika,
                    metaLines: [],
                    bodyText: docContent
                  });
                  await onSaveBytesToVault({
                    plainBytes: pdf,
                    title: safeTitle,
                    rubrika: docRubrika,
                    itemType: 'DOCUMENT',
                    fileName: `${safeTitle.slice(0, 30)}.pdf`,
                    mimeType: 'application/pdf',
                    textContent: docContent,
                    encrypt: docEncrypt
                  });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Spremi u arhiv</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const safeTitle = docTitle.trim() || 'Dokument';
                  const pdf = await generateTextPdf({
                    title: safeTitle,
                    subtitle: docRubrika,
                    metaLines: [],
                    bodyText: docContent
                  });
                  triggerBrowserDownload(`${safeTitle.slice(0, 30)}.pdf`, 'application/pdf', pdf);
                  onNotify(`Preuzeto: ${safeTitle.slice(0, 30)}.pdf`);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] text-xs font-semibold cursor-pointer"
              >
                <FileText className="w-4 h-4 text-[#B8862B] dark:text-[#E5B85C]" />
                <span>Preuzmi PDF</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const safeTitle = docTitle.trim() || 'Dokument';
                  triggerBrowserDownload(
                    `${safeTitle.slice(0, 30)}.txt`,
                    'text/plain;charset=utf-8',
                    docContent
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] hover:border-[#B8862B] text-xs font-semibold cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>TXT</span>
              </button>
            </div>
          </div>
        )}

        {/* VIDEO STUDIO */}
        {subTab === 'video' && (
          <div className="rounded-2xl bg-white dark:bg-[#131E31] border border-[#D4CEC0] dark:border-[#2D3E59] p-5 sm:p-6 space-y-4 shadow-xs">
            <input
              ref={vidUploadRef}
              type="file"
              accept="video/*"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  try {
                    const bytes = new Uint8Array(await f.arrayBuffer());
                    await loadVideoFromBytes(bytes, f.name, f.type || 'video/mp4');
                  } catch {
                    onNotify('Odabrani video zapis nije podržan u pregledniku.');
                  }
                }
                e.target.value = '';
              }}
              className="sr-only"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-editorial text-lg font-bold text-[#182230] dark:text-[#F1ECE1]">
                Uređivač video snimaka
              </h2>
              <button
                type="button"
                onClick={() => vidUploadRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold cursor-pointer"
              >
                <CloudUpload className="w-4 h-4" />
                <span>Uvezi video</span>
              </button>
            </div>

            {!vidUrl || !vidMeta ? (
              <LexEmptyState
                title="Nema učitane video snimke"
                subtitle="Uvezite video snimku za pregled, rezanje trajanja, uklanjanje zvuka ili promjenu orijentacije te spremanje u šifrirani arhiv."
                actionLabel="Odaberi video"
                onAction={() => vidUploadRef.current?.click()}
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 space-y-2">
                  <div className="rounded-2xl bg-black border border-[#2D3E59] overflow-hidden flex items-center justify-center">
                    <video
                      src={vidUrl}
                      controls
                      muted={muteAudio}
                      style={{ transform: `rotate(${vidRotation}deg)` }}
                      className="w-full max-h-[380px] transition-transform"
                    />
                  </div>
                  <p className="font-mono-lex text-xs text-[#5A6577] dark:text-[#A7B2C4]">
                    Rezolucija: {vidMeta.width}×{vidMeta.height} • Trajanje:{' '}
                    {formatMsDuration(vidMeta.durationMs)}
                  </p>
                </div>

                <div className="lg:col-span-5 space-y-4">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold">
                      Rezanje snimke: {formatMsDuration(trimStartMs)} – {formatMsDuration(trimEndMs)}
                    </p>
                    <label className="block text-[11px] text-[#5A6577] dark:text-[#A7B2C4]">
                      Početak ({formatMsDuration(trimStartMs)})
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(500, trimEndMs - 500)}
                      step={250}
                      value={trimStartMs}
                      onChange={(e) => setTrimStartMs(Number(e.target.value))}
                      className="w-full accent-[#B8862B]"
                    />
                    <label className="block text-[11px] text-[#5A6577] dark:text-[#A7B2C4]">
                      Kraj ({formatMsDuration(trimEndMs)})
                    </label>
                    <input
                      type="range"
                      min={Math.min(vidMeta.durationMs, trimStartMs + 500)}
                      max={vidMeta.durationMs}
                      step={250}
                      value={trimEndMs}
                      onChange={(e) => setTrimEndMs(Number(e.target.value))}
                      className="w-full accent-[#B8862B]"
                    />
                  </div>

                  <label className="flex items-center justify-between text-xs font-medium cursor-pointer">
                    <span>Ukloni audio zapis (Mute)</span>
                    <input
                      type="checkbox"
                      checked={muteAudio}
                      onChange={(e) => setMuteAudio(e.target.checked)}
                      className="accent-[#B8862B] w-4 h-4"
                    />
                  </label>

                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[#5A6577] dark:text-[#A7B2C4]">
                      Rotacija prikaza
                    </p>
                    <div className="flex gap-2">
                      {[0, 90, 180, 270].map((deg) => (
                        <button
                          key={deg}
                          type="button"
                          onClick={() => setVidRotation(deg)}
                          className={`px-3 py-1 rounded-xl text-xs font-semibold border cursor-pointer ${
                            vidRotation === deg
                              ? 'bg-[#0F1E36] text-white border-[#0F1E36] dark:bg-[#1D3354] dark:border-[#E5B85C]/50'
                              : 'border-[#D4CEC0] dark:border-[#2D3E59]'
                          }`}
                        >
                          {deg}°
                        </button>
                      ))}
                    </div>
                  </div>

                  <input
                    type="text"
                    value={vidTitle}
                    onChange={(e) => setVidTitle(e.target.value)}
                    placeholder="Naziv video zapisa"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
                  />
                  <select
                    value={vidRubrika}
                    onChange={(e) => setVidRubrika(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] bg-white dark:bg-[#0B1220]"
                  >
                    {LEX_DEFAULTS.defaultRubrike.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={vidProcessing}
                    onClick={async () => {
                      if (!vidUrl) return;
                      setVidProcessing(true);
                      setVidProgress(0);
                      try {
                        const out = await processVideoInBrowser({
                          sourceUrl: vidUrl,
                          startMs: trimStartMs,
                          endMs: trimEndMs,
                          muteAudio,
                          rotationDegrees: vidRotation,
                          onProgress: setVidProgress
                        });
                        await loadVideoFromBytes(out.bytes, `${vidTitle}.${out.extension}`, out.mimeType);
                        onNotify('Video obrada dovršena.');
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'Obrada videa nije uspjela.');
                      } finally {
                        setVidProcessing(false);
                      }
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#B8862B] hover:bg-[#9F7322] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                  >
                    {vidProcessing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Obrada videa ({vidProgress}%)...</span>
                      </>
                    ) : (
                      <>
                        <Scissors className="w-4 h-4" />
                        <span>Primijeni rezanje i obradu</span>
                      </>
                    )}
                  </button>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={!vidBytes}
                      onClick={async () => {
                        if (!vidBytes) return;
                        const safeTitle = vidTitle.trim() || 'Video';
                        const ext = vidMime.includes('webm') ? 'webm' : 'mp4';
                        await onSaveBytesToVault({
                          plainBytes: vidBytes,
                          title: safeTitle,
                          rubrika: vidRubrika,
                          itemType: 'VIDEO',
                          fileName: `${safeTitle.slice(0, 30)}.${ext}`,
                          mimeType: vidMime,
                          encrypt: true
                        });
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#0F1E36] hover:bg-[#1D3354] dark:bg-[#E5B85C] dark:text-[#0F1E36] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>Spremi u arhiv</span>
                    </button>
                    <button
                      type="button"
                      disabled={!vidBytes}
                      onClick={() => {
                        if (!vidBytes) return;
                        const safeTitle = vidTitle.trim() || 'Video';
                        const ext = vidMime.includes('webm') ? 'webm' : 'mp4';
                        triggerBrowserDownload(`${safeTitle.slice(0, 30)}.${ext}`, vidMime, vidBytes);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-[#D4CEC0] dark:border-[#2D3E59] text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Preuzmi video</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
