package com.pixelr.camera;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class LensesTest {
    @Test public void countsFromTheMainLens() {
        assertEquals(1f, Lenses.ratio(6.8f, 12.2f, 6.8f, 12.2f), .001f);
        assertEquals(3.05f, Lenses.ratio(9.0f, 5.3f, 6.8f, 12.2f), .02f); // a small telephoto sensor
        assertEquals(0f, Lenses.ratio(0, 5, 6.8f, 12.2f), 0);
        assertEquals(0f, Lenses.ratio(9, 5, Float.NaN, 12.2f), 0);
    }

    @Test public void usesASeparateTelephoto() {
        assertEquals(1, Lenses.telephoto(new float[] {.6f, 3f}, new float[] {}));
        assertEquals(2, Lenses.telephoto(new float[] {.6f, 5f, 3f}, new float[] {.6f, 1f}));
    }

    @Test public void leavesPhonesThatSwitchByThemselvesAlone() {
        assertEquals(-1, Lenses.telephoto(new float[] {.6f, 3f}, new float[] {.6f, 1f, 3f}));
    }

    @Test public void ignoresOtherExtraCameras() {
        assertEquals(-1, Lenses.telephoto(new float[] {.6f, 1.1f, 0f, 40f}, new float[] {}));
        assertEquals(-1, Lenses.telephoto(new float[] {}, new float[] {}));
    }
}
