package com.emotify.app;

import static org.junit.Assert.*;

import java.nio.FloatBuffer;
import java.util.Arrays;
import org.junit.Test;

public class EmotionMathTest {

    @Test
    public void softmaxNormalizesToOne() {
        float[] probs = EmotionMath.softmax(new float[] { 1.0f, 3.0f, 1.0f });
        float sum = probs[0] + probs[1] + probs[2];
        assertEquals(1.0f, sum, 1e-4f);
        assertTrue(probs[1] > probs[0]);
    }

    @Test
    public void pixelsToNchwNormalizesChannelsInExpectedOrder() {
        int whitePixel = 0xFFFFFFFF;
        FloatBuffer buf = EmotionMath.pixelsToNchwFloatBuffer(new int[] { whitePixel }, 1);
        assertEquals(3, buf.remaining());
        assertEquals((1.0f - 0.485f) / 0.229f, buf.get(0), 1e-4f);
        assertEquals((1.0f - 0.456f) / 0.224f, buf.get(1), 1e-4f);
        assertEquals((1.0f - 0.406f) / 0.225f, buf.get(2), 1e-4f);
    }

    @Test
    public void aggregateFrameScoresProducesWeightedBreakdown() {
        float[] happyStrong = new float[] { 0.05f, 0.01f, 0.02f, 0.80f, 0.10f, 0.01f, 0.01f };
        float[] happyModerate = new float[] { 0.05f, 0.01f, 0.02f, 0.70f, 0.20f, 0.01f, 0.01f };

        EmotionMath.FrameAggregation agg = EmotionMath.aggregateFrameScores(
            Arrays.asList(happyStrong, happyModerate)
        );

        assertEquals("happy", agg.dominant);
        assertEquals(2, agg.totalFrames);
        assertFalse(agg.breakdown.isEmpty());
        assertEquals("happy", agg.breakdown.get(0).emotion);
        assertTrue(agg.breakdown.get(0).percentage > 60);
    }
}
