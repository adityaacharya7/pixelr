"use strict";
/* Digicams, films and old prints. Loaded after looks.js. Each group shares one shader, and a look is
   just a set of numbers (PR), so adding one is a single line. */

/* ---------- films ---------- */
const FILM = `vec3 fx(vec2 p){${SOFT}vec3 k=S(p,1.+PR[3].w*u);float y=L(S(p,16.*u))*.6+L(S(p,40.*u))*.4;
  k+=vec3(1.,.30,.10)*PR[2].w*smoothstep(.5,1.,y)*(1.-k*.8);k=mix(k,k.bgr,PR[6].y);
  float g=max(0.,k.g-max(k.r,k.b)),b=max(0.,k.b-max(k.r,k.g)),r=max(0.,k.r-max(k.g,k.b));k+=g*PR[5].xyz+vec3(0.,b*PR[5].w+r*PR[6].x,0.);
  k=clamp(k,0.,1.);k=mix(k,vec3(dot(k,PR[4].rgb)),PR[4].w);k=clamp(mix(vec3(L(k)),k,PR[1].w),0.,1.);
  float c=PR[0].w;k=c>0.?mix(k,smoothstep(0.,1.,k),c):mix(k,.5+(k-.5)*.6,-c);k=pow(clamp(k,0.,1.),PR[2].rgb);k=PR[0].rgb+k*(PR[1].rgb-PR[0].rgb);
  float l=L(k);vec2 z=p/u*1.7/PR[3].y+jit()*.37;vec3 n=vec3(vn(z),vn(z+31.),vn(z+67.))-.5;n=mix(n,n.rrr,max(.45,PR[4].w));k+=n*PR[3].x*(.45+2.2*l*(1.-l));${VIG("PR[3].z")}return k;}`;
const film = (id, name, o) => { const { lift = [.03, .03, .03], hi = [1, 1, 1], gam = [1, 1, 1], con = .2, sat = 1, hal = 0, grain = .06, size = 1, vig = .15, soft = 0, mono, green = [0, 0, 0], teal = 0, red = 0, swap = 0 } = o;
  return { id: "f_" + id, name, cat: "Film", code: FILM, p: [...lift, con, ...hi, sat, ...gam, hal, grain, size, vig, soft, ...(mono || [0, 0, 0]), mono ? 1 : 0, ...green, teal, red, swap] }; };
FX.push(
  film("portrait160", "Portrait 160", { lift: [.055, .05, .055], hi: [1, .985, .955], gam: [.88, .92, .95], con: .05, sat: .88, grain: .035, green: [.15, -.05, .05], red: .08 }),
  film("portrait400", "Portrait 400", { lift: [.05, .045, .04], hi: [1, .975, .92], gam: [.84, .91, .99], con: .12, sat: .95, grain: .06, green: [.25, -.05, 0], red: .10 }),
  film("portrait800", "Portrait 800", { lift: [.05, .035, .05], hi: [1, .96, .88], gam: [.84, .93, 1.02], con: .28, sat: 1.05, grain: .12, size: 1.2, hal: .12, red: .06 }),
  film("gold", "Gold 200", { lift: [.05, .035, .02], hi: [1, .955, .80], gam: [.82, .92, 1.10], con: .22, sat: 1.12, grain: .08, green: [.35, 0, -.1], red: .12 }),
  film("holiday", "Holiday 200", { lift: [.06, .04, .03], hi: [1, .94, .82], gam: [.80, .95, 1.04], con: .15, sat: .98, grain: .11, size: 1.1, vig: .3, teal: .15, red: .05 }),
  film("ultra", "Ultra 400", { lift: [.04, .025, .04], hi: [1, .97, .90], gam: [.86, .96, 1], con: .4, sat: 1.25, grain: .10, vig: .25, red: -.05, teal: .1 }),
  film("green400", "Green 400", { lift: [.025, .055, .05], hi: [.97, 1, .93], gam: [.98, .87, .95], con: .22, sat: 1, grain: .09, green: [-.1, .05, .15], red: .02 }),
  film("vista", "Vista 200", { lift: [.05, .025, .035], hi: [1, .96, .91], gam: [.88, .98, .97], con: .35, sat: 1.18, grain: .08, red: -.12, teal: .12 }),
  film("vivid", "Vivid 100", { lift: [.015, .02, .03], hi: [1, .985, .96], gam: [.93, .97, .96], con: .42, sat: 1.35, grain: .025, vig: .1, teal: .1 }),
  film("night1600", "Night 1600", { lift: [.03, .05, .065], hi: [.98, .97, .90], gam: [.84, .86, .88], con: .1, sat: .86, grain: .20, size: 1.4, hal: .18, vig: .3 }),
  film("chrome64", "Chrome 64", { lift: [.02, .012, .015], hi: [1, .955, .87], gam: [.95, 1.04, 1.12], con: .55, sat: 1.15, grain: .04, vig: .3, red: -.10, teal: .12, green: [.12, -.15, .02] }),
  film("velvet", "Velvet 50", { lift: [.012, .008, .025], hi: [1, .98, .97], gam: [1, 1.02, .98], con: .6, sat: 1.55, grain: .02, vig: .3, green: [-.15, .05, -.1] }),
  film("slide100", "Soft slide 100", { lift: [.02, .025, .045], hi: [.985, .99, 1], gam: [.95, .93, .89], con: .25, sat: 1.06, grain: .03 }),
  film("cine800", "Cine 800T", { lift: [.02, .045, .075], hi: [.95, .97, 1], gam: [1.10, .96, .80], con: .2, sat: 1.02, hal: .62, grain: .13, size: 1.2, vig: .3 }),
  film("cine250", "Cine 250D", { lift: [.045, .055, .06], hi: [.98, .955, .89], gam: [.94, .95, 1], con: .05, sat: .84, hal: .12, grain: .05, teal: .1 }),
  film("bleach", "Bleach bypass", { lift: [.025, .03, .035], hi: [.97, .97, .93], con: .75, sat: .38, grain: .12, vig: .4 }),
  film("cross", "Cross process", { lift: [0, .03, .16], hi: [1, 1, .74], gam: [1.05, .82, 1.02], con: .6, sat: 1.25, grain: .08, vig: .5 }),
  film("expired", "Expired 1998", { lift: [.14, .075, .15], hi: [.96, .90, .74], gam: [.86, 1, .95], con: -.12, sat: .74, grain: .20, size: 1.5, vig: .35, soft: .8 }),
  film("redscale", "Redscale", { mono: [.34, .52, .14], sat: 1, lift: [.10, .005, 0], hi: [1, .76, .26], gam: [.55, 1.35, 2.1], con: .3, grain: .11, vig: .45 }),
  film("purple", "Purple 400", { lift: [.035, .02, .055], hi: [1, .965, .94], gam: [.92, 1, .90], con: .2, sat: 1.1, grain: .09, green: [2.4, -2.8, 2.3], teal: .5 }),
  film("turquoise", "Turquoise 400", { swap: .82, lift: [.03, .03, .05], hi: [1, .98, .94], gam: [.95, .92, .96], con: .25, sat: 1.12, grain: .09, vig: .25 }),
  film("mono100", "Mono 100", { mono: [.28, .56, .16], lift: [.02, .02, .02], hi: [.99, .99, .98], con: .3, grain: .035 }),
  film("mono400", "Mono 400", { mono: [.36, .50, .14], lift: [.03, .03, .03], hi: [.98, .975, .955], con: .55, grain: .15, size: 1.2, vig: .3 }),
  film("mono3200", "Mono 3200", { mono: [.38, .46, .16], lift: [.05, .05, .05], hi: [.96, .955, .94], gam: [.85, .85, .85], con: .55, grain: .38, size: 1.7, vig: .4, soft: .6 }),
  film("ortho", "Ortho 1920s", { mono: [.03, .55, .42], lift: [.05, .045, .035], hi: [.98, .965, .92], gam: [.86, .86, .86], con: .5, grain: .10, vig: .4 }),
);

