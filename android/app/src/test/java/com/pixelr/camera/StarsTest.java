package com.pixelr.camera;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.Random;

import org.junit.Test;

/** A made-up night sky that turns around a pole, photographed through a wide lens. */
public class StarsTest {
    static final int W = 540, H = 720;
    static final double F = 541, SKY = 7.292e-5; // the Earth's turn, in radians a second

    static class Sky {
        final double[][] star; final double[] light; final double[] pole; final int[][] hot; double noise = 250, knock;
        Sky(int seed, int stars, int hots, double px, double py) {
            Random r = new Random(seed); star = new double[stars][]; light = new double[stars]; hot = new int[hots][];
            for (int i = 0; i < stars; i++) { star[i] = ray(r.nextDouble() * W * 1.4 - W * .2, r.nextDouble() * H * 1.4 - H * .2); light[i] = 900 * Math.pow(1 - r.nextDouble() * .97, -1); }
            for (int i = 0; i < hots; i++) hot[i] = new int[] {10 + r.nextInt(W - 20), 10 + r.nextInt(H - 20), 6000 + r.nextInt(20000)};
            pole = ray(px, py);
        }
        static double[] ray(double x, double y) { double a = (x - W / 2.0) / F, b = (y - H / 2.0) / F, k = 1 / Math.sqrt(a * a + b * b + 1); return new double[] {a * k, b * k, k}; }
        double[] at(double[] v, double secs) {
            double a = secs * SKY, c = Math.cos(a), s = Math.sin(a), d = (v[0] * pole[0] + v[1] * pole[1] + v[2] * pole[2]) * (1 - c);
            double x = v[0] * c + (pole[1] * v[2] - pole[2] * v[1]) * s + pole[0] * d, y = v[1] * c + (pole[2] * v[0] - pole[0] * v[2]) * s + pole[1] * d, z = v[2] * c + (pole[0] * v[1] - pole[1] * v[0]) * s + pole[2] * d;
            double kx = x * Math.cos(knock) + z * Math.sin(knock), kz = z * Math.cos(knock) - x * Math.sin(knock); // the phone itself turned
            return new double[] {F * kx / kz + W / 2.0, F * y / kz + H / 2.0};
        }
        int[] shot(double secs, int seed, boolean cloud) {
            Random r = new Random(seed); double[] p = new double[W * H];
            for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) p[y * W + x] = 2600 + 1500.0 * y / H + noise * r.nextGaussian();
            if (!cloud) for (int i = 0; i < star.length; i++) { double[] q = at(star[i], secs); for (int y = (int) q[1] - 4; y <= q[1] + 5; y++) for (int x = (int) q[0] - 4; x <= q[0] + 5; x++) if (x >= 0 && y >= 0 && x < W && y < H) p[y * W + x] += light[i] * Math.exp(-((x - q[0]) * (x - q[0]) + (y - q[1]) * (y - q[1])) / 1.6); }
            for (int[] q : hot) p[q[1] * W + q[0]] += q[2];
            // the lit roof of a house, with an uneven edge
            for (int y = H - 60; y < H; y++) for (int x = 0; x < W; x++) if (y > H - 40 + 12 * Math.sin(x * .3)) p[y * W + x] = 20000 + noise * r.nextGaussian();
            int[] out = new int[W * H]; for (int i = 0; i < out.length; i++) out[i] = (int) Math.max(0, Math.min(65535, Math.rint(p[i] / 257) * 257)); return out;
        }
    }

    /** How far off the lined up stars are, on average, in pixels. */
    static double error(Sky sky, float[] m, double secs) {
        double sum = 0; int n = 0;
        for (double[] s : sky.star) { double was = sky.knock; double[] b = sky.at(s, secs); sky.knock = 0; double[] a = sky.at(s, 0); sky.knock = was; if (a[0] < 0 || a[1] < 0 || a[0] > W || a[1] > H) continue;
            double x = a[0] / W, y = a[1] / H, z = m[6] * x + m[7] * y + m[8]; sum += Math.hypot((m[0] * x + m[1] * y + m[2]) / z * W - b[0], (m[3] * x + m[4] * y + m[5]) / z * H - b[1]); n++; }
        return sum / n;
    }

    private static void follows(int seed, int stars, int hots, double px, double py, float focal, double most) {
        Sky sky = new Sky(seed, stars, hots, px, py); Stars s = new Stars(W, H, focal); double worst = 0; int lost = 0;
        for (int k = 0; k <= 50; k++) { float[] m = s.follow(Stars.find(sky.shot(k * 6, 100 + k, false), W, H)); if (m == null) { lost++; continue; } worst = Math.max(worst, error(sky, m, k * 6)); }
        System.out.printf("seed %d: worst %.2f px off, %d stars at the end, %d of %d hot pixels%n", seed, worst, s.matched, s.hot.size(), hots);
        assertTrue("lost " + lost, lost <= 1); // telling stars from many hot pixels can cost one picture
        assertTrue("off by " + worst, worst < most); 
        int real = 0; for (Stars.Dot d : s.hot) { boolean known = d.y > H - 62; for (int[] q : sky.hot) if (Math.hypot(q[0] - d.x, q[1] - d.y) < 1) { known = true; real++; break; } assertTrue("took a star for a hot pixel", known); } // the roof stays put too
        assertTrue("only " + real + " hot", real >= hots * .7);
    }

    @Test public void followsTheSkyForFiveMinutes() { follows(1, 220, 0, 3000, -200, 541, .5); }
    @Test public void followsAroundThePole() { follows(2, 220, 0, 200, 250, 541, .5); }
    @Test public void isNotFooledByHotPixels() { follows(3, 160, 40, 2500, 900, 541, .8); }
    @Test public void copesWithARoughlyKnownLens() { follows(4, 200, 10, -2600, 300, 580, .6); }
    @Test public void needsOnlySomeStars() { follows(5, 60, 5, 2800, 300, 541, .8); }

    @Test public void skipsCloudsAndCarriesOn() {
        Sky sky = new Sky(6, 200, 8, 3000, 0); Stars s = new Stars(W, H, 541); int[] skipped = new int[1];
        for (int k = 0; k <= 30; k++) { boolean cloud = k > 9 && k < 14; float[] m = s.follow(Stars.find(sky.shot(k * 6, k, cloud), W, H)); if (cloud) { assertNull(m); skipped[0]++; } else { assertNotNull("at " + k, m); assertTrue(error(sky, m, k * 6) < .6); } }
        assertEquals(4, skipped[0]);
    }

    @Test public void findsItsWayAfterAKnock() {
        Sky sky = new Sky(7, 200, 0, 3000, 0); Stars s = new Stars(W, H, 541);
        for (int k = 0; k <= 12; k++) { if (k == 6) sky.knock = 22 / F; float[] m = s.follow(Stars.find(sky.shot(k * 6, k, false), W, H)); assertNotNull("at " + k, m); }
        assertTrue(s.matched > 20);
    }

    @Test public void makesNothingOfADarkRoom() {
        Sky sky = new Sky(8, 0, 0, 0, 0); Stars s = new Stars(W, H, 541);
        for (int k = 0; k < 5; k++) assertNull(s.follow(Stars.find(sky.shot(k * 6, k, false), W, H)));
        // only hot pixels: they stay put, so the picture must stay put too
        sky = new Sky(9, 0, 30, 0, 0); s = new Stars(W, H, 541);
        for (int k = 0; k < 8; k++) { float[] m = s.follow(Stars.find(sky.shot(k * 6, k, false), W, H)); assertNotNull(m); assertEquals(0, Math.hypot(m[2], m[5]) * W, .3); }
        assertEquals(0, s.hot.size());
    }

    @Test public void goesThereAndBack() {
        float[] m = {1.01f, .02f, -.03f, -.01f, .99f, .04f, .001f, -.002f, 1}, p = Stars.home(m, .3f, .7f); float z = m[6] * p[0] + m[7] * p[1] + m[8];
        assertEquals(.3f, (m[0] * p[0] + m[1] * p[1] + m[2]) / z, 1e-5); assertEquals(.7f, (m[3] * p[0] + m[4] * p[1] + m[5]) / z, 1e-5);
    }
}
