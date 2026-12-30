import * as ort from "onnxruntime-web/wasm";
import { Capacitor, registerPlugin } from "@capacitor/core";

const NativeEmotionDetector = registerPlugin("EmotionDetector");

const EMOTIONS = [
  "angry",
  "disgust",
  "fear",
  "happy",
  "neutral",
  "sad",
  "surprise",
];

const MODEL_INPUT_SIZE = 260;
const IMAGENET_MEAN = [0.485, 0.456, 0.406];
const IMAGENET_STD = [0.229, 0.224, 0.225];

let sessionPromise = null;
let nativeReadyPromise = null;

export function isAndroidNativeRuntime() {
  return (
    typeof Capacitor !== "undefined" &&
    typeof Capacitor.isNativePlatform === "function" &&
    Capacitor.isNativePlatform() &&
    typeof Capacitor.getPlatform === "function" &&
    Capacitor.getPlatform() === "android"
  );
}

function preloadNativeEmotionModel() {
  if (!nativeReadyPromise) {
    nativeReadyPromise = NativeEmotionDetector.preload().catch((err) => {
      nativeReadyPromise = null;
      throw err;
    });
  }
  return nativeReadyPromise;
}

async function initSession() {
  const base = process.env.PUBLIC_URL || "";
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;

  const [wasmRes, modelRes] = await Promise.all([
    fetch(`${base}/ort/ort-wasm-simd-threaded.wasm`),
    fetch(`${base}/models/enet_b2_7.onnx`),
  ]);

  if (!wasmRes.ok) {
    throw new Error(`WASM load failed (${wasmRes.status})`);
  }
  if (!modelRes.ok) {
    throw new Error(`Model load failed (${modelRes.status})`);
  }

  const [wasmBuffer, modelBuffer] = await Promise.all([
    wasmRes.arrayBuffer(),
    modelRes.arrayBuffer(),
  ]);

  ort.env.wasm.wasmBinary = new Uint8Array(wasmBuffer);
  return ort.InferenceSession.create(new Uint8Array(modelBuffer), {
    executionProviders: ["wasm"],
  });
}

function getSession() {
  if (!sessionPromise) {
    sessionPromise = initSession().catch((err) => {
      sessionPromise = null;
      throw err;
    });
  }
  return sessionPromise;
}

export async function preloadEmotionModel() {
  if (isAndroidNativeRuntime()) {
    try {
      await preloadNativeEmotionModel();
      return { engine: "android-java" };
    } catch (err) {
      console.warn("Native Android ONNX preload failed, falling back to WASM:", err);
    }
  }
  return getSession();
}