/* ---------- movies ----------
   Colour grades in the spirit of well-known films. dark, mid and light are the colours the picture is pulled towards at each
   brightness, by tone; keep protects warm things (skin, lamps) from that pull, and red makes true reds stand out. */
const MOVIE = `vec3 fx(vec2 p){${SOFT}vec3 k=S(p,1.+PR[6].w*u),b=S(p,14.*u),w=S(p,34.*u);float y=L(b),m=clamp((k.r-k.b)*2.2,0.,1.)*smoothstep(-.02,.08,k.r-k.g),r=clamp((k.r-max(k.g,k.b)*1.6)*4.,0.,1.);k+=(L(k)-y)*PR[6].y;
  k=max(k*PR[0].rgb*PR[3].w,0.);float g=max(0.,k.g-max(k.r,k.b)),c=max(0.,k.b-max(k.r,k.g));k+=g*PR[7].x*vec3(.9,-.1,-.25)+c*PR[7].y*vec3(-.1,.6,-.1);k=mix(k,vec3(dot(max(k,0.),vec3(.5,.4,.1))),PR[7].z*(1.-r*PR[5].w));
  k=pow(clamp(k,0.,1.),vec3(PR[6].z));float a=PR[0].w;k=a>0.?mix(k,smoothstep(0.,1.,k),a):mix(k,.5+(k-.5)*.6,-a);k=clamp(mix(vec3(L(k)),k,PR[2].w),0.,1.);
  float l=L(k);
  vec3 t=l<.5?mix(PR[1].rgb,PR[2].rgb,smoothstep(0.,1.,l*2.)):mix(PR[2].rgb,PR[3].rgb,smoothstep(0.,1.,l*2.-1.));
  vec3 z=k;k=mix(k,t,PR[1].w*(1.-PR[6].x*m));k=mix(k,clamp(z*vec3(.94,.72,.70)+vec3(0.,.02,.02),0.,1.),r*PR[5].w);
  k=1.-(1.-clamp(k,0.,1.))*(1.-PR[5].rgb*PR[4].z*(smoothstep(.45,1.,y)*.6+smoothstep(.4,1.,L(w))*.4));k=mix(k,PR[2].rgb*.55+.12,PR[4].w*(1.-l));
  k+=(vn(p/u*1.5+jit()*.37)-.5)*PR[4].x*(.6+1.6*l*(1.-l));${VIG("PR[4].y")}return k;}`;
const movie = (id, name, o) => { const { wb = [1, 1, 1], con = .3, dark, mid, light, tone = .4, sat = 1, gain = 1, grain = .05, vig = .35, bloom = .15, fade = 0, glow = [1, .9, .8], red = 0, keep = .4, crisp = 0, gam = 1, soft = 0, green = 0, blue = 0, mono = 0 } = o;
  return { id: "mv_" + id, name, cat: "Movies", code: MOVIE, p: [...wb, con, ...dark, tone, ...mid, sat, ...light, gain, grain, vig, bloom, fade, ...glow, red, keep, crisp, gam, soft, green, blue, mono, 0] }; };
