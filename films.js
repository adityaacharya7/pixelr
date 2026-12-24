"use strict";
/* Digicams, films and old prints. Loaded after looks.js. Each group shares one shader, and a look is
   just a set of numbers (PR), so adding one is a single line. */

/* ---------- films ---------- */
const FILM = `vec3 fx(vec2 p){${SOFT}vec3 k=S(p,1.+PR[3].w*u);float y=L(S(p,16.*u))*.6+L(S(p,40.*u))*.4;
  k+=vec3(1.,.30,.10)*PR[2].w*smoothstep(.5,1.,y)*(1.-k*.8);k=mix(k,k.bgr,PR[6].y);
  float g=max(0.,k.g-max(k.r,k.b)),b=max(0.,k.b-max(k.r,k.g)),r=max(0.,k.r-max(k.g,k.b));k+=g*PR[5].xyz+vec3(0.,b*PR[5].w+r*PR[6].x,0.);
  k=clamp(k,0.,1.);k=mix(k,vec3(dot(k,PR[4].rgb)),PR[4].w);k=clamp(mix(vec3(L(k)),k,PR[1].w),0.,1.);
  float c=PR[0].w;k=c>0.?mix(k,smoothstep(0.,1.,k),c):mix(k,.5+(k-.5)*.6,-c);k=pow(clamp(k,0.,1.),PR[2].rgb);k=PR[0].rgb+k*(PR[1].rgb-PR[0].rgb);
  float l=L(k);vec2 z=p/u*1.7/PR[3].y+fract(T*.37)*50.;vec3 n=vec3(vn(z),vn(z+31.),vn(z+67.))-.5;n=mix(n,n.rrr,max(.45,PR[4].w));k+=n*PR[3].x*(.45+2.2*l*(1.-l));${VIG("PR[3].z")}return k;}`;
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

/* ---------- digicams ---------- */
const DIGI = STAMP + `float ln(float d,float t){return smoothstep(t,t*.4,abs(d));}
  float hud(vec2 p){float m=min(R.x,R.y),t=.0055*m;vec2 a=abs(p-R*.5),h=vec2(.17,.13)*m;float d=max(a.x-h.x,a.y-h.y),r=ln(d,t)*step(h.x*.55,a.x)*step(h.y*.5,a.y);
    r+=step(max(a.x,a.y),t*.5)*0.+ln(a.x,t*.7)*step(a.y,.018*m)+ln(a.y,t*.7)*step(a.x,.018*m);vec2 b=p-vec2(.06*m,R.y-.085*m),q=b/m;
    if(q.x>-.01&&q.x<.1&&q.y>-.01&&q.y<.05){vec2 e=abs(q-vec2(.036,.019))-vec2(.036,.019);r+=ln(max(e.x,e.y),.005);r+=step(.074,q.x)*step(q.x,.081)*step(.011,q.y)*step(q.y,.027);r+=step(.009,q.x)*step(q.x,.063)*step(.009,q.y)*step(q.y,.029)*step(.25,fract((q.x-.009)/.018));}return min(r,1.);}
  vec3 fx(vec2 p){${SOFT}float s=PR[2].x>0.?max(1.,min(R.x,R.y)/PR[2].x):1.;vec3 k=S(p,s*1.15);k+=(k-S(p,s*2.6+1.2*u))*PR[1].y;
    if(PR[2].y>0.){vec2 m=(floor(p/(8.*s))+.5)*8.*s;vec3 z=S(m,8.*s);k=mix(k,L(k)+(z-L(z))*1.05,PR[2].y);k+=(L(z)-L(k))*PR[2].y*.13*(.5+h21(m));}
    vec3 w=S(p,5.*u),b=S(p,18.*u);k+=vec3(.42,.08,.75)*max(0.,L(w)-L(k))*smoothstep(.6,.95,L(w))*PR[2].w*2.;k=1.-(1.-clamp(k,0.,1.))*(1.-b*b*PR[4].w);
    if(PR[5].y>0.){float a=0.;for(int i=0;i<8;i++)a+=smoothstep(.86,1.,L(S(vec2(p.x,(float(i)+.5)/8.*R.y),5.*u)));k+=vec3(.75,.6,1.)*min(a*.12,.5)*PR[5].y;}
    k*=PR[0].rgb;float f=smoothstep(1.,.1,length((v-vec2(.5,.45))*vec2(1.,1.1)));k*=mix(1.,.36+1.2*f,PR[3].x);k*=PR[2].z;
    k=mix(vec3(L(k)),k,PR[0].w);k=clamp(k,0.,1.);float c=PR[1].x;k=c>0.?mix(k,smoothstep(0.,1.,k),c):mix(k,.5+(k-.5)*.6,-c);k=PR[4].rgb+k*(1.-PR[4].rgb);
    float l=L(k),z=max(s,1.1*u);vec2 q=p/z+fract(T)*31.;k+=(h21(floor(q))-.5)*PR[1].z*(1.15-l);k+=(vec3(vn(q*.33),vn(q*.33+50.),vn(q*.33+90.))-.5)*PR[1].w*(1.2-l);
    if(PR[5].z>0.)k=floor(k*PR[5].z+bayer(floor(p/z)))/PR[5].z;if(PR[5].x>0.)k*=1.-PR[5].x*step(.5,fract(p.y/(3.2*u)));${VIG("PR[3].y")}
    float o=PR[3].z;if(o>0.){float d=stamp(p),g=stamp(p+vec2(1.4*u,0.))+stamp(p-vec2(1.4*u,0.));vec3 t=o<1.5?vec3(1.,.58,.12):o<2.5?vec3(1.,.92,.35):vec3(.96);k=mix(k,t,clamp(d+g*.22,0.,1.));}if(PR[3].w>0.)k=mix(k,vec3(.97),hud(p)*.92);return k;}`;
