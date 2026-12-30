package com.emotify.app;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Pure-Java preprocessing, softmax, and multi-frame score aggregation for enet_b2_7.onnx.
 */
public final class EmotionMath {

    public static final String[] EMOTIONS = {
        "angry",
        "disgust",
        "fear",
        "happy",
        "neutral",
        "sad",
        "surprise",
    };

    public static final int MODEL_INPUT_SIZE = 260;

    private static final float[] IMAGENET_MEAN = { 0.485f, 0.456f, 0.406f };
    private static final float[] IMAGENET_STD = { 0.229f, 0.224f, 0.225f };

    private EmotionMath() {}

    public static float[] softmax(float[] logits) {
        if (logits == null || logits.length == 0) {
            return new float[0];
        }
        float max = Float.NEGATIVE_INFINITY;
        for (float v : logits) {
            if (v > max) {
                max = v;
            }
        }
        float[] exps = new float[logits.length];
        double sum = 0.0;
        for (int i = 0; i < logits.length; i++) {
            double e = Math.exp(logits[i] - max);
            exps[i] = (float) e;
            sum += e;
        }
        float denom = sum > 0.0 ? (float) sum : 1.0f;
        for (int i = 0; i < exps.length; i++) {
            exps[i] /= denom;
        }
        return exps;
    }

    public static float[] averageScores(float[] a, float[] b) {
        int len = Math.min(a.length, b.length);
        float[] avg = new float[len];
        for (int i = 0; i < len; i++) {
            avg[i] = (a[i] + b[i]) / 2.0f;
        }
        return avg;
    }

    /**
     * Converts ARGB int pixels (row-major, size x size) into a direct NCHW FloatBuffer [1, 3, size, size]
     * normalized with ImageNet mean/std, matching emotionDetector.js preprocessing.
     */
    public static FloatBuffer pixelsToNchwFloatBuffer(int[] argbPixels, int size) {
        int pixelCount = size * size;
        if (argbPixels == null || argbPixels.length < pixelCount) {
            throw new IllegalArgumentException("Expected at least " + pixelCount + " pixels");
        }
        ByteBuffer byteBuffer = ByteBuffer.allocateDirect(3 * pixelCount * 4);
        byteBuffer.order(ByteOrder.nativeOrder());
        FloatBuffer buffer = byteBuffer.asFloatBuffer();

        float[] nchw = new float[3 * pixelCount];
        for (int i = 0; i < pixelCount; i++) {
            int pixel = argbPixels[i];
            float r = ((pixel >> 16) & 0xFF) / 255.0f;
            float g = ((pixel >> 8) & 0xFF) / 255.0f;
            float b = (pixel & 0xFF) / 255.0f;

            nchw[i] = (r - IMAGENET_MEAN[0]) / IMAGENET_STD[0];
            nchw[pixelCount + i] = (g - IMAGENET_MEAN[1]) / IMAGENET_STD[1];
            nchw[2 * pixelCount + i] = (b - IMAGENET_MEAN[2]) / IMAGENET_STD[2];
        }

        buffer.put(nchw);
        buffer.rewind();
        return buffer;
    }

    public static int dominantIndex(float[] probs) {
        int bestIdx = 0;
        float best = -1.0f;
        for (int i = 0; i < probs.length; i++) {
            if (probs[i] > best) {
                best = probs[i];
                bestIdx = i;
            }
        }
        return bestIdx;
    }

    public static final class BreakdownEntry {
        public final String emotion;
        public final int percentage;

        public BreakdownEntry(String emotion, int percentage) {
            this.emotion = emotion;
            this.percentage = percentage;
        }
    }

    public static final class FrameAggregation {
        public final String dominant;
        public final double dominantConfidence;
        public final int totalFrames;
        public final List<BreakdownEntry> breakdown;

        public FrameAggregation(
            String dominant,
            double dominantConfidence,
            int totalFrames,
            List<BreakdownEntry> breakdown
        ) {
            this.dominant = dominant;
            this.dominantConfidence = dominantConfidence;
            this.totalFrames = totalFrames;
            this.breakdown = Collections.unmodifiableList(breakdown);
        }
    }

    public static FrameAggregation aggregateFrameScores(List<float[]> frameProbsList) {
        if (frameProbsList == null || frameProbsList.isEmpty()) {
            throw new IllegalArgumentException("No emotions detected");
        }

        double[] weightedScores = new double[EMOTIONS.length];
        double totalWeight = 0.0;
        int validFrames = 0;

        for (float[] probs : frameProbsList) {
            if (probs == null || probs.length < EMOTIONS.length) continue;
            float maxScore = probs[dominantIndex(probs)];
            double weight = Math.max(maxScore, 0.1);
            for (int i = 0; i < EMOTIONS.length; i++) {
                weightedScores[i] += probs[i] * weight;
            }
            totalWeight += weight;
            validFrames++;
        }

        if (validFrames == 0 || totalWeight <= 0.0) {
            throw new IllegalArgumentException("No emotions detected");
        }

        double scoreSum = 0.0;
        double[] avgScores = new double[EMOTIONS.length];
        for (int i = 0; i < EMOTIONS.length; i++) {
            avgScores[i] = weightedScores[i] / totalWeight;
            scoreSum += avgScores[i];
        }

        List<Integer> order = new ArrayList<>(EMOTIONS.length);
        for (int i = 0; i < EMOTIONS.length; i++) {
            order.add(i);
        }
        order.sort((a, b) -> Double.compare(avgScores[b], avgScores[a]));

        double norm = scoreSum > 0.0 ? scoreSum : 1.0;
        int domIdx = order.get(0);
        String dominant = EMOTIONS[domIdx];
        double dominantConfidence = Math.round((avgScores[domIdx] / norm) * 10000.0) / 10000.0;

        List<BreakdownEntry> breakdown = new ArrayList<>();
        for (int idx : order) {
            int pct = (int) Math.round((avgScores[idx] / norm) * 100.0);
            if (pct < 5 && !breakdown.isEmpty()) continue;
            breakdown.add(new BreakdownEntry(EMOTIONS[idx], Math.max(pct, 1)));
        }

        return new FrameAggregation(dominant, dominantConfidence, validFrames, breakdown);
    }
}