FX.push(
  // sodium-orange dust storm
  movie("br2049", "Blade Runner 2049", { wb: [1.12, .96, .74], con: .2, dark: [.10, .035, .01], mid: [.80, .37, .06], light: [1, .80, .38], tone: .74, sat: .8, gain: 1.05, bloom: .3, glow: [1, .55, .15], fade: .12, keep: 0, vig: .3 }),
  // teal night, amber street light
  movie("drive", "Drive", { con: .5, dark: [.0, .035, .07], mid: [.20, .37, .42], light: [1, .80, .46], tone: .5, sat: 1.1, bloom: .25, glow: [1, .62, .25], keep: .65, vig: .55, blue: .5, green: .4 }),
  // blue smoke and tungsten
  movie("bladerunner", "Blade Runner", { wb: [.94, 1, 1.08], con: .35, dark: [.01, .04, .075], mid: [.17, .38, .47], light: [.96, .86, .62], tone: .56, sat: .85, bloom: .42, glow: [.65, .85, 1], fade: .16, grain: .10, keep: .5, soft: .8, vig: .55 }),
  // glossy magenta against electric blue
  movie("neondemon", "The Neon Demon", { con: .45, dark: [.03, .01, .17], mid: [.70, .10, .52], light: [1, .74, .90], tone: .6, sat: 1.25, bloom: .4, glow: [1, .25, .75], keep: .1, vig: .45, grain: .02 }),
  // blood-red corridors
  movie("godforgives", "Only God Forgives", { wb: [1.1, .92, .95], con: .6, dark: [.025, .0, .055], mid: [.66, .05, .07], light: [1, .58, .30], tone: .68, sat: 1.15, bloom: .3, glow: [1, .12, .10], keep: .05, vig: .75, grain: .04 }),
  // crimson and violet haze, heavy grain
  movie("mandy", "Mandy", { wb: [1.1, .9, 1.02], con: .25, dark: [.08, .0, .10], mid: [.72, .10, .27], light: [1, .56, .50], tone: .64, sat: 1.2, bloom: .55, glow: [1, .15, .35], fade: .16, grain: .17, soft: 1.6, keep: 0, vig: .6 }),
  // cool cyan city, soft pink signs
  movie("ghost", "Ghost in the Shell", { wb: [.93, 1.01, 1.08], con: .3, dark: [.02, .055, .10], mid: [.25, .48, .56], light: [.93, .95, 1], tone: .42, sat: 1.05, bloom: .35, glow: [.95, .5, .85], fade: .06, keep: .45, blue: .7, vig: .35, grain: .03 }),
  // black and ice blue with orange sparks
  movie("tron", "TRON: Legacy", { wb: [.92, 1, 1.12], con: .75, dark: [.0, .012, .03], mid: [.06, .33, .46], light: [.80, .99, 1], tone: .72, sat: 1, bloom: .4, glow: [.25, .85, 1], keep: .6, vig: .65, grain: .02, crisp: .2 }),
  // cold steel blue, hot pink edges
  movie("atomic", "Atomic Blonde", { wb: [.92, .98, 1.12], con: .55, dark: [.02, .02, .11], mid: [.27, .36, .60], light: [.97, .90, 1], tone: .48, sat: 1, bloom: .3, glow: [.95, .25, .75], keep: .3, red: .3, crisp: .25, vig: .5 }),
  // sickly green tubes, wide-angle nights
  movie("fallenangels", "Fallen Angels", { wb: [1, 1.05, .86], con: .5, dark: [.0, .05, .045], mid: [.33, .45, .22], light: [1, .93, .55], tone: .5, sat: 1.2, bloom: .35, glow: [.75, 1, .4], grain: .16, keep: .5, red: .35, soft: .9, vig: .8 }),
  // silver-black rain, dirty yellow
  movie("se7en", "Se7en", { wb: [1.02, 1, .90], con: .85, dark: [.018, .022, .012], mid: [.33, .31, .21], light: [.90, .84, .63], tone: .55, sat: .6, gain: .93, bloom: .05, grain: .11, keep: .3, crisp: .4, vig: .8 }),
  // bleached desert under a pale sky
  movie("sicario", "Sicario", { wb: [1.04, 1, .92], con: .3, dark: [.045, .04, .04], mid: [.50, .43, .32], light: [.98, .93, .80], tone: .45, sat: .72, gain: 1.04, bloom: .1, glow: [1, .9, .7], keep: .2, green: .8, crisp: .3, vig: .25, grain: .035 }),
  // city at 3am: green-gold lamps, deep blue
  movie("nightcrawler", "Nightcrawler", { con: .5, dark: [.005, .03, .065], mid: [.35, .37, .28], light: [1, .87, .50], tone: .46, sat: 1.12, bloom: .28, glow: [1, .75, .3], keep: .55, green: .3, blue: .3, crisp: .25, vig: .5 }),
  // frozen steel and pale yellow
  movie("dragontattoo", "Dragon Tattoo", { wb: [.95, 1, 1.04], con: .45, dark: [.02, .03, .04], mid: [.33, .39, .41], light: [.90, .93, .87], tone: .55, sat: .55, gain: .97, bloom: .08, keep: .3, crisp: .35, vig: .5, grain: .04 }),
  // green code
  movie("matrix", "The Matrix", { wb: [.90, 1.08, .88], con: .6, dark: [.0, .035, .015], mid: [.21, .42, .24], light: [.82, 1, .78], tone: .56, sat: .75, bloom: .15, glow: [.6, 1, .6], keep: .3, crisp: .25, vig: .55, grain: .06 }),
  // sugar-pink hotel
  movie("budapest", "The Grand Budapest Hotel", { wb: [1.06, .98, .97], con: -.1, dark: [.30, .12, .17], mid: [.84, .52, .52], light: [1, .91, .82], tone: .42, sat: 1.1, gain: 1.08, gam: .86, bloom: .15, glow: [1, .8, .8], keep: .3, red: .3, fade: .08, vig: .12, grain: .025 }),
  // painted deserts, impossible blue
  movie("fall", "The Fall", { wb: [1.04, 1, .98], con: .5, dark: [.02, .01, .06], mid: [.52, .38, .28], light: [1, .93, .78], tone: .16, sat: 1.38, bloom: .1, keep: .6, red: .55, blue: .25, green: .3, crisp: .25, vig: .3, grain: .02 }),
  // red wallpaper, lamplight, green shade
  movie("moodforlove", "In the Mood for Love", { wb: [1.10, .97, .80], con: .55, dark: [.035, .025, .012], mid: [.50, .24, .11], light: [1, .81, .46], tone: .48, sat: 1.22, gain: .97, bloom: .28, glow: [1, .55, .2], keep: .35, red: .7, soft: .7, vig: .75, grain: .08 }),
  // one colour at a time: scarlet silk
  movie("hero", "Hero", { wb: [1.08, .97, .92], con: .5, dark: [.05, .0, .005], mid: [.68, .14, .08], light: [1, .87, .70], tone: .42, sat: 1.2, bloom: .15, glow: [1, .6, .4], keep: .25, red: .9, green: 1.1, vig: .35, grain: .025 }),
  // underwater teal with amber lamps
  movie("shapeofwater", "The Shape of Water", { wb: [.94, 1.05, .95], con: .4, dark: [.0, .05, .05], mid: [.12, .43, .37], light: [.92, .95, .68], tone: .56, sat: .95, bloom: .3, glow: [.8, 1, .7], keep: .6, blue: .9, fade: .05, vig: .55, grain: .05 }),
  // charcoal rain and rust-coloured lamps
  movie("batman", "The Batman", { wb: [1.06, .98, .90], con: .75, dark: [.012, .012, .016], mid: [.36, .20, .13], light: [1, .66, .34], tone: .58, sat: .85, gain: .9, bloom: .28, glow: [1, .45, .15], keep: .35, red: .45, soft: .5, vig: .85, grain: .08 }),
  // cyan streets, hot magenta, acid yellow
  movie("cyberpunk", "Cyberpunk 2077", { wb: [1, .98, 1.05], con: .5, dark: [.02, .07, .17], mid: [.62, .16, .54], light: [1, .96, .36], tone: .52, sat: 1.35, bloom: .4, glow: [.2, .95, 1], keep: .2, blue: .7, crisp: .35, vig: .4, grain: .025 }),
  // scorched sand under a cobalt sky
  movie("madmax", "Mad Max: Fury Road", { wb: [1.05, .98, .98], con: .5, dark: [.03, .05, .12], mid: [.72, .40, .15], light: [1, .86, .56], tone: .12, sat: 1.55, gain: 1.02, bloom: .12, glow: [1, .65, .25], keep: .7, green: 1, blue: .55, crisp: .45, vig: .35, grain: .04 }),
  // pale ochre haze
  movie("dune", "Dune: Arrakis", { wb: [1.06, 1, .86], con: .12, dark: [.10, .075, .055], mid: [.60, .47, .31], light: [1, .91, .73], tone: .56, sat: .72, gain: 1.05, bloom: .3, glow: [1, .85, .6], fade: .14, keep: .15, green: .8, vig: .22, grain: .035 }),
  // black sun: stark infrared black and white
  movie("giediprime", "Dune: Giedi Prime", { wb: [1.12, .85, .6], con: .8, dark: [.0, .0, .0], mid: [.47, .47, .48], light: [1, 1, 1], tone: .5, mono: 1, gain: .98, bloom: .2, glow: [1, 1, 1], keep: 0, crisp: .3, vig: .45, grain: .05 }),
  // ink black and white, and one red
  movie("sincity", "Sin City", { con: 1, dark: [.0, .0, .0], mid: [.42, .42, .43], light: [1, 1, 1], tone: .6, mono: 1, sat: 1.35, bloom: .05, glow: [1, 1, 1], keep: 0, red: 1, crisp: .75, vig: .6, grain: .05 }),
  // velvet black, ruby and sapphire
  movie("johnwick", "John Wick 4", { wb: [1.03, .95, 1.06], con: .75, dark: [.01, .012, .07], mid: [.50, .10, .20], light: [1, .74, .56], tone: .44, sat: 1.3, gain: .97, bloom: .32, glow: [1, .25, .3], keep: .4, red: .6, blue: .2, crisp: .3, vig: .65, grain: .025 }),
  // endless milky daylight
  movie("midsommar", "Midsommar", { wb: [1.02, 1.01, .98], con: -.18, dark: [.24, .27, .25], mid: [.74, .75, .66], light: [1, 1, .96], tone: .30, sat: 1.12, gain: 1.16, gam: .82, bloom: .3, glow: [1, 1, .92], keep: .5, blue: .3, vig: 0, grain: .015 }),
  // midnight indigo, laser red
  movie("akira", "Akira", { wb: [.98, .95, 1.10], con: .55, dark: [.02, .02, .15], mid: [.20, .24, .56], light: [1, .72, .62], tone: .52, sat: 1.35, bloom: .45, glow: [1, .12, .15], keep: .45, red: .95, blue: .3, vig: .45, grain: .05 }),
  // copper skin, deep blacks
  movie("oppenheimer", "Oppenheimer", { wb: [1.06, .99, .90], con: .5, dark: [.02, .018, .02], mid: [.52, .36, .25], light: [1, .91, .77], tone: .36, sat: .92, bloom: .14, glow: [1, .7, .4], keep: .5, green: .5, crisp: .3, vig: .4, grain: .055 }),
  // purple dusk with a soft glow
  movie("euphoria", "Euphoria", { wb: [1.03, .94, 1.10], con: .25, dark: [.07, .025, .19], mid: [.45, .26, .62], light: [1, .81, .76], tone: .50, sat: 1.18, bloom: .55, glow: [.95, .55, 1], fade: .10, keep: .35, soft: 1.1, vig: .4, grain: .06 }),
);