const digi = (id, name, o) => { const { wb = [1, 1, 1], sat = 1, con = .1, sharp = .5, noise = .04, chroma = .03, res = 0, jpeg = 0, gain = 1, fringe = .4, flash = 0, vig = 0, date = 0, hud = 0, lift = [0, 0, 0], bloom = 0, lines = 0, smear = 0, depth = 0 } = o;
  return { id: "d_" + id, name, cat: "Digicam", code: DIGI, p: [...wb, sat, con, sharp, noise, chroma, res, jpeg, gain, fringe, flash, vig, date, hud, ...lift, bloom, lines, smear, depth], ...(o.live ? { live: 1 } : {}) }; };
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
const PRINT = STAMP + `float rb(vec2 p,vec2 c,vec2 h,float r){vec2 d=abs(p-c)-h+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
  vec3 fx(vec2 p){${SOFT}float M=min(R.x,R.y),m=PR[0].x*M,e=PR[0].y*M;vec2 I=R-vec2(2.*m,2.*m+e),ce=vec2(R.x*.5,m+I.y*.5);vec3 pa=PR[1].rgb*(.975+.045*vn(p/u*1.1));float d=rb(p,ce,I*.5,PR[0].z*M);
    vec2 q=(p-m)/I,z=R*.5+(q-.5)*I*min(R.x/I.x,R.y/I.y);vec3 k=S(z,1.+PR[5].w*u);k=mix(k,S(z,12.*u),.12*step(.01,PR[5].w));
    float f=smoothstep(1.,.1,length((q-vec2(.5,.45))*vec2(1.,1.1)));k*=mix(1.,.42+1.12*f,PR[4].z);k=clamp(mix(vec3(L(k)),k,PR[2].w),0.,1.);float c=PR[3].w;k=c>0.?mix(k,smoothstep(0.,1.,k),c):mix(k,.5+(k-.5)*.6,-c);
    k=PR[2].rgb+k*(PR[3].rgb-PR[2].rgb);k*=1.-PR[4].y*pow(length(q-.5)*1.25,3.);k+=PR[6].x*vec3(.16,.07,-.03)*(vn(z/u*.012+4.)-.35);
    k+=(vn(z/u*1.5+fract(T*.37)*50.)-.5)*PR[4].x;
    if(PR[6].y>0.){vec2 a=z/u;float o=0.;for(int i=0;i<2;i++){float g=i==0?26.:61.;vec2 j=floor(a/g),w=fract(a/g)-.5;float h=h21(j+float(i)*17.);vec2 t=(vec2(h21(j+3.),h21(j+8.))-.5)*.7;w=rot(h21(j+21.)*6.28)*(w-t);o+=step(.72,h)*smoothstep(1.,.5,length(w*g*vec2(h>.93?.13:1.,1.))/.9);}
      float s=h21(vec2(floor(a.x*.8),2.));o+=step(.992,s)*step(.5,vn(vec2(a.y*.02,s*90.)))*.45;k+=min(o,1.)*.5*PR[6].y;}
    if(PR[6].z>0.){float a=p.x/R.x+(vn(vec2(p.y/u*.05,1.))-.5)*.015-.47,b=p.y/R.y+(vn(vec2(p.x/u*.05,7.))-.5)*.012-.55,w=1.6*u/R.x;
      float n=smoothstep(w*2.4,0.,abs(a))*(.35+.65*vn(p/u*.35))+smoothstep(w*2.4*R.x/R.y,0.,abs(b))*(.35+.65*vn(p/u*.35+9.));k=mix(k,vec3(.93,.90,.84),clamp(n,0.,1.)*PR[6].z*.85);k*=1.-.14*PR[6].z*smoothstep(.05,0.,a)*step(0.,a);k*=1.+.07*PR[6].z*step(b,0.);}
    if(PR[4].w>0.)k=mix(k,PR[5].rgb,stamp(p-vec2(-m,-m*1.-e)*1.)*.92);
    if(PR[6].w>0.){vec2 g=abs(p-ce)-I*.5;float t=.13*M;if(g.x+g.y>-t&&max(g.x,g.y)<.018*M)return vec3(.13,.12,.12)*(1.+.25*vn(p/u))*(1.-.35*smoothstep(-t+2.*u,-t,g.x+g.y));pa*=1.-.35*smoothstep(7.*u,0.,d);}
    k*=1.-.22*smoothstep(-5.*u,0.,d)*step(.001,m);return mix(k,pa,smoothstep(-.6*u,.6*u,d)*step(.001,m));}`;
