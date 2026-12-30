package com.emotify.app;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OnnxValue;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtException;
import ai.onnxruntime.OrtSession;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.FloatBuffer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;

/**
 * Native Android Java emotion recognition engine backed by onnxruntime-android.
 * Runs enet_b2_7.onnx off the WebView thread with horizontal-flip test-time augmentation.
 */
@CapacitorPlugin(name = "EmotionDetector")
public class EmotionDetectorPlugin extends Plugin {

    private static final String MODEL_ASSET_PATH = "public/models/enet_b2_7.onnx";
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Object sessionLock = new Object();

    private OrtEnvironment ortEnvironment;
    private OrtSession ortSession;

    @PluginMethod
    public void preload(PluginCall call) {
        executor.execute(() -> {
            try {
                ensureSession();
                JSObject res = new JSObject();
                res.put("ready", true);
                res.put("engine", "android-java");
                call.resolve(res);
            } catch (Exception ex) {
                call.reject("Native ONNX model load failed: " + ex.getMessage(), ex);
            }
        });
    }

    @PluginMethod
    public void predictFrame(PluginCall call) {
        String imageBase64 = call.getString("imageBase64");
        if (imageBase64 == null || imageBase64.isEmpty()) {
            call.reject("imageBase64 is required");
            return;
        }
        executor.execute(() -> {
            try {
                ensureSession();
                float[] probs = runFrameTta(imageBase64);
                int domIdx = EmotionMath.dominantIndex(probs);

                JSObject allScores = new JSObject();
                for (int i = 0; i < EmotionMath.EMOTIONS.length; i++) {
                    allScores.put(EmotionMath.EMOTIONS[i], round4(probs[i]));
                }

                JSObject res = new JSObject();
                res.put("emotion", EmotionMath.EMOTIONS[domIdx]);
                res.put("confidence", round4(probs[domIdx]));
                res.put("all_scores", allScores);
                call.resolve(res);
            } catch (Exception ex) {
                call.reject("Native prediction failed: " + ex.getMessage(), ex);
            }
        });
    }

    @PluginMethod
    public void analyzeFrames(PluginCall call) {
        JSArray framesArray = call.getArray("frames");
        if (framesArray == null || framesArray.length() == 0) {
            call.reject("frames array is required");
            return;
        }

        List<String> base64Frames = new ArrayList<>();
        try {
            for (int i = 0; i < framesArray.length(); i++) {
                String frame = framesArray.getString(i);
                if (frame != null && !frame.isEmpty()) {
                    base64Frames.add(frame);
                }
            }
        } catch (JSONException ex) {
            call.reject("Invalid frames array", ex);
            return;
        }

        if (base64Frames.isEmpty()) {
            call.reject("No valid frames provided");
            return;
        }

        executor.execute(() -> {
            try {
                ensureSession();
                List<float[]> frameProbs = new ArrayList<>();
                for (String frame : base64Frames) {
                    try {
                        frameProbs.add(runFrameTta(frame));
                    } catch (Exception ignored) {
                        // Skip individual corrupted frames if others succeed
                    }
                }

                EmotionMath.FrameAggregation agg = EmotionMath.aggregateFrameScores(frameProbs);

                JSArray breakdownJson = new JSArray();
                for (EmotionMath.BreakdownEntry entry : agg.breakdown) {
                    JSObject item = new JSObject();
                    item.put("emotion", entry.emotion);
                    item.put("percentage", entry.percentage);
                    item.put("songs", new JSArray());
                    breakdownJson.put(item);
                }

                JSObject res = new JSObject();
                res.put("breakdown", breakdownJson);
                res.put("dominant", agg.dominant);
                res.put("dominantConfidence", agg.dominantConfidence);
                res.put("totalFrames", agg.totalFrames);
                res.put("engine", "android-java");
                call.resolve(res);
            } catch (Exception ex) {
                call.reject("Native frame analysis failed: " + ex.getMessage(), ex);
            }
        });
    }