/* ---------- digicams ---------- */
const DIGI = `float ln(float d,float t){return smoothstep(t,t*.4,abs(d));}
  float hud(vec2 p){float m=min(R.x,R.y),t=.0055*m;vec2 a=abs(p-R*.5),h=vec2(.17,.13)*m;float d=max(a.x-h.x,a.y-h.y),r=ln(d,t)*step(h.x*.55,a.x)*step(h.y*.5,a.y);
    r+=step(max(a.x,a.y),t*.5)*0.+ln(a.x,t*.7)*step(a.y,.018*m)+ln(a.y,t*.7)*step(a.x,.018*m);vec2 b=p-vec2(.06*m,R.y-.085*m),q=b/m;
    if(q.x>-.01&&q.x<.1&&q.y>-.01&&q.y<.05){vec2 e=abs(q-vec2(.036,.019))-vec2(.036,.019);r+=ln(max(e.x,e.y),.005);r+=step(.074,q.x)*step(q.x,.081)*step(.011,q.y)*step(q.y,.027);r+=step(.009,q.x)*step(q.x,.063)*step(.009,q.y)*step(q.y,.029)*step(.25,fract((q.x-.009)/.018));}return min(r,1.);}
  vec3 fx(vec2 p){${SOFT}float s=PR[2].x>0.?max(1.,min(R.x,R.y)/PR[2].x):1.;vec3 k=S(p,s*1.15);k+=(k-S(p,s*2.6+1.2*u))*PR[1].y;
    if(PR[2].y>0.){vec2 m=(floor(p/(8.*s))+.5)*8.*s;vec3 z=S(m,8.*s);k=mix(k,L(k)+(z-L(z))*1.05,PR[2].y);k+=(L(z)-L(k))*PR[2].y*.13*(.5+h21(m));}
    vec3 w=S(p,5.*u),b=S(p,18.*u);k+=vec3(.42,.08,.75)*max(0.,L(w)-L(k))*smoothstep(.6,.95,L(w))*PR[2].w*2.;k=1.-(1.-clamp(k,0.,1.))*(1.-b*b*PR[4].w);
    if(PR[5].y>0.){float a=0.;for(int i=0;i<8;i++)a+=smoothstep(.86,1.,L(S(vec2(p.x,(float(i)+.5)/8.*R.y),5.*u)));k+=vec3(.75,.6,1.)*min(a*.12,.5)*PR[5].y;}
    k*=PR[0].rgb;float f=smoothstep(1.,.1,length((v-vec2(.5,.45))*vec2(1.,1.1)));k*=mix(1.,.36+1.2*f,PR[3].x);k*=PR[2].z;
    k=mix(vec3(L(k)),k,PR[0].w);k=clamp(k,0.,1.);float c=PR[1].x;k=c>0.?mix(k,smoothstep(0.,1.,k),c):mix(k,.5+(k-.5)*.6,-c);k=PR[4].rgb+k*(1.-PR[4].rgb);
    float l=L(k),z=max(s,1.1*u);vec2 q=p/z+jit();k+=(h21(floor(q))-.5)*PR[1].z*(1.15-l);k+=(vec3(vn(q*.33),vn(q*.33+50.),vn(q*.33+90.))-.5)*PR[1].w*(1.2-l);
    if(PR[5].z>0.)k=floor(k*PR[5].z+bayer(floor(p/z)))/PR[5].z;if(PR[5].x>0.)k*=1.-PR[5].x*step(.5,fract(p.y/(3.2*u)));${VIG("PR[3].y")}
    if(PR[3].w>0.)k=mix(k,vec3(.97),hud(p)*.92);return k;}`;
const DIGI_INK = [null, [1, .58, .12], [1, .92, .35], [.96, .96, .96]]; // the date of each little camera: none, amber, yellow or white
const digi = (id, name, o) => { const { wb = [1, 1, 1], sat = 1, con = .1, sharp = .5, noise = .04, chroma = .03, res = 0, jpeg = 0, gain = 1, fringe = .4, flash = 0, vig = 0, date = 0, hud = 0, lift = [0, 0, 0], bloom = 0, lines = 0, smear = 0, depth = 0 } = o;
  return { id: "d_" + id, name, cat: "Digicam", date: DIGI_INK[date], code: DIGI, p: [...wb, sat, con, sharp, noise, chroma, res, jpeg, gain, fringe, flash, vig, 0, hud, ...lift, bloom, lines, smear, depth], ...(o.live ? { live: 1 } : {}) }; };
FX.push(
  digi("y2k", "Y2K", { wb: [.97, 1, 1.07], sat: 1.15, con: .3, sharp: .9, gain: 1.08, res: 900, noise: .06, date: 1, lift: [.01, .012, .03] }),
  digi("blue", "CCD blue", { wb: [.90, .99, 1.16], sat: 1.12, con: .2, sharp: .7, gain: 1.10, noise: .05, fringe: .8, bloom: .18, lift: [.01, .02, .06] }),
  digi("warm", "CCD warm", { wb: [1.10, 1, .86], sat: 1.12, con: .25, sharp: .7, gain: 1.07, noise: .05, fringe: .6, bloom: .15, lift: [.03, .012, .01] }),
  digi("silver", "Silver slim", { wb: [.95, 1.03, 1.02], sat: .92, con: .28, sharp: 1.2, gain: 1.12, noise: .05, date: 2 }),
  digi("pink", "Pink compact", { wb: [1.09, .97, 1.05], sat: 1.05, con: .02, sharp: .4, gain: 1.10, bloom: .35, noise: .04, lift: [.05, .02, .045] }),
  digi("flash", "Night flash", { wb: [1, 1, 1.03], sat: 1.12, con: .45, sharp: .9, gain: 1.12, flash: 1, noise: .09, chroma: .05, date: 1 }),
  digi("mirror", "Mirror selfie", { wb: [1.03, 1, .98], sat: .95, con: .1, sharp: .6, gain: 1.15, flash: .6, bloom: .55, noise: .06, res: 700, lift: [.03, .025, .035] }),
  digi("party09", "Party 2009", { wb: [1.06, .98, 1.02], sat: 1.4, con: .4, sharp: 1.1, gain: 1.18, flash: .45, noise: .05, date: 3 }),
  digi("iso", "ISO 1600", { wb: [1.04, 1, .92], sat: .92, con: .05, sharp: .5, noise: .17, chroma: .26, lift: [.045, .03, .05], res: 800 }),
  digi("candle", "Candlelight", { wb: [1.24, .98, .62], sat: 1, con: .12, sharp: .4, noise: .10, chroma: .13, bloom: .3, vig: .35, gain: 1.05 }),
  digi("mp2", "2 megapixels", { wb: [1, 1.01, .97], sat: 1.08, con: .2, sharp: 1.5, res: 480, jpeg: .4, gain: 1.08, noise: .05, date: 2 }),
  digi("finder", "Viewfinder", { wb: [.98, 1, 1.04], sat: 1.05, con: .2, sharp: .7, res: 700, noise: .05, hud: 1, date: 3 }),
  digi("flip", "Flip phone", { wb: [1.02, 1.04, .94], sat: .84, con: -.1, sharp: .6, res: 190, jpeg: .75, gain: 1.1, noise: .06, lift: [.05, .05, .07] }),
  digi("phone07", "Phone 2007", { wb: [1.03, 1, .95], sat: 1, con: .1, sharp: 1.5, res: 330, jpeg: .6, gain: 1.06, noise: .06, chroma: .08, bloom: .15 }),
  digi("floppy", "Floppy disk cam", { wb: [.98, 1.03, 1], sat: 1.15, con: .2, sharp: 1.1, res: 260, jpeg: .95, gain: 1.05, noise: .03, smear: 1 }),
  digi("keychain", "Keychain cam", { wb: [1.06, 1, .88], sat: .8, con: .25, sharp: .4, res: 120, jpeg: .5, noise: .12, chroma: .15, vig: .5, depth: 20 }),
  digi("handheld", "Handheld cam", { wb: [1, 1.03, 1.05], sat: 1.1, con: .1, sharp: .9, res: 220, noise: .08, depth: 14, lift: [.03, .03, .05] }),
  digi("smear", "Neon smear", { wb: [.98, .97, 1.12], sat: 1.25, con: .3, sharp: .6, gain: 1.1, smear: 1.8, bloom: .35, fringe: 1, noise: .07, lift: [.01, .01, .04] }),
  digi("minidv", "Camcorder", { wb: [1.02, 1, 1.03], sat: 1.15, con: .15, sharp: 1.6, res: 420, lines: .16, noise: .06, smear: .5, hud: 1, date: 3, lift: [.02, .02, .03], live: 1 }),
  digi("nightshot", "Nightshot", { wb: [.42, 1.22, .45], sat: .12, con: .2, sharp: .7, res: 420, gain: 1.35, noise: .16, bloom: .45, lines: .12, hud: 1, vig: .5, live: 1 }),
);
{ // nightshot keeps its green after the colour is removed
  const n = FX.find(f => f.id === "d_nightshot"); n.code = DIGI.replace("k=PR[4].rgb+k*(1.-PR[4].rgb);", "k=L(k)*vec3(.42,1.1,.40)+vec3(.0,.05,.01);"); }

