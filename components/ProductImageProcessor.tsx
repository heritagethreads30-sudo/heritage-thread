'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type Props = {
  value: string;
  onChange: (url: string) => void;
  bucket?: string;
};

type Remover = (images: string[]) => Promise<any[]>;

let removerPromise: Promise<Remover> | null = null;

async function getBackgroundRemover(): Promise<Remover> {
  if (!removerPromise) {
    removerPromise = (async () => {
      const transformers = await import('@huggingface/transformers');
      transformers.env.allowLocalModels = false;
      transformers.env.useBrowserCache = true;
      const makePipeline = transformers.pipeline as any;
      let model: any;
      try {
        // Prefer GPU acceleration when the browser supports WebGPU.
        model = await makePipeline('background-removal', 'onnx-community/BEN2-ONNX', {
          device: 'webgpu',
          dtype: 'fp16',
        });
      } catch {
        // WASM fallback for browsers without WebGPU. BEN2 publishes FP16 ONNX weights.
        model = await makePipeline('background-removal', 'onnx-community/BEN2-ONNX', {
          device: 'wasm',
          dtype: 'fp16',
        });
      }
      return async (images: string[]) => {
        try {
          return await model(images);
        } catch (gpuError) {
          // Some devices create a WebGPU session successfully but fail during inference.
          model = await makePipeline('background-removal', 'onnx-community/BEN2-ONNX', {
            device: 'wasm',
            dtype: 'fp16',
          });
          return await model(images);
        }
      };
    })().catch(error => {
      removerPromise = null;
      throw error;
    });
  }
  return removerPromise;
}

function objectUrl(blob: Blob) {
  return URL.createObjectURL(blob);
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The image could not be opened. Try another image file.'));
    image.src = url;
  });
}

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not create the processed PNG.')), 'image/png'));
}

