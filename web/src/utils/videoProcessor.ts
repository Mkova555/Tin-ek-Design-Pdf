export interface VideoMetadataInfo {
  durationMs: number;
  width: number;
  height: number;
}

export async function probeVideoMetadata(blobUrl: string): Promise<VideoMetadataInfo> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      resolve({
        durationMs: Math.max(1000, Math.round((video.duration || 1) * 1000)),
        width: video.videoWidth || 1280,
        height: video.videoHeight || 720
      });
    };
    video.onerror = () => reject(new Error('Nije moguće učitati metapodatke video snimke.'));
    video.src = blobUrl;
  });
}

export async function processVideoInBrowser(options: {
  sourceUrl: string;
  startMs: number;
  endMs: number;
  muteAudio: boolean;
  rotationDegrees: number;
  onProgress?: (pct: number) => void;
}): Promise<{ bytes: Uint8Array; mimeType: string; extension: string }> {
  const video = document.createElement('video');
  video.src = options.sourceUrl;
  video.muted = options.muteAudio;
  video.playsInline = true;

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('Video se ne može učitati u pregledniku.'));
  });

  const srcW = video.videoWidth || 640;
  const srcH = video.videoHeight || 360;
  const rot = ((options.rotationDegrees % 360) + 360) % 360;
  const outW = rot === 90 || rot === 270 ? srcH : srcW;
  const outH = rot === 90 || rot === 270 ? srcW : srcH;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;

  const canvasStream = canvas.captureStream(30);
  const videoWithCapture = video as HTMLVideoElement & {
    captureStream?: () => MediaStream;
    mozCaptureStream?: () => MediaStream;
  };
  if (!options.muteAudio) {
    const srcStream =
      videoWithCapture.captureStream?.() ?? videoWithCapture.mozCaptureStream?.();
    srcStream?.getAudioTracks().forEach((track) => canvasStream.addTrack(track));
  }

  const preferredMime = MediaRecorder.isTypeSupported('video/mp4;codecs=avc1')
    ? 'video/mp4'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : 'video/webm';

  const recorder = new MediaRecorder(canvasStream, { mimeType: preferredMime });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const startSec = Math.max(0, options.startMs / 1000);
  const endSec = Math.max(startSec + 0.25, options.endMs / 1000);
  video.currentTime = startSec;

  await new Promise<void>((resolve) => {
    video.onseeked = () => resolve();
  });

  const stopPromise = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  recorder.start(200);
  await video.play();

  let animId = 0;
  const drawFrame = () => {
    ctx.save();
    ctx.clearRect(0, 0, outW, outH);
    ctx.translate(outW / 2, outH / 2);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(video, -srcW / 2, -srcH / 2, srcW, srcH);
    ctx.restore();

    const pct = Math.min(
      100,
      Math.max(0, Math.round(((video.currentTime - startSec) / (endSec - startSec)) * 100))
    );
    options.onProgress?.(pct);

    if (video.currentTime >= endSec || video.ended) {
      video.pause();
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      return;
    }
    animId = requestAnimationFrame(drawFrame);
  };

  animId = requestAnimationFrame(drawFrame);
  await stopPromise;
  cancelAnimationFrame(animId);

  const finalMime = preferredMime.startsWith('video/mp4') ? 'video/mp4' : 'video/webm';
  const outBlob = new Blob(chunks, { type: finalMime });
  return {
    bytes: new Uint8Array(await outBlob.arrayBuffer()),
    mimeType: finalMime,
    extension: finalMime === 'video/mp4' ? 'mp4' : 'webm'
  };
}