/* ---------- old prints ---------- */
const PRINT = `float rb(vec2 p,vec2 c,vec2 h,float r){vec2 d=abs(p-c)-h+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
  vec3 fx(vec2 p){${SOFT}float M=min(R.x,R.y),m=PR[0].x*M,e=PR[0].y*M;vec2 I=R-vec2(2.*m,2.*m+e),ce=vec2(R.x*.5,m+I.y*.5);vec3 pa=paper(p,PR[1].rgb)*(.975+.045*vn(p/u*1.1));float d=rb(p,ce,I*.5,PR[0].z*M);
    vec2 q=(p-m)/I,z=R*.5+(q-.5)*I*min(R.x/I.x,R.y/I.y);vec3 k=S(z,1.+PR[5].w*u);k=mix(k,S(z,12.*u),.12*step(.01,PR[5].w));
    float f=smoothstep(1.,.1,length((q-vec2(.5,.45))*vec2(1.,1.1)));k*=mix(1.,.42+1.12*f,PR[4].z);k=clamp(mix(vec3(L(k)),k,PR[2].w),0.,1.);float c=PR[3].w;k=c>0.?mix(k,smoothstep(0.,1.,k),c):mix(k,.5+(k-.5)*.6,-c);
    k=PR[2].rgb+k*(PR[3].rgb-PR[2].rgb);k*=1.-PR[4].y*pow(length(q-.5)*1.25,3.);k+=PR[6].x*vec3(.16,.07,-.03)*(vn(z/u*.012+4.)-.35);
    k+=(vn(z/u*1.5+jit()*.37)-.5)*PR[4].x;
    if(PR[6].y>0.){vec2 a=z/u;float o=0.;for(int i=0;i<2;i++){float g=i==0?26.:61.;vec2 j=floor(a/g),w=fract(a/g)-.5;float h=h21(j+float(i)*17.);vec2 t=(vec2(h21(j+3.),h21(j+8.))-.5)*.7;w=rot(h21(j+21.)*6.28)*(w-t);o+=step(.72,h)*smoothstep(1.,.5,length(w*g*vec2(h>.93?.13:1.,1.))/.9);}
      float s=h21(vec2(floor(a.x*.8),2.));o+=step(.992,s)*step(.5,vn(vec2(a.y*.02,s*90.)))*.45;k+=min(o,1.)*.5*PR[6].y;}
    if(PR[6].z>0.){float a=p.x/R.x+(vn(vec2(p.y/u*.05,1.))-.5)*.015-.47,b=p.y/R.y+(vn(vec2(p.x/u*.05,7.))-.5)*.012-.55,w=1.6*u/R.x;
      float n=smoothstep(w*2.4,0.,abs(a))*(.35+.65*vn(p/u*.35))+smoothstep(w*2.4*R.x/R.y,0.,abs(b))*(.35+.65*vn(p/u*.35+9.));k=mix(k,vec3(.93,.90,.84),clamp(n,0.,1.)*PR[6].z*.85);k*=1.-.14*PR[6].z*smoothstep(.05,0.,a)*step(0.,a);k*=1.+.07*PR[6].z*step(b,0.);}
    if(PR[6].w>0.){vec2 g=abs(p-ce)-I*.5;float t=.13*M;if(g.x+g.y>-t&&max(g.x,g.y)<.018*M)return vec3(.13,.12,.12)*(1.+.25*vn(p/u))*(1.-.35*smoothstep(-t+2.*u,-t,g.x+g.y));pa*=1.-.35*smoothstep(7.*u,0.,d);}
    k*=1.-.22*smoothstep(-5.*u,0.,d)*step(.001,m);return mix(k,pa,smoothstep(-.6*u,.6*u,d)*step(.001,m));}`;
const print = (id, name, o) => { const { edge = .045, foot = 0, round = 0, paper = [.955, .945, .92], lift = [.06, .05, .05], hi = [.98, .95, .9], sat = .9, con = 0, grain = .06, vig = .1, flash = 0, date, soft = .4, blotch = 0, dust = 0, fold = 0, corners = 0 } = o;
  return { id: "n_" + id, name, cat: "Nostalgia", date, ...(edge ? { paper: 1, inset: (W, H) => { const M = Math.min(W, H), m = edge * M; return [m, m, W - m, H - m - foot * M]; } } : {}), code: PRINT, p: [edge, foot, round, 0, ...paper, 0, ...lift, sat, ...hi, con, grain, vig, flash, 0, 0, 0, 0, soft, blotch, dust, fold, corners] }; };