const print = (id, name, o) => { const { edge = .045, foot = 0, round = 0, paper = [.955, .945, .92], lift = [.06, .05, .05], hi = [.98, .95, .9], sat = .9, con = 0, grain = .06, vig = .1, flash = 0, date, soft = .4, blotch = 0, dust = 0, fold = 0, corners = 0 } = o;
  return { id: "n_" + id, name, cat: "Nostalgia", code: PRINT, p: [edge, foot, round, 0, ...paper, 0, ...lift, sat, ...hi, con, grain, vig, flash, date ? 1 : 0, ...(date || [0, 0, 0]), soft, blotch, dust, fold, corners] }; };
FX.push(
  print("disposable", "Disposable", { edge: 0, lift: [.03, .055, .05], hi: [1, .97, .86], sat: 1.15, con: .4, flash: .75, grain: .15, vig: .5, date: [1, .45, .12], soft: .8 }),
  print("print90", "1990s print", { edge: .035, lift: [.045, .03, .045], hi: [1, .97, .91], sat: 1.08, con: .28, grain: .06, date: [1, .32, .12] }),
  print("print80", "1980s print", { edge: .045, round: .035, lift: [.11, .05, .075], hi: [1, .93, .80], sat: .92, con: .02, grain: .07, blotch: .4, soft: .7 }),
  print("print70", "1970s print", { edge: .05, round: .055, paper: [.95, .92, .84], lift: [.14, .075, .04], hi: [1, .87, .60], sat: .80, con: -.05, grain: .08, blotch: .8, soft: .9 }),
  print("print60", "1960s snapshot", { edge: .06, paper: [.95, .93, .87], lift: [.08, .09, .10], hi: [.97, .95, .82], sat: .66, con: .05, grain: .08, blotch: .5, dust: .5, soft: .8 }),
  print("folded", "Folded pix", { edge: .035, paper: [.92, .88, .79], lift: [.11, .08, .06], hi: [.95, .88, .72], sat: .62, con: .05, grain: .09, blotch: .9, dust: .9, fold: 1, soft: .8 }),
  print("corners", "Pix album", { edge: .085, paper: [.36, .30, .24], lift: [.07, .055, .05], hi: [.97, .92, .81], sat: .80, con: .1, grain: .06, corners: 1, blotch: .4 }),
  print("dusty", "Dusty scan", { edge: 0, lift: [.08, .06, .075], hi: [.97, .93, .86], sat: .85, con: .12, grain: .12, dust: 1.3, vig: .3, blotch: .6 }),
  { id: "n_booth", name: "Pix booth", cat: "Nostalgia", code: `vec3 fx(vec2 p){${SOFT}float m=.028*min(R.x,R.y);vec2 I=(R-3.*m)*.5,c=floor((p-m*.5)/(I+m)),q=(p-m-c*(I+m))/I;if(min(q.x,q.y)<0.||max(q.x,q.y)>1.)return vec3(.95,.945,.93)*(.98+.03*vn(p/u));
    float h=c.x+c.y*2.;vec2 z=(q-.5)*(.92-.05*h)+.5+vec2(.02,-.015)*(h-1.5);if(mod(h,3.)>1.5)z.x=1.-z.x;z*=R;float l=dot(S(z,1.3*u),vec3(.36,.5,.14));l=smoothstep(.02,.92,l*(1.04+.05*sin(h*2.4)));vec3 k=vec3(.05,.045,.05)+l*vec3(.92,.91,.88);k*=1.-.45*pow(length(q-.5)*1.25,3.);k+=(vn(p/u*1.5)-.5)*.09;return k;}` },
  { id: "n_strip", name: "Film strip", cat: "Nostalgia", code: `vec3 fx(vec2 p){${SOFT}bool t=R.y>=R.x;vec2 z=t?p.yx:p,A=t?R.yx:R;float w=A.y,e=min(z.y,w-z.y)/w,pi=w*.088;vec3 b=vec3(.055,.04,.035);if(e<.115){float x=(fract(z.x/pi)-.5)*pi;vec2 d=abs(vec2(x,(e-.058)*w))-vec2(.021,.027)*w+.007*w;float s=length(max(d,0.))-.007*w;
      b+=vec3(.75,.32,.05)*step(e,.013)*step(.4,e*140.)*step(.62,h21(vec2(floor(z.x/(w*.012)),floor(z.x/(w*.5)))))*.9;return mix(vec3(.93,.92,.89),b,smoothstep(-.5*u,.5*u,s));}
    if(z.x<.012*w||A.x-z.x<.012*w)return b;vec3 k=S(p,1.1*u);k=mix(vec3(L(k)),k,1.1);k=mix(k,smoothstep(0.,1.,k),.35)*vec3(1.,.96,.88)+vec3(.03,.025,.03);${GRAIN(".08")}return k*smoothstep(.115,.119,e);}` },
  { id: "n_mount", name: "Slide mount", cat: "Nostalgia", code: `vec3 fx(vec2 p){${SOFT}float M=min(R.x,R.y);vec2 h=R*.5-vec2(.13)*M,d=abs(p-R*.5)-h+.02*M;float s=length(max(d,0.))+min(max(d.x,d.y),0.)-.02*M;vec3 c=vec3(.90,.885,.84)*(.95+.07*vn(p/u*.7)+.03*vn(p/u*.08));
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
CATS.splice(0, CATS.length, "Digicam", "Film", "Nostalgia", "Aesthetic", "Modes", "Retro", "Blocks", "Letters", "Print");
const ALL = [...MODES, ...FX];