function canvasToTensor(sourceCanvas, flipped = false) {
  const offscreen = document.createElement("canvas");
  offscreen.width = MODEL_INPUT_SIZE;
  offscreen.height = MODEL_INPUT_SIZE;
  const ctx = offscreen.getContext("2d", { willReadFrequently: true });

  if (flipped) {
    ctx.translate(MODEL_INPUT_SIZE, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(sourceCanvas, 0, 0, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE);

  const { data } = ctx.getImageData(0, 0, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE);
  const pixelCount = MODEL_INPUT_SIZE * MODEL_INPUT_SIZE;
  const floatData = new Float32Array(3 * pixelCount);

  for (let i = 0; i < pixelCount; i++) {
    const rgbaIdx = i * 4;
    const r = data[rgbaIdx] / 255.0;
    const g = data[rgbaIdx + 1] / 255.0;
    const b = data[rgbaIdx + 2] / 255.0;

    floatData[i] = (r - IMAGENET_MEAN[0]) / IMAGENET_STD[0];
    floatData[pixelCount + i] = (g - IMAGENET_MEAN[1]) / IMAGENET_STD[1];
    floatData[2 * pixelCount + i] = (b - IMAGENET_MEAN[2]) / IMAGENET_STD[2];
  }

  return new ort.Tensor("float32", floatData, [
    1,
    3,
    MODEL_INPUT_SIZE,
    MODEL_INPUT_SIZE,
  ]);
}

function softmax(logits) {
  let max = -Infinity;
  for (let i = 0; i < logits.length; i++) {
    if (logits[i] > max) max = logits[i];
  }
  const exps = new Float32Array(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) {
    const e = Math.exp(logits[i] - max);
    exps[i] = e;
    sum += e;
  }
  for (let i = 0; i < exps.length; i++) {
    exps[i] /= sum || 1;
  }
  return exps;
}

export async function predictCanvas(sourceCanvas) {
  if (isAndroidNativeRuntime()) {
    try {
      await preloadNativeEmotionModel();
      const imageBase64 = sourceCanvas.toDataURL("image/jpeg", 0.92);
      return await NativeEmotionDetector.predictFrame({ imageBase64 });
    } catch (err) {
      console.warn("Native Android predictFrame failed, falling back to WASM:", err);
    }
  }

  const session = await getSession();
  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];

  const origTensor = canvasToTensor(sourceCanvas, false);
  const flipTensor = canvasToTensor(sourceCanvas, true);

  const origOut = await session.run({ [inputName]: origTensor });
  const flipOut = await session.run({ [inputName]: flipTensor });

  const origProbs = softmax(origOut[outputName].data);
  const flipProbs = softmax(flipOut[outputName].data);

  const allScores = {};
  let dominant = EMOTIONS[0];
  let bestScore = -1;

  for (let i = 0; i < EMOTIONS.length; i++) {
    const avg = (origProbs[i] + flipProbs[i]) / 2.0;
    const label = EMOTIONS[i];
    allScores[label] = Number(avg.toFixed(4));
    if (avg > bestScore) {
      bestScore = avg;
      dominant = label;
    }
  }

  return {
    emotion: dominant,
    confidence: Number(bestScore.toFixed(4)),
    all_scores: allScores,
  };
}

export async function analyzeFrames(canvases) {
  if (isAndroidNativeRuntime() && Array.isArray(canvases) && canvases.length > 0) {
    try {
      await preloadNativeEmotionModel();
      const frames = canvases.map((c) => c.toDataURL("image/jpeg", 0.92));
      return await NativeEmotionDetector.analyzeFrames({ frames });
    } catch (err) {
      console.warn("Native Android analyzeFrames failed, falling back to WASM:", err);
    }
  }

  const weightedScores = {};
  let totalWeight = 0;
  let validFrames = 0;

  for (const canvas of canvases) {
    try {
      const res = await predictCanvas(canvas);
      const weight = Math.max(res.confidence || 0, 0.1);
      for (const [emo, val] of Object.entries(res.all_scores)) {
        weightedScores[emo] = (weightedScores[emo] || 0) + val * weight;
      }
      totalWeight += weight;
      validFrames += 1;
    } catch {}
  }

  if (validFrames === 0 || totalWeight <= 0) {
    throw new Error("No emotions detected");
  }

  let scoreSum = 0;
  const avgScores = {};
  for (const [emo, sum] of Object.entries(weightedScores)) {
    const avg = sum / totalWeight;
    avgScores[emo] = avg;
    scoreSum += avg;
  }

  const sorted = Object.entries(avgScores).sort((a, b) => b[1] - a[1]);
  const norm = scoreSum > 0 ? scoreSum : 1;
  const dominant = sorted[0][0];
  const dominantConfidence = Number((sorted[0][1] / norm).toFixed(4));

  const breakdown = [];
  for (const [emo, val] of sorted) {
    const pct = Math.round((val / norm) * 100);
    if (pct < 5 && breakdown.length > 0) continue;
    breakdown.push({
      emotion: emo,
      percentage: Math.max(pct, 1),
      songs: [],
    });
  }

  return {
    breakdown,
    dominant,
    dominantConfidence,
    totalFrames: validFrames,
  };
}