FX.push(
  print("disposable", "Disposable", { edge: 0, lift: [.03, .055, .05], hi: [1, .97, .86], sat: 1.15, con: .4, flash: .75, grain: .15, vig: .5, date: [1, .45, .12], soft: .8 }),
  print("print90", "1990s print", { edge: .035, lift: [.045, .03, .045], hi: [1, .97, .91], sat: 1.08, con: .28, grain: .06, date: [1, .32, .12] }),
  print("print80", "1980s print", { edge: .045, round: .035, lift: [.11, .05, .075], hi: [1, .93, .80], sat: .92, con: .02, grain: .07, blotch: .4, soft: .7 }),
  print("print70", "1970s print", { edge: .05, round: .055, paper: [.95, .92, .84], lift: [.14, .075, .04], hi: [1, .87, .60], sat: .80, con: -.05, grain: .08, blotch: .8, soft: .9 }),
  print("print60", "1960s snapshot", { edge: .06, paper: [.95, .93, .87], lift: [.08, .09, .10], hi: [.97, .95, .82], sat: .66, con: .05, grain: .08, blotch: .5, dust: .5, soft: .8 }),
  print("folded", "Folded pix", { edge: .035, paper: [.92, .88, .79], lift: [.11, .08, .06], hi: [.95, .88, .72], sat: .62, con: .05, grain: .09, blotch: .9, dust: .9, fold: 1, soft: .8 }),
  print("corners", "Pix album", { edge: .085, paper: [.36, .30, .24], lift: [.07, .055, .05], hi: [.97, .92, .81], sat: .80, con: .1, grain: .06, corners: 1, blotch: .4 }),
  print("dusty", "Dusty scan", { edge: 0, lift: [.08, .06, .075], hi: [.97, .93, .86], sat: .85, con: .12, grain: .12, dust: 1.3, vig: .3, blotch: .6 }),
  { id: "n_booth", name: "Pix booth", cat: "Nostalgia", paper: 1, code: `vec3 fx(vec2 p){${SOFT}float m=.028*min(R.x,R.y);vec2 I=(R-3.*m)*.5,c=floor((p-m*.5)/(I+m)),q=(p-m-c*(I+m))/I;if(min(q.x,q.y)<0.||max(q.x,q.y)>1.)return paper(p,vec3(.95,.945,.93))*(.98+.03*vn(p/u));
    float h=c.x+c.y*2.;vec2 z=(q-.5)*(.92-.05*h)+.5+vec2(.02,-.015)*(h-1.5);if(mod(h,3.)>1.5)z.x=1.-z.x;z*=R;float l=dot(S(z,1.3*u),vec3(.36,.5,.14));l=smoothstep(.02,.92,l*(1.04+.05*sin(h*2.4)));vec3 k=vec3(.05,.045,.05)+l*vec3(.92,.91,.88);k*=1.-.45*pow(length(q-.5)*1.25,3.);k+=(vn(p/u*1.5)-.5)*.09;return k;}` },
  { id: "n_strip", name: "Film strip", cat: "Nostalgia", paper: 1, inset: (W, H) => H >= W ? [W * .118, W * .012, W * .882, H - W * .012] : [H * .012, H * .118, W - H * .012, H * .882], code: `vec3 fx(vec2 p){${SOFT}bool t=R.y>=R.x;vec2 z=t?p.yx:p,A=t?R.yx:R;float w=A.y,e=min(z.y,w-z.y)/w,pi=w*.088;vec3 b=paper(p,vec3(.055,.04,.035));if(e<.115){float x=(fract(z.x/pi)-.5)*pi;vec2 d=abs(vec2(x,(e-.058)*w))-vec2(.021,.027)*w+.007*w;float s=length(max(d,0.))-.007*w;
      b+=vec3(.75,.32,.05)*step(e,.013)*step(.4,e*140.)*step(.62,h21(vec2(floor(z.x/(w*.012)),floor(z.x/(w*.5)))))*.9;return mix(vec3(.93,.92,.89),b,smoothstep(-.5*u,.5*u,s));}
    if(z.x<.012*w||A.x-z.x<.012*w)return b;vec3 k=S(p,1.1*u);k=mix(vec3(L(k)),k,1.1);k=mix(k,smoothstep(0.,1.,k),.35)*vec3(1.,.96,.88)+vec3(.03,.025,.03);${GRAIN(".08")}return k*smoothstep(.115,.119,e);}` },
  { id: "n_mount", name: "Slide mount", cat: "Nostalgia", paper: 1, inset: (W, H) => { const m = Math.min(W, H) * .13; return [m, m, W - m, H - m]; }, code: `vec3 fx(vec2 p){${SOFT}float M=min(R.x,R.y);vec2 h=R*.5-vec2(.13)*M,d=abs(p-R*.5)-h+.02*M;float s=length(max(d,0.))+min(max(d.x,d.y),0.)-.02*M;vec3 c=paper(p,vec3(.90,.885,.84))*(.95+.07*vn(p/u*.7)+.03*vn(p/u*.08));
    vec2 o=abs(p-R*.5)-(R*.5-.018*M);c*=1.-.12*smoothstep(1.2*u,0.,abs(max(o.x,o.y)));c*=1.-.3*smoothstep(3.*u,0.,s);if(s>0.)return c;vec2 z=R*.5+(p-R*.5)*min(R.x/(2.*h.x),R.y/(2.*h.y));vec3 k=S(z,1.);k=mix(vec3(L(k)),k,1.3);k=mix(k,smoothstep(0.,1.,k),.5)*vec3(1.02,.96,.88);k*=.35+.65*smoothstep(0.,-9.*u,s);${GRAIN(".05")}return k;}` },
  { id: "n_negative", name: "Negative", cat: "Nostalgia", code: `vec3 fx(vec2 p){${SOFT}vec3 k=S(p,1.);k=mix(k,smoothstep(0.,1.,k),.3);k=(1.-k)*vec3(.93,.60,.40)+vec3(.07,.03,.015);${GRAIN(".07")}return k;}` },
  { id: "n_double", name: "Double exposure", cat: "Nostalgia", code: `vec3 fx(vec2 p){${SOFT}vec3 a=S(p,1.),b=S(((vec2(1.-v.x,v.y)-.5)*.62+vec2(.5,.42))*R,2.*u);a=mix(vec3(L(a)),a,.85);b=mix(vec3(L(b)),b,.7);vec3 k=1.-(1.-a*.80)*(1.-b*vec3(.62,.50,.58));k=mix(k,smoothstep(.05,.95,k),.6)*vec3(1.,.95,.90)+vec3(.03,.02,.04);${GRAIN(".09")}${VIG(".4")}return k;}` },
  { id: "n_tintype", name: "Tintype", cat: "Nostalgia", code: `vec3 fx(vec2 p){${SOFT}vec2 c=v-.5;float r=length(c);vec3 a=mix(S(p,1.3*u),S(p,7.*u),smoothstep(.25,.7,r));float l=dot(a,vec3(.05,.50,.45));l=smoothstep(.02,.80,l+(l-L(S(p,14.*u)))*.25);vec3 k=mix(vec3(.045,.04,.04),vec3(.80,.76,.69),l);k*=.88+.2*vn(p/u*.035);
    float w=vn(vec2(p.x/u*.04,p.y/u*.012)+3.);k+=.10*smoothstep(.68,.74,w)*smoothstep(.82,.76,w);k+=.35*step(.992,h21(floor(p/u/1.6)))*vn(p/u*.05);vec2 e=min(p,R-p);float d=min(e.x,e.y)/u+16.*vn(p/u*.045)-8.;k*=smoothstep(.95,.35,r);k=mix(vec3(.03,.028,.03),k,smoothstep(2.,14.,d));${GRAIN(".07")}return k;}` },
  { id: "n_cyan", name: "Blueprint print", cat: "Nostalgia", code: `vec3 fx(vec2 p){${SOFT}float l=L(S(p,1.3*u));l=smoothstep(.02,.95,l);vec3 k=mix(vec3(.02,.13,.30),vec3(.18,.42,.62),smoothstep(0.,.5,l));k=mix(k,vec3(.93,.95,.92),smoothstep(.35,1.,l));k*=.94+.09*vn(p/u*.6);vec2 e=min(p,R-p);float d=min(e.x,e.y)/u,j=26.*vn(vec2((p.x+p.y)/u*.05,1.))+9.*vn(p/u*vec2(.5,.06));return mix(vec3(.94,.93,.88)*(.97+.05*vn(p/u)),k,smoothstep(j-3.,j+3.,d+6.));}` },
  { id: "n_tint", name: "Hand tinted", cat: "Nostalgia", code: `vec3 fx(vec2 p){${SOFT}float l=L(S(p,1.2*u));l=.08+.86*smoothstep(0.,.96,l);vec3 c=S(p,11.*u);c=c-L(c);vec3 k=vec3(l)*vec3(1.,.96,.88)+c*vec3(.95,.85,.75)*.85*smoothstep(0.,.35,l)*smoothstep(1.05,.6,l);k*=.96+.06*vn(p/u*.5);${GRAIN(".05")}${VIG(".45")}return k;}` },
);
for (const [id, cat] of [["digicam", "Digicam"], ["party", "Digicam"], ["instant", "Nostalgia"], ["sepia", "Nostalgia"], ["leak", "Nostalgia"], ["super8", "Nostalgia"]]) fxById(id).cat = cat;
fxById("sepia").name = "Sepia print"; fxById("instant").name = "Instant pix";
/* ---------- lenses ---------- */
/* lens: 1 means Strength (M) and Size change the lens itself, inside the filter. Fading a bent picture over a straight one would show everything twice.
   For these, R.x/C.x is only a number from 20 (Size 100) to 80 (Size 0), not a grid. */
