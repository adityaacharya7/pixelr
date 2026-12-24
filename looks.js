"use strict";
/* Aesthetic filters, extra retro effects, and ready-made modes. Loaded after effects.js. */
const SOFT = `float u=R.x/400.;vec2 v=p/R;`;
const GRAIN = a => `k+=(vn(p/u*1.5+fract(T*.37)*50.)-.5)*${a};`;
const VIG = a => `k*=1.-${a}*pow(length(v-.5)*1.25,3.);`;
const STAMP = `float bx(vec2 q,vec2 c,vec2 h){vec2 d=abs(q-c)-h;return smoothstep(.03,-.03,max(d.x,d.y));}
float seg(vec2 q,int n){int B[10]=int[10](63,6,91,79,102,109,125,7,127,111);int b=B[n];float r=0.;
if((b&1)>0)r+=bx(q,vec2(.5,.06),vec2(.33,.05));if((b&2)>0)r+=bx(q,vec2(.92,.28),vec2(.08,.17));if((b&4)>0)r+=bx(q,vec2(.92,.72),vec2(.08,.17));if((b&8)>0)r+=bx(q,vec2(.5,.94),vec2(.33,.05));
if((b&16)>0)r+=bx(q,vec2(.08,.72),vec2(.08,.17));if((b&32)>0)r+=bx(q,vec2(.08,.28),vec2(.08,.17));if((b&64)>0)r+=bx(q,vec2(.5,.5),vec2(.33,.05));return min(r,1.);}
float stamp(vec2 p){float w=min(R.x,R.y)*.03,a=w*1.45;vec2 z=p-vec2(R.x-a*8.-w*1.6,R.y-w*4.);if(z.x<0.||z.y<0.||z.y>w*1.8||z.x>a*8.)return 0.;
int i=int(z.x/a);vec2 q=vec2((z.x-float(i)*a)/w,z.y/(w*1.8));if(q.x>1.||i==2||i==5)return 0.;float n=i<2?D.x:i<5?D.y:D.z;int d=int(n+.5);d=(i%3==0)?(d/10)%10:d%10;return seg(q,d);}`;

