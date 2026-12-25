package com.pixelr.camera;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Random;

/**
 * Finds the stars in a dark picture and works out how the sky has turned since the first one, so long exposures can follow it.
 * The sky turns around the camera; it doesn't slide. So what is looked for is a rotation seen through the lens, which also gets the
 * corners right, where stars move faster. No Android here, so it can be tested on its own. Positions are in pixels of the picture given.
 */
final class Stars {
    /** One bright dot. */
    static final class Dot { final float x, y, light; Dot(float x, float y, float light) { this.x = x; this.y = y; this.light = light; } }

    private static final int BLOCK = 32, AREAS = 8, PER_AREA = 6, NEEDED = 6;
    private static final float NEAR = 12, FAR = 40;
    private static final int[] AROUND_X = {5, 4, 0, -4, -5, -4, 0, 4}, AROUND_Y = {0, 4, 5, 4, 0, -4, -5, -4};

    /** Small bright dots, brightest first, spread over the picture so one lit corner can't take all the places. light: 0 to 65535. */
    static List<Dot> find(int[] light, int w, int h) {
        int bw = (w + BLOCK - 1) / BLOCK, bh = (h + BLOCK - 1) / BLOCK; float[] base = new float[bw * bh], noise = new float[bw * bh]; int[] some = new int[BLOCK * BLOCK];
        for (int by = 0; by < bh; by++) for (int bx = 0; bx < bw; bx++) {
            int n = 0; for (int y = by * BLOCK; y < Math.min(h, (by + 1) * BLOCK); y += 2) for (int x = bx * BLOCK; x < Math.min(w, (bx + 1) * BLOCK); x++) some[n++] = light[y * w + x];
            Arrays.sort(some, 0, n); int mid = some[n / 2]; base[by * bw + bx] = mid;
            for (int i = 0; i < n; i++) some[i] = Math.abs(some[i] - mid);
            Arrays.sort(some, 0, n); noise[by * bw + bx] = Math.max(100, 1.48f * some[n / 2]); // at least half a step of an 8 bit picture
        }
        List<Dot> all = new ArrayList<>();
        for (int y = 5; y < h - 5; y++) for (int x = 5; x < w - 5; x++) {
            int at = y * w + x, v = light[at], b = y / BLOCK * bw + x / BLOCK; float peak = v - base[b];
            if (peak < 5 * noise[b] || light[at - 1] > v || light[at + 1] >= v || light[at - w] > v || light[at + w] >= v || light[at - w - 1] > v || light[at - w + 1] > v || light[at + w - 1] >= v || light[at + w + 1] >= v) continue;
            // a star is dark all around; the edge of a roof or a cloud isn't
            boolean dot = true;
            for (int k = 0; k < 8 && dot; k++) dot = light[at + AROUND_Y[k] * w + AROUND_X[k]] - base[b] < Math.max(peak * .4f, 4 * noise[b]);
            if (!dot) continue;
            float sum = 0, sx = 0, sy = 0;
            for (int dy = -2; dy <= 2; dy++) for (int dx = -2; dx <= 2; dx++) { float a = Math.max(0, light[at + dy * w + dx] - base[b] - noise[b]); sum += a; sx += a * dx; sy += a * dy; }
            if (sum > 0) all.add(new Dot(x + sx / sum, y + sy / sum, sum));
        }
        all.sort((a, b) -> Float.compare(b.light, a.light));
        int[] taken = new int[AREAS * AREAS]; List<Dot> out = new ArrayList<>();
        for (Dot d : all) { int a = Math.min(AREAS - 1, (int) (d.y * AREAS / h)) * AREAS + Math.min(AREAS - 1, (int) (d.x * AREAS / w)); if (taken[a]++ < PER_AREA) out.add(d); }
        return out;
    }

    /* ---------- following ---------- */
    private static final class Spot { float x, y; int seen, last; double[] turn; boolean hot; }