const FISH = 1.15; // half the angle the glass takes in at full strength
// finds the lights: spots brighter than the area around them, so a white sky or wall gives nothing. The color is kept at full brightness
const LIGHTS = { lens: 1, code: `float V(vec3 c){return max(c.r,max(c.g,c.b))*.6+L(c)*.4;}
vec3 fx(vec2 p){vec2 z=vec2(textureSize(src,0));float x=z.x/R.x,m=min(R.x,R.y)*x;p*=x;vec3 a=textureLod(src,p/z,log2(max(x,1.))).rgb;float v=V(a),w=V(textureLod(src,p/z,log2(m*.10)).rgb);
return a/max(max(a.r,max(a.g,a.b)),.05)*smoothstep(.36,.58,v-w)*smoothstep(.62,.88,v);}` };
const NEAR = `vec3 G(vec2 p,float w){return textureLod(glowTex,p/R,log2(max(w,1.))).rgb;}float size01(){return clamp((R.x/C.x-20.)/60.,0.,1.);}
float U(){return min(R.x,R.y)/400.;}float dotW(float e){return max(1.,floor(e+.5));}`; // dotW: how wide a dot PEAKS draws, given the gap between the samples that will read it. A single pixel would be rounded away
// a smooth blur, so that each light has exactly one highest point. The ready-made smaller copies of a picture are too blocky for that
const SMOOTH = { lens: 1, code: NEAR + `vec3 fx(vec2 p){float e=max(1.,min(R.x,R.y)/400.*2.2),W=0.;vec3 t=vec3(0);for(int y=-2;y<3;y++)for(int x=-2;x<3;x++){float w=exp(-float(x*x+y*y)*.36);t+=G(p+vec2(x,y)*e,e)*w;W+=w;}return t/W;}` };
// keeps one dot per light, the strongest spot within the reach (in 400ths of the width), so a row of bulbs gives separate shapes and not one smear.
// The wide blur finds the middle of a big light; the last tiny term settles ties. Squares are only compared with squares: a point between two could beat both, and the light would be lost
const PEAKS = (reach, gap) => ({ lens: 1, code: NEAR + `float m;float B(vec2 p){return L(G(p,m))+L(G(p,min(R.x,R.y)/400.*16.))*.25+dot(p/R,vec2(1.,.37))*.002;}
vec3 fx(vec2 p){m=dotW((${gap})*U());p=(floor(p/m)+.5)*m;vec3 a=G(p,m);float h=max(a.r,max(a.g,a.b));if(h<.03)return vec3(0);float u=min(R.x,R.y)/400.,b=B(p),d=(${reach})*u;
for(int i=0;i<48;i++){int k=i/12;float g=float(i)*.5236+float(k)*.26,z=k==0?m:k==1?max(2.*m,d*.3):k==2?max(3.*m,d*.62):max(4.*m,d);vec2 q=(floor((p+vec2(cos(g),sin(g))*z)/m)+.5)*m;if(q!=p&&B(q)>b)return vec3(0);}
return a/h*(.35+.65*smoothstep(.03,.4,h));}` });
// samples spread evenly over a heart, written out one by one because graphics chips are slow at reading lists. The rim is brighter, like a real out of focus light
const HEART = (() => { const g = .15, inside = (x, y) => (x * x + y * y - 1) ** 3 - x * x * y ** 3 < 0; let t = "";
  for (let j = -11; j < 12; j++) for (let i = -9; i < 10; i++) { const x = (i + (j & 1) * .5) * g, y = j * g * .866; if (inside(x, y)) t += `t+=G(p-r*vec2(${x.toFixed(3)},${(-y).toFixed(3)}),w)*${inside(x * 1.2, y * 1.2) ? ".5" : "1."};`; }
  return t; })();
