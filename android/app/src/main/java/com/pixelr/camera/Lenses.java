package com.pixelr.camera;

/** Which rear lens to use. Zoom is counted from the main lens, which is 1; a 3x telephoto is 3. No Android here, so it can be tested on its own. */
final class Lenses {
    private Lenses() { }

    /** How much closer a lens looks than the main one. Sizes are the diagonals of the two sensors. 0 when the phone doesn't say. */
    static float ratio(float focal, float size, float mainFocal, float mainSize) {
        if (!(focal > 0 && size > 0 && mainFocal > 0 && mainSize > 0)) return 0;
        return focal / size / (mainFocal / mainSize);
    }

    /**
     * The separate camera to open for closer shots, or -1. Many phones hand over to the telephoto by themselves as the main camera
     * zooms in (inside are the lenses it does that with), and that is always better. Of several, the first step up is used.
     */
    static int telephoto(float[] separate, float[] inside) {
        for (float r : inside) if (r >= 1.8f) return -1;
        int best = -1;
        for (int i = 0; i < separate.length; i++) if (separate[i] >= 1.8f && separate[i] <= 15 && (best < 0 || separate[i] < separate[best])) best = i;
        return best;
    }
}