FX.push(
  { id: "golden", name: "Golden hour", cat: "Aesthetic", code: `vec3 fx(vec2 p){${SOFT}vec3 k=S(p,1.),b=S(p,24.*u);float l=L(k);k=mix(k,1.-(1.-k)*(1.-b*b),.35);k*=mix(vec3(1.02,.90,.86),vec3(1.14,1.0,.74),l);
    k+=vec3(.55,.28,.06)*.75*smoothstep(1.05,0.,length((v-vec2(.95,.05))*vec2(1.,.9)));k=mix(vec3(L(k)),k,1.1);${GRAIN(".03")}${VIG(".35")}return k;}` },
  { id: "dreamy", name: "Dreamy", cat: "Aesthetic", code: `vec3 fx(vec2 p){${SOFT}vec3 k=S(p,1.6*u),b=S(p,14.*u),w=S(p,40.*u);k=1.-(1.-k*.92)*(1.-b*b*.55)*(1.-w*w*.25);k=mix(vec3(L(k)),k,.9);
    k=k*vec3(.96,.90,.95)+vec3(.075,.05,.085);vec2 g=floor(p/(34.*u)),f=fract(p/(34.*u))-.5;float h=h21(g);vec2 o=(vec2(h21(g+4.),h21(g+9.))-.5)*.6;float d=length(f-o),br=smoothstep(.55,.9,L(S((g+.5+o)*34.*u,6.*u)));
    float tw=.6+.4*sin(T*2.+h*40.);vec2 a=abs(f-o);k+=step(.72,h)*br*tw*(.004/(a.x*a.y*60.+.006))*smoothstep(.32,0.,d)*.8;return k;}` },
  { id: "digicam", name: "2000s digicam", cat: "Aesthetic", code: STAMP + `vec3 fx(vec2 p){${SOFT}vec3 k=S(p,1.);k+=(k-S(p,3.*u))*.9;k=mix(vec3(L(k)),k,1.18)*vec3(.97,1.01,1.07);k=smoothstep(-.04,.90,k);
    k+=(h21(floor(p/u/1.1)+fract(T)*31.)-.5)*.07*(1.2-L(k));float s=stamp(p),g=stamp(p+vec2(1.2*u,0.))+stamp(p-vec2(1.2*u,0.));k=mix(k,vec3(1.,.62,.16),clamp(s+g*.2,0.,1.));return k;}` },
  { id: "party", name: "Party flash", cat: "Aesthetic", code: STAMP + `vec3 fx(vec2 p){${SOFT}vec3 k=S(p,1.2*u);float f=smoothstep(.95,.1,length((v-vec2(.5,.45))*vec2(1.,1.1)));k*=.42+1.05*f;k=k/(k*.28+.76);
    k=k*vec3(1.05,1.,.90)+vec3(.0,.028,.022)*(1.-L(k));k=mix(vec3(L(k)),k,1.2);${GRAIN(".12")}k=mix(k,vec3(1.,.42,.10),stamp(p)*.95);return k;}` },
  { id: "instant", name: "Instant photo", cat: "Aesthetic", code: `vec3 fx(vec2 p){${SOFT}float m=min(R.x,R.y)*.055,b=min(R.x,R.y)*.20;vec2 I=R-vec2(2.*m,m+b),q=(p-m)/I;
    if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return vec3(.955,.945,.92)*(.975+.04*vn(p/u*1.2));vec2 z=R*.5+(q-.5)*I*min(R.x/I.x,R.y/I.y);vec3 k=S(z,1.3*u);k=mix(k,S(z,10.*u),.15);k=mix(vec3(L(k)),k,.86);
    k=vec3(.07,.085,.10)+k*vec3(.93,.90,.80);k=mix(k,smoothstep(0.,1.,k),.4);vec2 e=min(q,1.-q)*I;k*=.80+.20*smoothstep(0.,22.*u,min(e.x,e.y));k+=vec3(.10,.05,.0)*(1.-q.y)*.6;${GRAIN(".05")}return k;}` },
  { id: "cinema", name: "Movie still", cat: "Aesthetic", code: `vec3 fx(vec2 p){${SOFT}vec3 k=S(p,1.);float l=L(k);k=mix(k,smoothstep(0.,1.,k),.55);k+=mix(vec3(-.05,.035,.075),vec3(.075,.018,-.065),smoothstep(.12,.72,l));
    k=mix(vec3(L(k)),k,1.05);k+=S(p,18.*u)*S(p,18.*u)*vec3(.10,.07,.04);${GRAIN(".045")}${VIG(".5")}return k;}` },
  { id: "cyber", name: "Neon night", cat: "Aesthetic", code: `vec3 fx(vec2 p){${SOFT}vec3 k=S(p,1.);float l=L(k);vec3 t=mix(vec3(.04,.05,.22),vec3(.10,.65,.86),smoothstep(.05,.5,l));t=mix(t,vec3(1.,.45,.80),smoothstep(.38,.78,l));t=mix(t,vec3(1.,.93,.97),smoothstep(.78,1.,l));
    k=mix(k*k*1.25,t,.62);vec3 b=S(p,20.*u);k+=b*b*vec3(.38,.08,.42)*.8;${VIG(".6")}return k;}` },
  { id: "matcha", name: "Matcha", cat: "Aesthetic", code: `vec3 fx(vec2 p){${SOFT}vec3 k=S(p,1.);k=mix(vec3(L(k)),k,.78);k=pow(k,vec3(.88));k=k*vec3(.90,.95,.83)+vec3(.045,.075,.055);float g=max(0.,k.g-max(k.r,k.b));k+=g*vec3(.25,.05,.1);${GRAIN(".045")}return k;}` },
  { id: "pastel", name: "Pastel", cat: "Aesthetic", code: `vec3 fx(vec2 p){${SOFT}vec3 k=S(p,1.2*u);float l=L(k);k=mix(vec3(l),k,.82);k=.30+k*.70;k*=mix(vec3(.95,.93,1.05),vec3(1.05,.97,.98),l);k=mix(k,k*mix(vec3(1.05,.95,1.02),vec3(.95,1.01,1.06),v.y),.7);return k;}` },
  { id: "ruby", name: "Cherry", cat: "Aesthetic", code: `vec3 fx(vec2 p){${SOFT}vec3 k=S(p,1.);float l=L(k),r=clamp((k.r-max(k.g,k.b))*3.,0.,1.);k=mix(mix(vec3(l),k,.45),k*vec3(1.12,.82,.92),r);k=mix(k,smoothstep(0.,1.,k),.5)*vec3(1.05,.94,.97)+vec3(.035,.0,.018);${GRAIN(".04")}${VIG(".4")}return k;}` },
  { id: "lomo", name: "Toy camera", cat: "Aesthetic", code: `vec3 fx(vec2 p){${SOFT}vec2 d=(v-.5)*3.*u;vec3 k=vec3(S(p+d,1.).r,S(p,1.).g,S(p-d,1.).b);k=vec3(smoothstep(.03,.92,k.r),smoothstep(.0,.96,k.g),k.b*.72+.13);k=mix(vec3(L(k)),k,1.35);${GRAIN(".06")}${VIG("1.25")}return k;}` },
  { id: "leak", name: "Light leak", cat: "Aesthetic", live: 1, code: `vec3 fx(vec2 p){${SOFT}vec3 k=S(p,1.);k=mix(vec3(L(k)),k,.9)*vec3(1.,.94,.86)+vec3(.05,.03,.03);float n=vn(vec2(v.y*2.2+T*.22,T*.16)),m=vn(vec2(v.y*3.-T*.19,7.+T*.13));
    float a=smoothstep(.12+.42*n,0.,v.x),b=smoothstep(.92-.38*m,1.05,v.x);k=1.-(1.-k)*(1.-vec3(1.,.42,.08)*a*.95)*(1.-vec3(1.,.20,.30)*b*.85);k+=vec3(.9,.7,.3)*pow(a,4.)*.4;${GRAIN(".05")}return k;}` },
  { id: "prism", name: "Prism", cat: "Aesthetic", code: `vec3 fx(vec2 p){${SOFT}vec2 c=v-.5;float r=length(c),w=smoothstep(.18,.62,r);vec2 d=c*R*.14*w;vec3 k=S(p,1.);vec3 g=vec3(S(p-d*1.25,1.5*u).r,S(p-d,1.5*u).g,S(p-d*.75,1.5*u).b);k=mix(k,max(k,g),w*.75);
    float a=atan(c.y,c.x)*2.+r*9.;vec3 h=.5+.5*cos(a+vec3(0.,2.1,4.2));k+=h*h*w*.24*smoothstep(.95,.5,r);return k;}` },
  { id: "noir", name: "Noir", cat: "Aesthetic", code: `vec3 fx(vec2 p){${SOFT}vec3 c=S(p,1.);float l=dot(c,vec3(.42,.46,.12));l+=(l-L(S(p,12.*u)))*.35;l=smoothstep(.06,.88,l);vec3 k=vec3(l)*vec3(1.,.99,.965);${GRAIN(".10")}${VIG(".8")}return k;}` },
  { id: "sepia", name: "Old album", cat: "Aesthetic", code: `vec3 fx(vec2 p){${SOFT}float l=L(S(p,1.5*u));l=.10+l*.83;vec3 k=mix(vec3(.17,.10,.06),vec3(.97,.90,.75),l);k*=.94+.10*vn(p/u*.03)+.05*vn(p/u*.4);
    float s=vn(p/u*.021+3.);k=mix(k,k*vec3(.93,.82,.62),smoothstep(.62,.8,s)*.5);vec2 e=min(p,R-p);float d=min(e.x,e.y)+5.*u*vn(p/u*.12);k=mix(vec3(.94,.89,.78),k,smoothstep(9.*u,11.*u,d));${VIG(".3")}return k;}` },
  { id: "infra", name: "Infrared", cat: "Aesthetic", code: `vec3 fx(vec2 p){${SOFT}vec3 k=S(p,1.);vec3 w=S(p,3.*u);float f=smoothstep(.02,.22,(w.g-max(w.r*.94,w.b))/(w.g+.04)),l=clamp(L(k)*1.7+.08,0.,1.);vec3 z=mix(vec3(.55,.12,.32),vec3(1.,.74,.82),smoothstep(.08,.6,l));k=mix(k*vec3(.98,.95,1.04),z,f);k+=S(p,16.*u)*S(p,16.*u)*.14;${GRAIN(".05")}return k;}` },

  { id: "vector", name: "Vector arcade", cat: "Retro", code: `vec3 fx(vec2 p){float u=R.x/400.;float e=smoothstep(.22,.7,E(p,1.*u)),g=E(p,5.*u);vec3 c=S(p,4.*u);c/=max(max(c.r,max(c.g,c.b)),.12);c=mix(c*c,vec3(.25,1.,.75),.35);return c*e+c*g*.38+vec3(1.)*pow(e,4.)*.35+vec3(.01,.015,.03);}` },
  { id: "super8", name: "Home movie", cat: "Retro", live: 1, code: `vec3 fx(vec2 p){float u=R.x/400.,t=floor(T*18.);vec2 v=p/R;p+=(vec2(h21(vec2(t,1.)),h21(vec2(t,2.)))-.5)*2.6*u;vec3 k=mix(S(p,1.8*u),S(p,9.*u),.2);k=mix(vec3(L(k)),k,1.12)*vec3(1.10,.96,.74)+vec3(.05,.025,.02);
    k*=.93+.12*h21(vec2(t,5.));k+=(vn(p/u*.9+t*7.)-.5)*.16;float x=h21(vec2(floor(t/7.),3.))*R.x;k+=.22*smoothstep(1.2*u,0.,abs(p.x-x))*step(.5,h21(vec2(t,8.)));k+=vec3(.9,.35,.08)*smoothstep(.35,0.,v.x+.25*vn(vec2(T*1.5,v.y*2.)))*step(.72,vn(vec2(T*.9,2.)));
    vec2 q=abs(v-.5)*R-(R*.5-vec2(26.,26.)*u);float d=length(max(q,0.))-22.*u+vn(p/u*.3)*1.5*u;return k*(1.-.6*pow(length(v-.5)*1.25,3.))*smoothstep(1.5*u,-1.5*u,d);}` },
  { id: "webcam", name: "Dial-up web", cat: "Retro", snap: "cell", cols: [70, 150, 260], code: `vec3 fx(vec2 p){${CELL}vec3 k=K(m);vec2 b=(floor(c/8.)+.5)*8.*C;vec3 z=S(b,C.x*8.);k=mix(k,L(k)+(z-L(z))*1.15,.7);float n=(h21(floor(c/8.))-.5)*.05;return floor((k+n)*5.+bayer(c))/5.;}` },
  { id: "amber", name: "Amber monitor", cat: "Retro", snap: "cell", cols: [70, 150, 260], code: `vec3 fx(vec2 p){${CELL}float l=L(K(m)),o=step(bayer(c),l*1.05);vec3 a=vec3(1.,.62,.08);return a*o*(.72+.28*sin(q.y*3.1416))+a*a*L(S(p,C.x*4.))*.20+vec3(.035,.018,.0);}` },
);
CATS.splice(0, CATS.length, "Modes", "Aesthetic", "Blocks", "Letters", "Retro", "Print");