    private final int w, h;
    private double focal;
    private final double nominal;
    private List<Dot> first;
    private double[] turn = {1, 0, 0, 0, 1, 0, 0, 0, 1};
    private final List<Spot> spots = new ArrayList<>();
    /** Dots that stay put on the sensor while the sky moves: hot pixels. Only ever grows. */
    final List<Dot> hot = new ArrayList<>();
    private int round;
    /** How many stars the latest picture was matched with. */
    int matched;

    /** focal: the lens' focal length in pixels of this picture. Being some percent off is fine. */
    Stars(int w, int h, float focal) { this.w = w; this.h = h; this.focal = nominal = focal; }

    boolean started() { return first != null; }

    /**
     * Where the stars of the first picture are in this one: 9 numbers, row by row, that take (x, y, 1) of the first to this one's, counted
     * from 0 to 1 across the picture. Null if this one doesn't show enough of them, because of a cloud, say.
     */
    float[] follow(List<Dot> now) {
        matched = 0;
        if (first == null) { if (now.size() < NEEDED + 2) return null; first = now; matched = now.size(); watch(now); return shape(turn); }
        double[] t = match(now, NEAR); if (t == null) t = match(now, FAR); // farther after a knock
        if (t == null) return null;
        turn = t; watch(now); return shape(t);
    }

    private double[] match(List<Dot> now, float reach) {
        List<int[]> pairs = new ArrayList<>(); double[] p = new double[2]; int inView = 0;
        for (int i = 0; i < first.size(); i++) {
            Dot a = first.get(i); if (isHot(a)) continue; see(turn, a.x, a.y, focal, p);
            if (p[0] > 5 && p[1] > 5 && p[0] < w - 5 && p[1] < h - 5) inView++;
            for (int j = 0; j < now.size(); j++) { Dot b = now.get(j); if (Math.hypot(b.x - p[0], b.y - p[1]) < reach && !isHot(b)) pairs.add(new int[] {i, j}); }
        }
        if (pairs.size() < NEEDED) return null;
        // hot pixels and far lights stay where they are and would all agree that nothing moved, so what moves is trusted first
        Random dice = new Random(7); double[] best = null, moving = null; int top = 0, topMoving = 0; int[] n = new int[2];
        for (int k = 0; k < 500; k++) {
            double[] t = turn;
            if (k > 0) { int[] a = pairs.get(dice.nextInt(pairs.size())), b = pairs.get(dice.nextInt(pairs.size())); t = turnOf(first.get(a[0]), first.get(b[0]), now.get(a[1]), now.get(b[1])); if (t == null) continue; }
            count(t, pairs, now, n);
            if (n[0] > top) { top = n[0]; best = t; }
            if (n[1] > topMoving) { topMoving = n[1]; moving = t; }
        }
        if (topMoving >= NEEDED && topMoving >= .4 * top) best = moving;
        if (best == null || top < NEEDED) return null;
        double f = focal; List<int[]> good = null; double off = 0;
        for (int round = 0; round < 5; round++) {
            good = agreeing(best, f, pairs, now, round < 2 ? 1.5 : 1); if (good.size() < NEEDED) return null;
            double[] step = improve(best, f, good, now); best = times(small(step), best); f *= Math.exp(step[3]);
        }
        good = agreeing(best, f, pairs, now, 1); for (int[] g : good) { Dot a = first.get(g[0]), b = now.get(g[1]); see(best, a.x, a.y, f, p); off += Math.pow(b.x - p[0], 2) + Math.pow(b.y - p[1], 2); }
        if (good.size() < NEEDED || good.size() < .25 * Math.min(inView, now.size()) || Math.sqrt(off / good.size()) > .7) return null;
        focal = f; matched = good.size(); return best;
    }

    private boolean isHot(Dot d) { for (Dot q : hot) if (Math.abs(q.x - d.x) < .8f && Math.abs(q.y - d.y) < .8f) return true; return false; }