async function addSilhouetteGlow(foregroundPng: Blob): Promise<Blob> {
  const url = objectUrl(foregroundPng);
  try {
    const image = await loadImage(url);
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    const blur = Math.max(10, Math.min(22, Math.min(width, height) * 0.018));
    // Extra transparent padding prevents the natural outer halo being clipped
    // when a garment sits close to the edge of its source photograph.
    const padding = Math.max(28, Math.min(64, Math.round(Math.min(width, height) * 0.045)));
    const outputWidth = width + padding * 2;
    const outputHeight = height + padding * 2;

    const foreground = document.createElement('canvas');
    foreground.width = outputWidth;
    foreground.height = outputHeight;
    const foregroundContext = foreground.getContext('2d', { willReadFrequently: true });
    if (!foregroundContext) throw new Error('Your browser could not prepare the image.');
    foregroundContext.drawImage(image, padding, padding, width, height);

    const pixels = foregroundContext.getImageData(0, 0, outputWidth, outputHeight);
    const silhouette = document.createElement('canvas');
    silhouette.width = outputWidth;
    silhouette.height = outputHeight;
    const silhouetteContext = silhouette.getContext('2d');
    if (!silhouetteContext) throw new Error('Your browser could not prepare the glow.');
    const silhouettePixels = silhouetteContext.createImageData(outputWidth, outputHeight);
    for (let p = 0; p < pixels.data.length; p += 4) {
      silhouettePixels.data[p] = 255;
      silhouettePixels.data[p + 1] = 255;
      silhouettePixels.data[p + 2] = 255;
      silhouettePixels.data[p + 3] = pixels.data[p + 3];
    }
    silhouetteContext.putImageData(silhouettePixels, 0, 0);

    const output = document.createElement('canvas');
    output.width = outputWidth;
    output.height = outputHeight;
    const outputContext = output.getContext('2d');
    if (!outputContext) throw new Error('Your browser could not finish the image.');

    // One fixed, subtle white halo. It follows the transparent garment outline;
    // no user-facing glow controls or rectangular border are used.
    outputContext.save();
    outputContext.shadowColor = 'rgba(255,255,255,0.30)';
    outputContext.shadowBlur = blur;
    outputContext.drawImage(silhouette, 0, 0);
    outputContext.restore();
    outputContext.drawImage(foreground, 0, 0);
    return await canvasBlob(output);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function createTransparentForeground(sourceUrl: string): Promise<Blob> {
  // Process a resized copy to reduce memory pressure, especially on phones.
  // The original selected image remains unchanged for upload.
  const sourceImage = await loadImage(sourceUrl);
  const maxDimension = 1280;
  const scale = Math.min(1, maxDimension / Math.max(sourceImage.naturalWidth, sourceImage.naturalHeight));
  const inferenceCanvas = document.createElement('canvas');
  inferenceCanvas.width = Math.max(1, Math.round(sourceImage.naturalWidth * scale));
  inferenceCanvas.height = Math.max(1, Math.round(sourceImage.naturalHeight * scale));
  const inferenceContext = inferenceCanvas.getContext('2d');
  if (!inferenceContext) throw new Error('Your browser could not prepare the image for processing.');
  inferenceContext.fillStyle = '#ffffff';
  inferenceContext.fillRect(0, 0, inferenceCanvas.width, inferenceCanvas.height);
  inferenceContext.drawImage(sourceImage, 0, 0, inferenceCanvas.width, inferenceCanvas.height);

  const inferenceBlob = await canvasBlob(inferenceCanvas);
  const inferenceUrl = objectUrl(inferenceBlob);

  try {
    const remover = await getBackgroundRemover();
    const results = await remover([inferenceUrl]);
    const cutout = Array.isArray(results) ? results[0] : results;
    if (!cutout || typeof cutout.toCanvas !== 'function') {
      throw new Error('The AI model did not return a transparent cutout. Please try another image.');
    }

    // Transformers.js returns the foreground as an RGBA image. Keep its alpha
    // channel intact so red and dark garments are not damaged.
    const cutoutCanvas = cutout.toCanvas() as HTMLCanvasElement;
    if (!cutoutCanvas.width || !cutoutCanvas.height) {
      throw new Error('The AI model returned an empty image. Please try another image.');
    }
    return await canvasBlob(cutoutCanvas);
  } finally {
    URL.revokeObjectURL(inferenceUrl);
  }
}

export default function ProductImageProcessor({ value, onChange, bucket = process.env.NEXT_PUBLIC_SUPABASE_PRODUCT_IMAGES_BUCKET || 'product-images' }: Props) {
  const [urlInput, setUrlInput] = useState(value);
  const [sourceBlob, setSourceBlob] = useState<Blob | null>(null);
  const [sourcePreview, setSourcePreview] = useState('');
  const [processedBlob, setProcessedBlob] = useState<Blob | null>(null);
  const [processedPreview, setProcessedPreview] = useState('');
  const [busy, setBusy] = useState<'loading-url' | 'processing' | 'uploading-original' | 'uploading-processed' | null>(null);
  const [message, setMessage] = useState('');
  const [uploaded, setUploaded] = useState(false);

  useEffect(() => setUrlInput(value), [value]);
  useEffect(() => () => {
    if (sourcePreview.startsWith('blob:')) URL.revokeObjectURL(sourcePreview);
  }, [sourcePreview]);
  useEffect(() => () => {
    if (processedPreview.startsWith('blob:')) URL.revokeObjectURL(processedPreview);
  }, [processedPreview]);

  const setSource = (blob: Blob) => {
    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/avif'];
    if (!allowedTypes.includes(blob.type)) {
      setMessage('Please choose a PNG, JPG, WebP or AVIF image.');
      return;
    }
    if (blob.size > 10 * 1024 * 1024) {
      setMessage('Images must be 10 MB or smaller.');
      return;
    }
    if (sourcePreview.startsWith('blob:')) URL.revokeObjectURL(sourcePreview);
    if (processedPreview.startsWith('blob:')) URL.revokeObjectURL(processedPreview);
    setSourceBlob(blob);
    setSourcePreview(objectUrl(blob));
    setProcessedBlob(null);
    setProcessedPreview('');
    setUploaded(false);
    setMessage('Original image ready. You can remove its background now.');
  };

  const loadUrl = async () => {
    const url = urlInput.trim();
    if (!url) return setMessage('Paste an image URL first.');
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return setMessage('Use a public HTTP or HTTPS image URL.');
      }
    } catch {
      return setMessage('Enter a valid HTTP or HTTPS image URL.');
    }
    try {
      setBusy('loading-url');
      setMessage('Loading image URL…');
      const response = await fetch(url, { mode: 'cors' });
      if (!response.ok) throw new Error(`The image server returned ${response.status}.`);
      const blob = await response.blob();
      if (!blob.type.startsWith('image/')) throw new Error('That URL did not return an image.');
      setSource(blob);
    } catch (error: any) {
      setMessage(`${error?.message || 'Could not load that image URL.'} Some image hosts block browser access. Download the image and use the file upload instead.`);
    } finally {
      setBusy(null);
    }
  };

  const process = async () => {
    if (!sourceBlob || !sourcePreview) return setMessage('Load an image URL or upload an image first.');
    try {
      setBusy('processing');
      setMessage('Loading the AI model if this is the first use, then removing the background…');
      const transparent = await createTransparentForeground(sourcePreview);
      const withGlow = await addSilhouetteGlow(transparent);
      if (processedPreview.startsWith('blob:')) URL.revokeObjectURL(processedPreview);
      setProcessedBlob(withGlow);
      setProcessedPreview(objectUrl(withGlow));
      setMessage('Background removed. Review the original and processed images before approving.');
    } catch (error: any) {
      setMessage(error?.message || 'Image processing failed. Try another image or a more recent browser.');
    } finally {
      setBusy(null);
    }
  };

  const uploadChoice = async (blob: Blob, processed: boolean) => {
    try {
      setBusy(processed ? 'uploading-processed' : 'uploading-original');
      setMessage('Uploading the approved image to Supabase Storage…');
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) throw new Error('Your admin session has expired. Log in again.');
      const userId = sessionData.session.user.id;
      const extension = processed ? 'png' : (blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : blob.type === 'image/avif' ? 'avif' : 'jpg');
      const path = `products/${userId}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from(bucket).upload(path, blob, {
        contentType: processed ? 'image/png' : (blob.type || 'image/jpeg'),
        cacheControl: '3600',
        upsert: false,
      });
      if (uploadError) {
        if (/bucket not found/i.test(uploadError.message)) {
          throw new Error(`The “${bucket}” Storage bucket does not exist yet. Run the supplied product image Storage setup SQL first.`);
        }
        throw uploadError;
      }
      const { data } = supabase.storage.from(bucket).getPublicUrl(path);
      if (!data.publicUrl) throw new Error('Upload completed, but Supabase did not return a public URL. Check that the bucket is public.');
      onChange(data.publicUrl);
      setUrlInput(data.publicUrl);
      setUploaded(true);
      setMessage(processed ? 'Processed image uploaded. Save the product to store this URL in its image record.' : 'Original image uploaded. Save the product to store this URL in its image record.');
    } catch (error: any) {
      setMessage(error?.message || 'Image upload failed. Check the Storage bucket and admin upload policy.');
    } finally {
      setBusy(null);
    }
  };

  const processing = busy !== null;
  const button = 'border border-white/40 px-3 py-2 text-xs disabled:opacity-40';
  const preview = value || '';

  return (
    <div className="mt-3 border border-white/15 p-3 space-y-3">
      <label className="block text-xs text-white/60">Paste product image URL</label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input className="w-full min-w-0 bg-black border border-white/25 px-3 py-2 text-sm" value={urlInput}
          onChange={e => { setUrlInput(e.target.value); setUploaded(false); }} placeholder="https://…" />
        <button type="button" className={button} disabled={processing} onClick={loadUrl}>Load URL</button>
      </div>
      <label className="block text-xs text-white/60">Or upload from your computer</label>
      <input type="file" accept="image/png,image/jpeg,image/webp,image/avif" disabled={processing}
        className="block w-full text-xs text-white/70 file:mr-3 file:border-0 file:bg-white file:px-3 file:py-2 file:text-black"
        onChange={e => { const file = e.target.files?.[0]; if (file) setSource(file); e.currentTarget.value = ''; }} />
      <p className="text-[11px] text-white/40">Maximum 10 MB per image. Use “Add an image” below to add more product photos. AI processing runs in this browser. Large photos are resized to a maximum 1280px for processing to reduce memory use; your original upload remains unchanged. The first use downloads the model (about 219 MB), which is cached for later use.</p>

      {!sourcePreview && value && <div className="border border-white/10 p-2">
        <p className="text-[11px] tracking-widest text-white/60 mb-2">CURRENTLY SAVED IMAGE</p>
        <img src={value} alt="Currently saved product image" className="max-h-40 max-w-full object-contain" />
      </div>}

      {sourcePreview && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <p className="text-[11px] tracking-widest text-white/60 mb-2">ORIGINAL</p>
          <div className="aspect-[4/5] bg-white/5 border border-white/10 grid place-items-center p-2">
            <img src={sourcePreview} alt="Original product" className="max-h-full max-w-full object-contain" />
          </div>
        </div>
        <div>
          <p className="text-[11px] tracking-widest text-white/60 mb-2">PROCESSED PREVIEW</p>
          <div className="aspect-[4/5] border border-white/10 grid place-items-center p-2"
            style={{ background: 'linear-gradient(45deg,#222 25%,transparent 25%),linear-gradient(-45deg,#222 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#222 75%),linear-gradient(-45deg,transparent 75%,#222 75%)', backgroundSize: '20px 20px', backgroundPosition: '0 0,0 10px,10px -10px,-10px 0' }}>
            {processedPreview ? <img src={processedPreview} alt="Background removed with subtle white glow" className="max-h-full max-w-full object-contain" />
              : <span className="text-white/35 text-xs">Process the image to preview the result</span>}
          </div>
        </div>
      </div>}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="bg-white text-black px-4 py-2 text-xs font-display tracking-widest" disabled={!sourceBlob || processing} onClick={process}>
          {busy === 'processing' ? 'Processing…' : 'Remove Background Automatically'}
        </button>
        {sourceBlob && <button type="button" className={button} disabled={processing} onClick={() => uploadChoice(sourceBlob, false)}>
          {busy === 'uploading-original' ? 'Uploading…' : 'Keep Original & Upload'}
        </button>}
        {processedBlob && <button type="button" className={button} disabled={processing} onClick={() => uploadChoice(processedBlob, true)}>
          {busy === 'uploading-processed' ? 'Uploading…' : 'Approve Processed & Upload'}
        </button>}
      </div>
      {message && <p role="status" className="text-xs text-white/70 break-words">{message}</p>}
      {uploaded && preview && <p className="text-[11px] text-white/40 break-all">Approved image URL: {preview}</p>}
    </div>
  );
}