/* Modes: a filter, an optional look underneath it, and settings that suit a subject.
   shape: 0 full, 1 3:4, 2 1:1, 3 9:16, 4 16:9 */
const fxById = id => FX.find(f => f.id === id);
const MODES = [
  ["portrait", "Portrait", "none", null, { bright: 55, contrast: 47, temp: 55, shadows: 60, vignette: 22, sharp: 12 }, 1],
  ["sunset", "Sunset", "golden", null, { contrast: 54, color: 58, highs: 40, shadows: 56 }],
  ["nightcity", "Night city", "cyber", null, { bright: 58, shadows: 64, contrast: 55, grain: 12 }],
  ["food", "Food", "none", null, { bright: 56, contrast: 55, color: 64, temp: 57, sharp: 32 }, 2],
  ["travel", "Travel", "cinema", null, { color: 60, sharp: 24, highs: 42 }, 4],
  ["street", "Street", "noir", null, { contrast: 56, sharp: 34, grain: 20 }],
  ["pet", "Pets", "none", null, { bright: 56, color: 57, shadows: 64, sharp: 44 }],
  ["flatlay", "Outfit", "matcha", null, { bright: 56, fade: 14 }, 1],
  ["hero", "Block sunset", "craft", "golden", { color: 60 }],
  ["portraitart", "Wall painting", "painting", "cinema", { color: 56 }, 2],
  ["musicvideo", "Music video", "vhs", "cyber", { bright: 56 }, 4],
  ["album", "Album cover", "riso", null, { contrast: 60 }, 2],
  ["manga", "Manga page", "news", "noir", { bright: 60, contrast: 62, sharp: 40 }, 1],
  ["arcade", "Game select", "bit16", "cyber", { color: 60 }, 2],
].map(([id, name, base, look, adj, shape]) => ({ ...fxById(base), id: "m_" + id, name, cat: "Modes", look: look && fxById(look), adj, shape }));