FX.push(
  // straight lines bow outwards and the middle swells, inside a round glass. The farthest corner still in the circle maps to itself, so it never reads past the picture
  { id: "fisheye", name: "Fisheye", cat: "Lens", lens: 1, cols: [20, 50, 80], code: `vec3 fx(vec2 p){vec2 h=R*.5,z=p-h;float hd=length(h),G=mix(hd*1.02,min(h.x,h.y)*.98,clamp((R.x/C.x-20.)/60.,0.,1.)),m=min(G,hd),A=max(.001,${FISH}*M);
    float r=length(z),q=r/G,a=min(q*A,1.45),s=m/tan(m/G*A)*tan(a)/max(r,.01),w=max(1.,m/tan(m/G*A)*A/G/pow(cos(a),2.));vec2 d=z*s;float e=.014*q*q*q*M;
    vec3 k=vec3(S(h+d*(1.-e),w).r,S(h+d,w).g,S(h+d*(1.+e),w).b);k=mix(k,smoothstep(0.,1.,k),.3*M);k=max(mix(vec3(L(k)),k,1.+.15*M),0.);k*=1.-.75*M*pow(min(q,1.),7.);
    float o=1.5/G;vec3 rim=vec3(.05,.07,.12)*smoothstep(1.035,1.,q)*(.4+.6*abs(z.y)/max(r,.01));return mix(k,rim,smoothstep(1.-o,1.+o,q)*smoothstep(0.,.5,M));}` },
  // a cross screen filter: every small light throws four long rays and four short ones
  { id: "stars", name: "Star lights", cat: "Lens", lens: 1, cols: [20, 50, 80], glow: [LIGHTS, SMOOTH, PEAKS("17.", "mix(140.,34.,size01())/28."), { lens: 1, code: NEAR + `vec3 fx(vec2 p){float len=mix(140.,34.,size01())*min(R.x,R.y)/400.;vec3 t=vec3(0);
    for(int a=0;a<8;a++){bool big=a%2==0;int n=big?28:9;float g=float(a)*.7853982+.12,l=big?len:len*.32,e=l/float(n),w=max(1.,e*1.6);vec2 d=vec2(cos(g),sin(g));
      for(int i=0;i<n;i++){float y=(float(i)+.5)/float(n),f=1.-y;t+=G(p+d*l*y,w)*w*e*f*f*(big?1.2:.8)*mix(vec3(1),.8+.45*cos(6.283*(y*1.1+vec3(0.,.33,.67))),.5*y);}}
    float h=max(2.,len*.09),m=dotW(len/28.);return 1.-exp(-(t+G(p,h)*h*h*1.2)/(m*m));}` }], code: `vec3 fx(vec2 p){return 1.-(1.-S(p,1.))*(1.-texture(glowTex,p/R).rgb*M);}` },
  // a lens with a heart cut out in front of it: every small light turns into a heart of its own color
  { id: "hearts", name: "Heart lights", cat: "Lens", lens: 1, cols: [20, 50, 80], glow: [LIGHTS, SMOOTH, PEAKS("mix(36.,10.,size01())*1.45", "mix(36.,10.,size01())*.22"), { lens: 1, code: NEAR + `vec3 fx(vec2 p){float r=mix(36.,10.,size01())*min(R.x,R.y)/400.,w=max(1.,r*.25);vec3 t=vec3(0);${HEART}
    float m=dotW(r*.22);t*=r*r*.0225/(m*m);return (1.-exp(-t*1.7))*mix(vec3(1),vec3(1.,.40,.60),.6);}` }],
    code: `vec3 fx(vec2 p){return 1.-(1.-S(p,1.))*(1.-texture(glowTex,p/R).rgb*.9*M);}` },
  // a mist filter on the lens: light spills softly out of everything bright, shadows lift a little and skin turns smooth, but edges stay sharp underneath.
  // First what is bright, then that spread out at three widths. A bright scene gets less, or a day sky would wash it all out
  { id: "mist", name: "Dreamy glow", cat: "Lens", lens: 1, cols: [20, 50, 80], glow: [{ lens: 1, code: `vec3 fx(vec2 p){vec2 z=vec2(textureSize(src,0));float x=z.x/R.x;vec3 a=textureLod(src,p/R,log2(max(x,1.))).rgb;float v=max(a.r,max(a.g,a.b))*.6+L(a)*.4;return a*smoothstep(.30,.95,v);}` },
    { lens: 1, code: NEAR + `vec3 blur(vec2 p,float e){float W=0.;vec3 t=vec3(0);for(int y=-2;y<3;y++)for(int x=-2;x<3;x++){float w=exp(-float(x*x+y*y)*.32);t+=G(p+vec2(x,y)*e,e*1.2)*w;W+=w;}return t/W;}
    vec3 fx(vec2 p){float s=mix(1.9,.45,size01())*U();return blur(p,max(1.,2.5*s))*.34+blur(p,8.*s)*.36+blur(p,22.*s)*.42+(h21(p)-.5)/255.;}` }],
    code: `vec3 fx(vec2 p){float u=min(R.x,R.y)/400.,day=L(S(R*.5,max(R.x,R.y)));vec3 k=S(p,1.),b=vec3(0);for(int i=0;i<4;i++)b+=S(p+vec2(i<2?-1.:1.,i%2==0?-1.:1.)*1.3*u,1.6*u);
    k=mix(k,b*.25,.36*M);vec3 g=texture(glowTex,p/R).rgb*vec3(1.05,1.,.96);k=k*(1.-.07*M)+vec3(.026,.021,.024)*M;return 1.-(1.-k)*(1.-min(g*mix(1.9,.55,smoothstep(.12,.6,day)),1.)*M);}` },
  // a real place that looks like a model: only a strip stays sharp, as if seen from very close, and the colors are as bright as fresh paint
  { id: "mini", name: "Miniature world", cat: "Lens", lens: 1, cols: [20, 50, 80], code: `vec3 fx(vec2 p){float b=mix(.21,.05,clamp((R.x/C.x-20.)/60.,0.,1.)),f=smoothstep(b,b+.34,abs(p.y/R.y-.54)),r=f*M*min(R.x,R.y)*.032;vec3 k=S(p,1.);
    if(r>.7){vec3 t=k;float n=1.;for(int i=1;i<30;i++){float j=float(i),d=sqrt(j/29.)*r,a=j*2.39996;vec3 s=S(p+vec2(cos(a),sin(a))*d,r*.42);float w=1.+2.5*smoothstep(.72,1.,L(s));t+=s*w;n+=w;}k=mix(k,t/n,smoothstep(.7,1.6,r));}
    float hi=max(k.r,max(k.g,k.b)),sat=(hi-min(k.r,min(k.g,k.b)))/max(hi,.02);vec3 c=max(mix(vec3(L(k)),k,1.+.75*(1.-sat)*(1.-sat*.5)),0.);c=min(c*1.05+.012,1.); // dull colors get the most, strong ones stay as they are
    c=mix(c,c*c*(3.-2.*c),.45)*vec3(1.03,1.005,.96);return mix(k,c,M);}` },
);
/** Where a spot on the bent picture really is in the camera's picture; both 0-1. Same sums as the fisheye filter above. */
function unbend(x, y, ratio, cols, strength) {
  const hx = ratio / 2, zx = (x - .5) * ratio, zy = y - .5, hd = Math.hypot(hx, .5), t = Math.min(1, Math.max(0, (cols - 20) / 60)), G = hd * 1.02 * (1 - t) + Math.min(hx, .5) * .98 * t;
  const m = Math.min(G, hd), A = Math.max(.001, FISH * strength), r = Math.min(Math.hypot(zx, zy), m) || 1e-6, s = m / Math.tan(m / G * A) * Math.tan(r / G * A) / r; return [.5 + zx * s / ratio, .5 + zy * s];
}
CATS.splice(0, CATS.length, "Digicam", "Lens", "Film", "Movies", "Nostalgia", "Aesthetic", "Modes", "Retro", "Blocks", "Letters", "Print");
/* ---------- filters the color wheel can recolor ---------- */
/* own is the color the filter starts with. "turn" moves every color round the wheel together, "tint" colors a grey picture and keeps its whites, "light" colors the light itself, "mono" makes a colorful picture one color. */
const WHEEL = { amber: ["turn", 35], term: ["turn", 135], rain: ["turn", 137], nv: ["turn", 134], pocket: ["turn", 83], vector: ["turn", 160], synth: ["turn", 336], neon: ["turn", 343], cyber: ["turn", 325],
  riso: ["turn", 352], blueprint: ["turn", 216], n_cyan: ["turn", 207], mac: ["light", 0, 0], sepia: ["tint", 35, .45], nightterm: ["mono", 20, .6], dayterm: ["mono", 200, .6] };
const WHEEL_GLSL = { turn: `float a=max(k.r,max(k.g,k.b)),d=a-min(k.r,min(k.g,k.b)),h=d<.0001?0.:a==k.r?(k.g-k.b)/d:a==k.g?2.+(k.b-k.r)/d:4.+(k.r-k.g)/d;vec3 n=vec3(a)-d*PR[7].z*(1.-hueOf(h/6.+PR[7].y));return n+max(0.,L(k)-L(n))*.35;`,
  tint: `return pow(vec3(L(k)),1.+PR[7].z*1.5*(1.-hueOf(PR[7].y)));`, mono: `return mix(L(k),max(k.r,max(k.g,k.b)),.7)*mix(vec3(1),hueOf(PR[7].y),PR[7].z*.92);`, light: `return L(k)*mix(vec3(1),hueOf(PR[7].y),PR[7].z*.85);` };
for (const id in WHEEL) {
  const f = fxById(id), [kind, h, s = 1] = WHEEL[id];
  for (const m of MODES) if (m.look === f) m.look = { ...f }; // a mode keeps the colors it was made with
  f.wheel = { kind, own: [h, s] }; f.p = Array(32).fill(0);
  f.code = f.code.replace("vec3 fx(vec2 p)", "vec3 fx0(vec2 p)") + `
vec3 hueOf(float h){return clamp(abs(fract(h+vec3(0.,2./3.,1./3.))*6.-3.)-1.,0.,1.);}
vec3 fx(vec2 p){vec3 k=clamp(fx0(p),0.,1.);if(PR[7].x<.5)return k;${WHEEL_GLSL[kind]}}`;
}
/** Gives a filter a color, [hue 0-360, strength 0-1], or its own one back. Anything unusable counts as its own. */
function setTone(f, t) {
  t = Array.isArray(t) && t.length === 2 && t.every(Number.isFinite) ? [((t[0] % 360) + 360) % 360, Math.min(1, Math.max(0, t[1]))] : null;
  f.tone = t; f.p32 ??= new Float32Array(32); f.p32.set(t ? [1, (t[0] - (f.wheel.kind === "turn" ? f.wheel.own[0] : 0)) / 360, t[1], 0] : [0, 0, 0, 0], 28);
}

const ALL = [...MODES, ...FX];