    private void count(double[] t, List<int[]> pairs, List<Dot> now, int[] n) {
        double[] p = new double[2]; n[0] = n[1] = 0; int last = -1;
        for (int[] q : pairs) { if (q[0] == last) continue; Dot a = first.get(q[0]), b = now.get(q[1]); see(t, a.x, a.y, focal, p);
            if (Math.abs(b.x - p[0]) < 1.5 && Math.abs(b.y - p[1]) < 1.5) { n[0]++; last = q[0]; if (Math.hypot(b.x - a.x, b.y - a.y) > 1) n[1]++; } }
    }

    private List<int[]> agreeing(double[] t, double f, List<int[]> pairs, List<Dot> now, double within) {
        List<int[]> out = new ArrayList<>(); double[] p = new double[2]; int last = -1;
        for (int[] q : pairs) { if (q[0] == last) continue; Dot a = first.get(q[0]), b = now.get(q[1]); see(t, a.x, a.y, f, p); if (Math.hypot(b.x - p[0], b.y - p[1]) < within) { out.add(q); last = q[0]; } }
        return out;
    }

    /** One least squares step: three small turns and the focal length, which is held near what the phone says it is. */
    private double[] improve(double[] t, double f, List<int[]> good, List<Dot> now) {
        double[][] m = new double[4][5]; double[] p = new double[2], q = new double[2], jx = new double[4], jy = new double[4]; double e = 1e-5;
        double[][] nudged = new double[3][]; for (int k = 0; k < 3; k++) { double[] s = new double[3]; s[k] = e; nudged[k] = times(small(s), t); }
        for (int[] g : good) { Dot a = first.get(g[0]), b = now.get(g[1]); see(t, a.x, a.y, f, p);
            for (int k = 0; k < 4; k++) { if (k < 3) see(nudged[k], a.x, a.y, f, q); else see(t, a.x, a.y, f * (1 + e), q); jx[k] = (q[0] - p[0]) / e; jy[k] = (q[1] - p[1]) / e; }
            for (int r = 0; r < 4; r++) { for (int c = 0; c < 4; c++) m[r][c] += jx[r] * jx[c] + jy[r] * jy[c]; m[r][4] += jx[r] * (b.x - p[0]) + jy[r] * (b.y - p[1]); } }
        double hold = .09 / (.05 * .05); m[3][3] += hold; m[3][4] += hold * Math.log(nominal / f); // .3 pixels against 5%
        for (int i = 0; i < 4; i++) { m[i][i] += 1e-9; int best = i; for (int r = i + 1; r < 4; r++) if (Math.abs(m[r][i]) > Math.abs(m[best][i])) best = r; double[] s = m[i]; m[i] = m[best]; m[best] = s;
            for (int r = 0; r < 4; r++) if (r != i) { double k = m[r][i] / m[i][i]; for (int c = i; c < 5; c++) m[r][c] -= k * m[i][c]; } }
        return new double[] {m[0][4] / m[0][0], m[1][4] / m[1][1], m[2][4] / m[2][2], m[3][4] / m[3][3]};
    }

    /** Remembers which dots stay put, and calls them hot once the sky has clearly moved past them. */
    private void watch(List<Dot> now) {
        double[] p = new double[2]; round++;
        for (Dot d : now) {
            Spot s = null; for (Spot o : spots) if (Math.abs(o.x - d.x) < .6f && Math.abs(o.y - d.y) < .6f) { s = o; break; }
            if (s == null) { if (spots.size() < 3000) { s = new Spot(); s.x = d.x; s.y = d.y; s.seen = 1; s.turn = turn; s.last = round; spots.add(s); } continue; }
            // another star passing over the same spot minutes later is no reason to call it hot
            if (round - s.last > 3 && !s.hot) { s.x = d.x; s.y = d.y; s.seen = 0; s.turn = turn; }
            if (s.last == round) continue; s.last = round;
            s.seen++; if (s.hot || s.seen < 3 || hot.size() >= 200) continue;
            see(times(turn, back(s.turn)), s.x, s.y, focal, p);
            if (Math.hypot(p[0] - s.x, p[1] - s.y) >= 1.6) { s.hot = true; hot.add(new Dot(s.x, s.y, d.light)); }
        }
    }

