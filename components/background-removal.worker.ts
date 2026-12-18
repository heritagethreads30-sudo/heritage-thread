/// <reference lib="webworker" />

type TransformersModule = {
  env: {
    allowLocalModels: boolean;
    useBrowserCache: boolean;
  };
  pipeline: (
    task: string,
    model: string,
    options: Record<string, string>
  ) => Promise<any>;
};

type RequestMessage = {
  id: number;
  image: Blob;
};

type ResponseMessage =
  | { id: number; ok: true; image: Blob }
  | { id: number; ok: false; error: string };

let transformersPromise: Promise<TransformersModule> | null = null;
let modelPromise: Promise<any> | null = null;

async function getTransformers(): Promise<TransformersModule> {
  if (!transformersPromise) {
    transformersPromise = (async () => {
      // Load Transformers.js at runtime, outside Next.js's build bundle.
      const importModule = new Function(
        'url',
        'return import(url)'
      ) as (url: string) => Promise<TransformersModule>;

      const transformers = await importModule(
        'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1'
      );

      transformers.env.allowLocalModels = false;
      transformers.env.useBrowserCache = true;

      return transformers;
    })().catch(error => {
      transformersPromise = null;
      throw error;
    });
  }

  return transformersPromise;
}

async function createModel(device: 'webgpu' | 'wasm') {
  const transformers = await getTransformers();

  return transformers.pipeline(
    'background-removal',
    'onnx-community/BEN2-ONNX',
    {
      device,
      dtype: 'fp16',
    }
  );
}

async function getModel() {
  if (!modelPromise) {
    modelPromise = (async () => {
      try {
        return await createModel('webgpu');
      } catch {
        return await createModel('wasm');
      }
    })().catch(error => {
      modelPromise = null;
      throw error;
    });
  }

  return modelPromise;
}

self.addEventListener(
  'message',
  async (event: MessageEvent<RequestMessage>) => {
    const { id, image } = event.data;
    let imageUrl: string | undefined;

    try {
      imageUrl = URL.createObjectURL(image);

      let model = await getModel();
      let result: any;

      try {
        result = await model([imageUrl]);
      } catch {
        // Retry using WASM if WebGPU fails during inference.
        modelPromise = createModel('wasm');
        model = await modelPromise;
        result = await model([imageUrl]);
      }

      const cutout = Array.isArray(result) ? result[0] : result;

      if (!cutout || typeof cutout.toCanvas !== 'function') {
        throw new Error(
          'The AI model did not return a transparent cutout.'
        );
      }

      const canvas = cutout.toCanvas() as
        | OffscreenCanvas
        | HTMLCanvasElement;

      if (!canvas.width || !canvas.height) {
        throw new Error('The AI model returned an empty image.');
      }

      let outputBlob: Blob;

      if (
        'convertToBlob' in canvas &&
        typeof canvas.convertToBlob === 'function'
      ) {
        outputBlob = await canvas.convertToBlob({
          type: 'image/png',
        });
      } else {
        outputBlob = await new Promise<Blob>((resolve, reject) => {
          (canvas as HTMLCanvasElement).toBlob(blob => {
            if (blob) {
              resolve(blob);
            } else {
              reject(
                new Error('Could not create the processed PNG.')
              );
            }
          }, 'image/png');
        });
      }

      const response: ResponseMessage = {
        id,
        ok: true,
        image: outputBlob,
      };

      self.postMessage(response);
    } catch (error: any) {
      const response: ResponseMessage = {
        id,
        ok: false,
        error:
          error?.message || 'Image processing failed. Please try again.',
      };

      self.postMessage(response);
    } finally {
      if (imageUrl) {
        URL.revokeObjectURL(imageUrl);
      }
    }
  }
);

export {};