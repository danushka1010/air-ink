// Local MediaPipe 0.10.21. Frames and landmark inference stay in the page.
const modelAssetPath = new URL("./vendor/face_landmarker.task", import.meta.url).href;
const wasmRoot = new URL("./vendor/wasm", import.meta.url).href;

// MediaPipe's wasm loaders briefly use global ModuleFactory/Module slots.
let nextInit = Promise.resolve();
function runInit(init) {
  const pending = nextInit.then(init);
  nextInit = pending.catch(() => {});
  return pending;
}

function packedEdges(connections) {
  return Object.freeze(connections.map(({start, end}) => Object.freeze([start, end])));
}

function faceOf(result) {
  const landmarks = result?.faceLandmarks?.[0];
  // The whole tessellation uses points 0…467. Later iris points are optional.
  return landmarks?.length >= 468 ? landmarks : null;
}

/**
 * Prepare the still-photo detector. Use await prepareLive() before live().
 * Both detection methods return normalized landmarks or null synchronously.
 * CPU is the compatibility default; GPU for video can be requested explicitly.
 */
export async function createVision({liveDelegate = "CPU"} = {}) {
  const {FilesetResolver, FaceLandmarker} = await import("./vendor/vision_bundle.mjs");
  const fileset = await FilesetResolver.forVisionTasks(wasmRoot);
  const response = await fetch(modelAssetPath);
  if (!response.ok) throw new Error(`Не удалось загрузить модель лица (HTTP ${response.status}).`);
  const modelAssetBuffer = new Uint8Array(await response.arrayBuffer());

  const detectWith = (runningMode, delegate = "CPU") => runInit(() =>
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: {modelAssetBuffer, delegate},
      runningMode,
      numFaces: 1,
      minFaceDetectionConfidence: 0.5,
      minFacePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
      outputFaceBlendshapes: false,
      outputFacialTransformationMatrixes: false,
    })
  );

  const photoDetector = await detectWith("IMAGE");
  let liveDetector = null, liveInit = null, lastStamp = -1, closed = false;
  const edges = packedEdges(FaceLandmarker.FACE_LANDMARKS_TESSELATION);
  const oval = packedEdges(FaceLandmarker.FACE_LANDMARKS_FACE_OVAL);
  // The SDK publishes each triangle as the ordered cycle A→B, B→C, C→A.
  const triangles = Object.freeze(Array.from({length: edges.length / 3}, (_, i) =>
    Object.freeze([edges[3 * i][0], edges[3 * i][1], edges[3 * i + 1][1]])));
  const ovalIndices = Object.freeze(oval.map(([start]) => start));

  return Object.freeze({
    edges, oval, triangles, ovalIndices,
    prepareLive() {
      if (closed) return Promise.reject(new Error("Детектор лица уже закрыт."));
      if (liveDetector) return Promise.resolve();
      if (!liveInit) {
        const start = async () => {
          if (liveDelegate === "GPU") {
            try { return await detectWith("VIDEO", "GPU"); }
            catch (error) { if (closed) throw error; }
          }
          return detectWith("VIDEO");
        };
        liveInit = start().then(detector => {
          if (closed) {
            detector.close();
            throw new Error("Детектор лица уже закрыт.");
          }
          liveDetector = detector;
        }).finally(() => {liveInit = null;});
      }
      return liveInit;
    },
    photo(input) {
      return !closed && input ? faceOf(photoDetector.detect(input)) : null;
    },
    live(input, timestamp = performance.now()) {
      if (closed || !liveDetector || !input) return null;
      // Browser frame callbacks may supply duplicate or restarted video timestamps.
      const ms = Number.isFinite(timestamp) ? timestamp : performance.now();
      const monotonic = Math.max(0, ms, lastStamp + 1);
      lastStamp = monotonic;
      return faceOf(liveDetector.detectForVideo(input, monotonic));
    },
    close() {
      if (closed) return;
      closed = true;
      try { photoDetector.close(); }
      finally {
        liveDetector?.close();
        liveDetector = null;
      }
    },
  });
}