    /* ---------- rotations, as 9 numbers row by row ---------- */
    private void see(double[] t, double x, double y, double f, double[] out) {
        double a = (x - w / 2.0) / f, b = (y - h / 2.0) / f, z = t[6] * a + t[7] * b + t[8];
        out[0] = f * (t[0] * a + t[1] * b + t[2]) / z + w / 2.0; out[1] = f * (t[3] * a + t[4] * b + t[5]) / z + h / 2.0;
    }

    private double[] ray(Dot d) { double a = (d.x - w / 2.0) / focal, b = (d.y - h / 2.0) / focal, k = 1 / Math.sqrt(a * a + b * b + 1); return new double[] {a * k, b * k, k}; }
    private static double[] cross(double[] a, double[] b) { return new double[] {a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]}; }
    private static double[] unit(double[] a) { double k = 1 / Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); return new double[] {a[0] * k, a[1] * k, a[2] * k}; }

    /** The rotation that takes two stars to where they are now, or null if they are too close together or can't be the same two. */
    private double[] turnOf(Dot a, Dot b, Dot c, Dot d) {
        if (Math.hypot(a.x - b.x, a.y - b.y) < w / 6.0) return null;
        double[] p = ray(a), q = ray(b), r = ray(c), s = ray(d);
        if (Math.abs((p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) - (r[0] * s[0] + r[1] * s[1] + r[2] * s[2])) > 4 / focal) return null;
        double[] n = unit(cross(p, q)), m = unit(cross(r, s)), u = cross(n, p), v = cross(m, r), out = new double[9];
        for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) out[i * 3 + j] = r[i] * p[j] + v[i] * u[j] + m[i] * n[j];
        return out;
    }

    private static double[] small(double[] s) {
        double a = Math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]); if (a < 1e-15) return new double[] {1, 0, 0, 0, 1, 0, 0, 0, 1};
        double x = s[0] / a, y = s[1] / a, z = s[2] / a, c = Math.cos(a), n = Math.sin(a), k = 1 - c;
        return new double[] {c + x * x * k, x * y * k - z * n, x * z * k + y * n, y * x * k + z * n, c + y * y * k, y * z * k - x * n, z * x * k - y * n, z * y * k + x * n, c + z * z * k};
    }

    private static double[] times(double[] a, double[] b) { double[] o = new double[9]; for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return o; }
    private static double[] back(double[] a) { return new double[] {a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]}; }

    private float[] shape(double[] t) {
        double f = focal, cx = w / 2.0, cy = h / 2.0; double[] in = {w / f, 0, -cx / f, 0, h / f, -cy / f, 0, 0, 1}, out = {f / w, 0, cx / w, 0, f / h, cy / h, 0, 0, 1}, m = times(out, times(t, in));
        float[] o = new float[9]; for (int i = 0; i < 9; i++) o[i] = (float) m[i]; return o;
    }

    /** Where a spot of a later picture lies in the first one, both counted from 0 to 1. */
    static float[] home(float[] m, float x, float y) {
        double a = m[4] * m[8] - m[5] * m[7], b = m[2] * m[7] - m[1] * m[8], c = m[1] * m[5] - m[2] * m[4], d = m[5] * m[6] - m[3] * m[8], e = m[0] * m[8] - m[2] * m[6], f = m[2] * m[3] - m[0] * m[5], g = m[3] * m[7] - m[4] * m[6], h = m[1] * m[6] - m[0] * m[7], i = m[0] * m[4] - m[1] * m[3];
        double z = g * x + h * y + i; return new float[] {(float) ((a * x + b * y + c) / z), (float) ((d * x + e * y + f) / z)};
    }
}