    private void ensureSession() throws OrtException, IOException {
        synchronized (sessionLock) {
            if (ortSession != null && ortEnvironment != null) {
                return;
            }
            if (ortEnvironment == null) {
                ortEnvironment = OrtEnvironment.getEnvironment();
            }
            byte[] modelBytes = readAssetBytes(MODEL_ASSET_PATH);
            OrtSession.SessionOptions opts = new OrtSession.SessionOptions();
            opts.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);
            ortSession = ortEnvironment.createSession(modelBytes, opts);
        }
    }

    private byte[] readAssetBytes(String assetPath) throws IOException {
        try (
            InputStream in = getContext().getAssets().open(assetPath);
            ByteArrayOutputStream out = new ByteArrayOutputStream()
        ) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        }
    }

    private float[] runFrameTta(String imageBase64) throws OrtException {
        Bitmap origBitmap = decodeBitmap(imageBase64);
        if (origBitmap == null) {
            throw new IllegalArgumentException("Failed to decode image frame");
        }
        Bitmap scaled = Bitmap.createScaledBitmap(
            origBitmap,
            EmotionMath.MODEL_INPUT_SIZE,
            EmotionMath.MODEL_INPUT_SIZE,
            true
        );
        if (scaled != origBitmap) {
            origBitmap.recycle();
        }

        Matrix flipMatrix = new Matrix();
        flipMatrix.postScale(
            -1.0f,
            1.0f,
            EmotionMath.MODEL_INPUT_SIZE / 2.0f,
            EmotionMath.MODEL_INPUT_SIZE / 2.0f
        );
        Bitmap flipped = Bitmap.createBitmap(
            scaled,
            0,
            0,
            EmotionMath.MODEL_INPUT_SIZE,
            EmotionMath.MODEL_INPUT_SIZE,
            flipMatrix,
            true
        );

        try {
            float[] origProbs = EmotionMath.softmax(inferBitmap(scaled));
            float[] flipProbs = EmotionMath.softmax(inferBitmap(flipped));
            return EmotionMath.averageScores(origProbs, flipProbs);
        } finally {
            if (flipped != scaled) {
                flipped.recycle();
            }
            scaled.recycle();
        }
    }

    private float[] inferBitmap(Bitmap bitmap) throws OrtException {
        int size = EmotionMath.MODEL_INPUT_SIZE;
        int[] pixels = new int[size * size];
        bitmap.getPixels(pixels, 0, size, 0, 0, size, size);
        FloatBuffer inputBuffer = EmotionMath.pixelsToNchwFloatBuffer(pixels, size);

        long[] shape = new long[] { 1L, 3L, size, size };
        String inputName = ortSession.getInputNames().iterator().next();

        try (
            OnnxTensor inputTensor = OnnxTensor.createTensor(ortEnvironment, inputBuffer, shape);
            OrtSession.Result result = ortSession.run(Collections.singletonMap(inputName, inputTensor))
        ) {
            OnnxValue outputValue = result.get(0);
            Object raw = outputValue.getValue();
            if (raw instanceof float[][]) {
                return ((float[][]) raw)[0];
            }
            if (raw instanceof float[]) {
                return (float[]) raw;
            }
            throw new IllegalStateException("Unexpected ONNX output tensor type");
        }
    }

    private Bitmap decodeBitmap(String rawBase64) {
        String payload = rawBase64;
        int commaIdx = rawBase64.indexOf(',');
        if (commaIdx >= 0) {
            payload = rawBase64.substring(commaIdx + 1);
        }
        byte[] bytes = Base64.decode(payload, Base64.DEFAULT);
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.length, opts);
    }

    private double round4(float val) {
        return Math.round(val * 10000.0) / 10000.0;
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        executor.shutdownNow();
        synchronized (sessionLock) {
            if (ortSession != null) {
                try {
                    ortSession.close();
                } catch (OrtException ignored) {}
                ortSession = null;
            }
        }
    }
}
