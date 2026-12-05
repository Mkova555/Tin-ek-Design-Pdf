import { useEffect, useRef, useState } from 'react';
import { Check, Eraser, PenTool, Upload, X } from 'lucide-react';

interface SignatureToolPanelProps {
  currentPage: number;
  numPages: number;
  isApplying: boolean;
  onApplySignature: (
    dataUrl: string,
    xRatio: number,
    yRatio: number,
    widthRatio: number,
    heightRatio: number,
    saveAsCopy: boolean
  ) => Promise<void>;
  onClose: () => void;
}

export function SignatureToolPanel({
  currentPage,
  numPages,
  isApplying,
  onApplySignature,
  onClose
}: SignatureToolPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadRef = useRef<HTMLInputElement | null>(null);
  const drawingRef = useRef(false);

  const [hasStroke, setHasStroke] = useState(false);
  const [uploadedDataUrl, setUploadedDataUrl] = useState<string | null>(null);
  const [inkColor, setInkColor] = useState('#0f172a');
  const [posPreset, setPosPreset] = useState<'bottom-right' | 'bottom-left' | 'center'>('bottom-right');
  const [sizeScale, setSizeScale] = useState(0.26);
  const [saveAsCopy, setSaveAsCopy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = inkColor;
  }, [inkColor]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setUploadedDataUrl(null);
    setError(null);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getCoords(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasStroke(true);
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasStroke(false);
    setUploadedDataUrl(null);
    setError(null);
  };

  const handleImageUpload = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedDataUrl(reader.result);
      } else {
        setError('Nije moguće učitati odabranu sliku potpisa.');
      }
    };
    reader.onerror = () => setError('Neuspješno učitavanje slike potpisa.');
    reader.readAsDataURL(file);
  };

  const handleApply = async () => {
    const dataUrl = uploadedDataUrl ?? (hasStroke ? canvasRef.current?.toDataURL('image/png') : null);
    if (!dataUrl) {
      setError('Nacrtajte potpis ili učitajte sliku da biste ga postavili na stranicu.');
      return;
    }
    const widthRatio = sizeScale;
    const heightRatio = sizeScale * 0.42;
    const xRatio =
      posPreset === 'bottom-left'
        ? 0.08
        : posPreset === 'center'
          ? (1 - widthRatio) / 2
          : 1 - widthRatio - 0.08;
    const yRatio = posPreset === 'center' ? 0.48 : 0.82;
    await onApplySignature(dataUrl, xRatio, yRatio, widthRatio, heightRatio, saveAsCopy);
  };

  return (
    <div className="w-full lg:w-80 shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-y-auto space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <PenTool className="w-4 h-4 text-red-700 dark:text-red-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Potpis na stranicu {currentPage}/{numPages}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Zatvori alat za potpis"
          className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {error && (
        <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Nacrtajte potpis mišem ili prstom:
          </span>
          <div className="flex items-center gap-1.5">
            {['#0f172a', '#1d4ed8', '#b91c1c'].map((clr) => (
              <button
                key={clr}
                type="button"
                onClick={() => setInkColor(clr)}
                aria-label={`Boja tinte ${clr}`}
                className={`w-4 h-4 rounded-full border cursor-pointer ${
                  inkColor === clr ? 'ring-2 ring-red-500 border-white' : 'border-slate-300'
                }`}
                style={{ backgroundColor: clr }}
              />
            ))}
          </div>
        </div>

        <div className="relative rounded-lg border border-slate-300 dark:border-slate-700 bg-white overflow-hidden">
          {uploadedDataUrl ? (
            <img
              src={uploadedDataUrl}
              alt="Učitani potpis"
              className="w-full h-32 object-contain p-2"
            />
          ) : (
            <canvas
              ref={canvasRef}
              width={480}
              height={180}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className="w-full h-32 touch-none cursor-crosshair"
            />
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={clearCanvas}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Očisti</span>
          </button>
          <input
            ref={uploadRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              handleImageUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="sr-only"
          />
          <button
            type="button"
            onClick={() => uploadRef.current?.click()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Učitaj sliku</span>
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
          Položaj na stranici
        </label>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'bottom-left', label: 'Dolje lijevo' },
            { id: 'center', label: 'Sredina' },
            { id: 'bottom-right', label: 'Dolje desno' }
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPosPreset(opt.id as typeof posPreset)}
              className={`px-2 py-1.5 text-[11px] font-medium rounded-lg border cursor-pointer ${
                posPreset === opt.id
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-500 text-red-800 dark:text-red-200'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
          <span>Veličina potpisa</span>
          <span className="tabular-nums">{Math.round(sizeScale * 100)}%</span>
        </div>
        <input
          type="range"
          min={0.14}
          max={0.45}
          step={0.02}
          value={sizeScale}
          onChange={(e) => setSizeScale(Number(e.target.value))}
          className="w-full accent-red-700"
        />
      </div>

      <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
        <input
          type="checkbox"
          checked={saveAsCopy}
          onChange={(e) => setSaveAsCopy(e.target.checked)}
          className="accent-red-700"
        />
        <span>Spremi kao novi potpisani dokument</span>
      </label>

      <button
        type="button"
        disabled={isApplying}
        onClick={() => void handleApply()}
        className="w-full py-2 px-3 rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <Check className="w-4 h-4" />
        <span>{isApplying ? 'Umetanje potpisa...' : 'Postavi potpis na stranicu'}</span>
      </button>
    </div>
  );
}
