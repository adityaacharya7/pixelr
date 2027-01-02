"use strict";
/* Pixelr effects engine. Every effect is a small GLSL function fx(p),
   where p is the pixel position from the top left. To add one, append to FX. */

const GLSL_HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2DArray;precision highp sampler3D;
uniform sampler2D src,chars,glowTex;uniform sampler2DArray blocks,emoji;uniform sampler3D blockLut,emojiLut;
uniform vec4 PR[8],ST[6],PA[2];uniform vec2 R,C;uniform float T,F,X,M,flareAmt;out vec4 outc;
float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 S(vec2 p,float w){return textureLod(src,p/R,log2(max(w,1.))).rgb;}
vec3 K(vec2 m){vec3 a=S(m,C.x*.7);return clamp(a+(a-S(m,C.x*3.))*.4,0.,1.);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// where this moment's grain is taken from: a random spot 24 times a second. Adding time itself would make the grain slide across the picture
vec2 jit(){float t=floor(T*24.);return floor(vec2(h21(vec2(t,3.7)),h21(vec2(t+.5,71.3)))*vec2(509.,521.));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1)),f.x),f.y);}
float b2(vec2 a){a=floor(a);return fract(a.x/2.+a.y*a.y*.75);}
float b4(vec2 a){return b2(.5*a)*.25+b2(a);}
float bayer(vec2 a){return b4(.5*a)*.25+b2(a)+.0078;}
float E(vec2 p,float w){float a=L(S(p+vec2(-w,-w),w)),b=L(S(p+vec2(0,-w),w)),c=L(S(p+vec2(w,-w),w)),d=L(S(p+vec2(-w,0),w)),e=L(S(p+vec2(w,0),w)),f=L(S(p+vec2(-w,w),w)),g=L(S(p+vec2(0,w),w)),h=L(S(p+vec2(w,w),w));
return length(vec2(c+2.*e+h-a-2.*d-f,f+2.*g+h-a-2.*b-c));}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float ink(vec2 p,int slot){ivec2 q=ivec2(p-floor(p/C)*C);return texelFetch(chars,ivec2(slot%16,slot/16)*ivec2(C)+q,0).r;}
float glyph(vec2 p,float g){return ink(p,int(clamp(g,0.,.999)*64.));}
float dots(vec2 p,float s,float a,float v){vec2 q=rot(a)*p/s;float d=length(fract(q)-.5),r=sqrt(clamp(v,0.,1.))*.72,w=1./s;return smoothstep(r+w,r-w,d);}
// sideways streaks from bright lights, like an anamorphic film lens
vec3 lensFlare(vec2 p){float j=h21(p),s=0.;vec3 t=vec3(0);for(int i=0;i<14;i++){float d=(float(i)+j)/14.;d=d*d*.42*R.x;float w=1.-float(i)/14.;
for(int k=0;k<2;k++){vec3 a=S(p+vec2(k==0?d:-d,0),R.x/110.);float b=max(0.,L(a)-.74)/.26;t+=a*b*b*w;}}
return min(t*vec3(.20,.38,.68),1.)*flareAmt;}
// the color of a photo's frame at p: the filter's own, or the one chosen in prints.js. PA is color and kind, then the second color
vec3 paper(vec2 p,vec3 own){int k=int(PA[0].w+.5);if(k==0)return own;if(k==1)return PA[0].rgb;float m=min(R.x,R.y),t=k==2?(p.x/R.x+p.y/R.y)*.5:k==3?step(.5,fract((p.x+p.y)/(m*.08))):mod(floor(p.x/(m*.0275))+floor(p.y/(m*.0275)),2.);return mix(PA[0].rgb,PA[1].rgb,t);}
// the date stamp, in the digits of an old camera. ST is place, digit width and turn; color and length; then 16 characters (see prints.js)
float stBar(vec2 q,vec2 c,vec2 h){vec2 d=abs(q-c)-h;return smoothstep(.03,-.03,max(d.x,d.y));}
float stAt(vec2 p){float w=ST[0].z;vec2 z=p-ST[0].xy;if(ST[0].w>.5)z=vec2(z.y,w*1.8-z.x);float a=w*1.45;if(z.x<0.||z.y<0.||z.y>w*1.8)return 0.;int i=int(z.x/a);if(i>=int(ST[1].w+.5))return 0.;
vec2 q=vec2((z.x-float(i)*a)/w,z.y/(w*1.8));int n=int(ST[2+i/4][i%4]+.5);if(q.x>1.||n==10)return 0.;if(n==11)return stBar(q,vec2(.7,.14),vec2(.08,.14));if(n==12)return stBar(q,vec2(.5,.3),vec2(.1,.06))+stBar(q,vec2(.5,.7),vec2(.1,.06));
int B[10]=int[10](63,6,91,79,102,109,125,7,127,111);int b=B[n];float r=0.;
if((b&1)>0)r+=stBar(q,vec2(.5,.06),vec2(.33,.05));if((b&2)>0)r+=stBar(q,vec2(.92,.28),vec2(.08,.17));if((b&4)>0)r+=stBar(q,vec2(.92,.72),vec2(.08,.17));if((b&8)>0)r+=stBar(q,vec2(.5,.94),vec2(.33,.05));
if((b&16)>0)r+=stBar(q,vec2(.08,.72),vec2(.08,.17));if((b&32)>0)r+=stBar(q,vec2(.08,.28),vec2(.08,.17));if((b&64)>0)r+=stBar(q,vec2(.5,.5),vec2(.33,.05));return min(r,1.);}
`;
const CELL = `vec2 c=floor(p/C),m=(c+.5)*C,q=(p-c*C)/C;`;
const rgb = h => [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16));
const pick = hexes => { hexes = hexes.split(" "); const n = hexes.length;
  return `vec3 pick(vec3 k){vec3 P[${n}]=vec3[${n}](${hexes.map(h => `vec3(${rgb(h).map(v => (v / 255).toFixed(3))})`)});
  float d=9.;vec3 r=k;for(int i=0;i<${n};i++){vec3 e=(P[i]-k)*vec3(.8,1.,.65);float x=dot(e,e);if(x<d){d=x;r=P[i];}}return r;}`; };
const ramp = hexes => { hexes = hexes.split(" "); const n = hexes.length;
  return `vec3 ramp(float v){vec3 P[${n}]=vec3[${n}](${hexes.map(h => `vec3(${rgb(h).map(x => (x / 255).toFixed(3))})`)});
  v=clamp(v,0.,1.)*${(n - 1).toFixed(1)};int i=min(int(v),${n - 2});return mix(P[i],P[i+1],v-float(i));}`; };

const NES = "000000 fcfcfc 7c7c7c bcbcbc a81000 f83800 f87858 fca044 f8b800 503000 ac7c00 f0d0b0 00a800 b8f818 006800 0058f8 3cbcfc a4e4fc 0000bc 6844fc d800cc f878f8 881400 008888";
const C64 = "000000 ffffff 813338 75cec8 8e3c97 56ac4d 2e2c9b edf171 8e5029 553800 c46c71 4a4a4a 7b7b7b a9ff9f 706deb b2b2b2";

/* cols: [fewest, default, most] cells across. snap: "block" keeps 16px textures sharp,
   "cell" uses whole-pixel cells, "text" is for letters. No snap = continuous. */
const FX = [
  { id: "none", name: "Original", cat: "Blocks", code: `vec3 fx(vec2 p){return S(p,1.);}` },
  { id: "craft", name: "Block world", cat: "Blocks", snap: "block", cols: [20, 64, 120], code: `vec3 fx(vec2 p){${CELL}
    vec3 k=K(m);k=clamp(k+(bayer(c)-.5)*.035,0.,1.);float b=floor(texture(blockLut,k).r*255.+.5);
    vec3 t=textureLod(blocks,vec3(q,b),max(0.,log2(16./C.x))).rgb,a=textureLod(blocks,vec3(.5,.5,b),4.).rgb;
    if(X>.5)return t; // a loaded pack is shown exactly as drawn
    t*=clamp(mix(1.,(L(k)+.04)/(L(a)+.04),.4),.6,1.5);
    vec2 e=step(1.-1.01/16.,q);return t*(1.-.16*max(e.x,e.y));}` },
  { id: "painting", name: "Block painting", cat: "Blocks", snap: "cell", cols: [18, 40, 80], code: `vec3 fx(vec2 p){${CELL}
    vec2 n=max(floor(R/C+.01),vec2(3));float r=h21(c+3.);
    if(c.x<1.||c.y<1.||c.x>=n.x-1.||c.y>=n.y-1.)return mix(vec3(.21,.09,.02),vec3(.33,.16,.03),floor(r*4.)/3.);
    vec3 k=K((c-.5)/(n-2.)*R);k=mix(k,k*k*(3.-2.*k),.6);k=mix(vec3(L(k)),k,1.15)*vec3(.96,.92,.84);
    k=clamp(floor(k*9.+.5+(r-.5)*.5)/9.,0.,1.);k=k*.96+vec3(.035,.03,.03);
    if(c.y<2.||c.x<2.)k*=.8;return k;}` },
  { id: "build", name: "Block build", cat: "Blocks", snap: "block", cols: [16, 48, 90], code: `float hh(vec2 c){return floor(L(K((c+.5)*C))*7.);}
    vec3 fx(vec2 p){${CELL}vec3 k=K(m);float b=floor(texture(blockLut,k).r*255.+.5),h=hh(c);
    vec3 t=textureLod(blocks,vec3(q,b),max(0.,log2(16./C.x))).rgb,a=textureLod(blocks,vec3(.5,.5,b),4.).rgb;
    if(X<.5)t*=clamp(mix(1.,(L(k)+.04)/(L(a)+.04),.35),.6,1.5);
    float l=hh(c-vec2(1,0))-h,u=hh(c-vec2(0,1))-h,r=hh(c+vec2(1,0))-h,d=hh(c+vec2(0,1))-h;vec2 g=(floor(q*16.)+.5)/16.;
    if(l>0.&&g.x<min(.6,l*.2))t*=.58;else if(u>0.&&g.y<min(.6,u*.2))t*=.66;
    if(l<0.&&g.x<.1)t*=1.18;if(u<0.&&g.y<.1)t=t*1.18+.03;if(r<0.&&g.x>.9)t*=.6;if(d<0.&&g.y>.8)t*=.55;return t;}` },
  { id: "bricks", name: "Toy bricks", cat: "Blocks", snap: "cell", cols: [18, 48, 90], code: `vec3 fx(vec2 p){${CELL}
    vec3 k=K(m);k=floor(k*7.+.5)/7.*.94+.03;vec2 z=q-.5;float d=length(z),w=1.5/C.x;
    float sh=smoothstep(.34+w,.3,length(z-vec2(.07,.09)));k*=1.-.35*sh;float st=smoothstep(.31+w,.31-w,d);
    vec3 top=floor(K(m)*7.+.5)/7.*.94+.05;k=mix(k,top,st);float ring=smoothstep(.2,.3,d)*st;
    k+=dot(z/max(d,.01),vec2(-.7,-.7))*ring*.3;vec2 e=min(q,1.-q);float ed=min(e.x,e.y);k*=mix(.68,1.,smoothstep(0.,.06+w,ed));return k;}` },
  { id: "hex", name: "Honeycomb", cat: "Blocks", cols: [16, 46, 110], code: `vec3 fx(vec2 p){
    vec2 s=vec2(1.,1.7320508),u=p/C.x;vec4 a=vec4(floor(u/s),floor((u-s*.5)/s));vec2 x=u-(a.xy+.5)*s,y=u-(a.zw+1.)*s;bool o=dot(x,x)<dot(y,y);
    vec2 z=o?x:y,m=(u-z)*C.x;vec2 g=abs(z);float e=.5-max(dot(g,s*.5),g.x);vec3 k=K(m)*(.93+.14*h21(m));
    k+=.12*smoothstep(.1,.02,e)*sign(-z.y-z.x*.4);return mix(vec3(.10,.09,.08),k,smoothstep(.015,.05+1./C.x,e));}` },
  { id: "led", name: "LED wall", cat: "Blocks", snap: "cell", cols: [30, 80, 150], code: `vec3 fx(vec2 p){${CELL}
    vec3 k=K(m);k*=k;float d=length(q-.5);return pow(k*1.9*smoothstep(.46,.3,d)+k*.25*smoothstep(.75,.2,d)+vec3(.012)*smoothstep(.45,.4,d),vec3(.6));}` },
  { id: "stitch", name: "Cross stitch", cat: "Blocks", snap: "cell", cols: [24, 64, 110], code: `vec3 fx(vec2 p){${CELL}
    vec3 k=floor(K(m)*8.+.5)/8.;float a=abs(q.x-q.y),b=abs(q.x+q.y-1.),w=1./C.x;float box=smoothstep(0.,.08,min(min(q.x,q.y),min(1.-q.x,1.-q.y)));
    vec3 cl=vec3(.87,.84,.77)*(.9+.1*h21(floor(p/max(1.,C.x/6.))));float sA=smoothstep(.3+w,.3-w,a)*box,sB=smoothstep(.3+w,.3-w,b)*box;
    float tw=.86+.2*sin((q.x+q.y)*24.),tv=.86+.2*sin((q.x-q.y)*24.);cl=mix(cl,cl*.7,smoothstep(.42,.3,min(a,b))*box);
    vec3 r=mix(cl,k*tw*.86*(1.-a*.9),sA);return mix(r,k*tv*1.08*(1.-b*.8),sB);}` },
  { id: "emoji", name: "Emoji", cat: "Blocks", snap: "cell", cols: [16, 40, 80], code: `vec3 fx(vec2 p){${CELL}
    vec3 k=K(m);float b=floor(texture(emojiLut,k).r*255.+.5);vec4 t=textureLod(emoji,vec3(q,b),max(0.,log2(48./C.x)));return mix(k*.75,mix(t.rgb,t.rgb*(.4+k),.35),t.a);}` },

  { id: "ascii", name: "Color letters", cat: "Letters", snap: "text", cols: [40, 110, 200], code: `vec3 fx(vec2 p){${CELL}
    vec3 k=K(m);float i=glyph(p,.28+.72*pow(L(k),.8));return pow(k,vec3(.68))*1.08*mix(.36,1.,i);}` },
  { id: "night", name: "Letters on black", cat: "Letters", snap: "text", cols: [40, 120, 200], code: `vec3 fx(vec2 p){${CELL}
    vec3 k=K(m);return min(pow(k,vec3(.5))*1.15,1.)*glyph(p,.08+.92*pow(L(k),.8));}` },
  { id: "neon", name: "Neon letters", cat: "Letters", snap: "text", cols: [40, 110, 200], code: ramp("4614be c814e6 ff2882 ffaa32 96fffa") + `vec3 fx(vec2 p){${CELL}
    float l=L(K(m));return ramp(l)*mix(.16,1.,glyph(p,.1+.9*pow(l,.8)));}` },
  { id: "term", name: "Terminal", cat: "Letters", snap: "text", cols: [40, 100, 180], code: `vec3 fx(vec2 p){${CELL}
    float l=L(K(m)),i=glyph(p,.05+.95*l);vec3 k=mix(vec3(.1,.55,.2),vec3(.65,1.,.7),l)*i+vec3(.0,.05,.02)+vec3(0.,.12,.04)*l;
    return k*(.88+.12*sin(p.y/C.y*18.85))*(.97+.03*sin(T*9.));}` },
  { id: "rain", name: "Code rain", cat: "Letters", snap: "text", live: 1, cols: [30, 84, 140], code: `vec3 fx(vec2 p){${CELL}
    float r=R.y/C.y,s=h21(vec2(c.x,7.)),l=L(K(m));float f=fract(T*(.12+.22*s)+s*9.-c.y/r*(.6+.5*s));float tr=1.-f;
    float g=h21(c+floor(T*(2.+5.*h21(c)))*.37);float i=ink(p,64+int(g*32.));float v=pow(l,.85)*1.3*(.72+.5*tr*tr)+.04*tr;
    vec3 k=mix(vec3(.05,.75,.25),vec3(.75,1.,.8),smoothstep(.6,1.1,v))*v;if(f<.02)k=vec3(.85,1.,.9)*(.35+l);return k*i*1.3+vec3(.02,.42,.15)*l*l;}` },
  // text art of a night scene: strokes / \ | - follow the edges, dots and dashes fill the dark, solid blocks are the lights. The characters are drawn here, not taken from a font
  { id: "nightterm", name: "Night terminal", cat: "Letters", snap: "text", cols: [64, 120, 200], code: `float bar(float d,float t){return smoothstep(t+.7,t-.7,d);}
  vec3 fx(vec2 p){${CELL}vec3 k=K(m);float day=smoothstep(.16,.62,L(S(R*.5,max(R.x,R.y)))),G=mix(.82,2.8,day),l=pow(L(k),G),w=C.x*1.1; // the brighter the scene, the harder it is pulled down into night
   
    vec2 g=vec2(L(S(m+vec2(w,0),w))-L(S(m-vec2(w,0),w)),L(S(m+vec2(0,w),w))-L(S(m-vec2(0,w),w)));float near=(L(S(m+vec2(w,0),w))+L(S(m-vec2(w,0),w))+L(S(m+vec2(0,w),w))+L(S(m-vec2(0,w),w)))*.25;
    float e=length(g)/(.18+.8*near)*step(near,L(S(m,w))+.002),n=mod(floor(atan(g.y,g.x)/.7854+.5),4.);vec2 d=(q-.5)*C;float t=max(.55,C.x*.085);
    float s=n<.5?abs(d.x):n<1.5?abs(d.x*C.y+d.y*C.x)/length(C):n<2.5?abs(d.y):abs(d.x*C.y-d.y*C.x)/length(C);
    float v=l*l*(3.-2.*l)*.6+l*.4+(h21(c)-.5)*.07,r=abs(d.y),x=abs(d.x),f=0.;
    if(v>.62)f=bar(max(x-C.x*.40,r-C.y*.36),0.);else if(v>.40)f=max(bar(max(x-C.x*.42,abs(r-C.y*.17)-t),0.),0.);else if(v>.20)f=bar(max(x-C.x*.36,r-t),0.);else if(v>.05)f=bar(length(vec2(x,r)),t*1.15)*.8;
    float o=smoothstep(.34,.52,e);f=mix(f,bar(s,t*1.2),o);
    vec3 z=k/max(max(k.r,max(k.g,k.b)),.02);z=mix(vec3(L(z)),z,1.35+1.5*day*smoothstep(1.,.7,L(k)));z=mix(z*vec3(.92,.74,1.12)+vec3(.05,.0,.09),z*vec3(1.12,.94,.76),smoothstep(.10,.6,l));
    vec3 a=max(z,0.)*(.20+.95*pow(v>0.?v:0.,.75)+.38*o),b=S(p,C.x*5.),h=S(p,C.x*14.);
    b=pow(b,vec3(G+.9));h=pow(h,vec3(G+.9));vec3 y=b*.32+h*.18+vec3(.010,.006,.022);return (a*f+y)*(.86+.14*cos(p.y/C.y*12.566));}` },
  // the same strokes in daylight: every cell keeps the brightness and color of the scene, with the character a lighter step above it
  { id: "dayterm", name: "Day terminal", cat: "Letters", snap: "text", cols: [64, 120, 200], code: `float bar(float d,float t){return smoothstep(t+.7,t-.7,d);}
  vec3 fx(vec2 p){${CELL}vec3 k=K(m);float l=L(k),w=C.x*1.1;
    vec2 g=vec2(L(S(m+vec2(w,0),w))-L(S(m-vec2(w,0),w)),L(S(m+vec2(0,w),w))-L(S(m-vec2(0,w),w)));
    float n=mod(floor(atan(g.y,g.x)/.7854+.5),4.),o=smoothstep(.13,.24,length(g));vec2 d=(q-.5)*C;float t=max(.55,C.x*.085);
    float s=n<.5?abs(d.x):n<1.5?abs(d.x*C.y+d.y*C.x)/length(C):n<2.5?abs(d.y):abs(d.x*C.y-d.y*C.x)/length(C);
    float v=l+(h21(c)-.5)*.07,r=abs(d.y),x=abs(d.x),f=0.;
    if(v>.78)f=bar(max(x-C.x*.40,r-C.y*.36),0.);else if(v>.54)f=bar(max(x-C.x*.42,abs(r-C.y*.17)-t),0.);else if(v>.28)f=bar(max(x-C.x*.36,r-t),0.);else if(v>.06)f=bar(length(vec2(x,r)),t*1.15);
    f=mix(f,bar(s,t*1.2),o);vec3 z=max(mix(vec3(l),k,1.2),0.);
    return mix(z*.74,min(z*1.22+.07,1.),f)*(.97+.03*cos(p.y/C.y*12.566));}` },
  { id: "type", name: "Typewriter", cat: "Letters", snap: "text", cols: [40, 110, 200], code: `vec3 fx(vec2 p){${CELL}
    float l=L(K(m)),i=glyph(p,1.-l)*(.75+.25*h21(c));vec3 pa=vec3(.93,.90,.82)*(.96+.05*vn(p/R.x*90.));return mix(pa,vec3(.13,.12,.17),i);}` },

  { id: "pocket", name: "Pocket green", cat: "Retro", snap: "cell", cols: [60, 130, 220], code: pick("0f380f 306230 8bac0f 9bbc0f") + `vec3 fx(vec2 p){${CELL}
    float l=clamp(L(K(m))+(bayer(c)-.5)*.28,0.,1.);vec3 k=l<.27?vec3(.06,.22,.06):l<.52?vec3(.19,.38,.19):l<.76?vec3(.54,.67,.06):vec3(.68,.80,.18);
    vec2 e=step(1.-1.01/C.x,q);return k*(1.-.12*max(e.x,e.y));}` },
  { id: "bit8", name: "8-bit console", cat: "Retro", snap: "cell", cols: [50, 120, 220], code: pick(NES) + `vec3 fx(vec2 p){${CELL}return pick(K(m)+(bayer(c)-.5)*.16);}` },
  { id: "bit16", name: "16-bit console", cat: "Retro", snap: "cell", cols: [60, 150, 260], code: `vec3 fx(vec2 p){${CELL}vec3 k=K(m);k=mix(vec3(L(k)),k,1.25);
    return clamp(floor(k*7.+bayer(c))/7.,0.,1.);}` },
  // drawn like an old adventure game: flat areas (the calmest of four corners around each cell), dots only where light turns to shadow, and a dark line on the shaded side of every edge
  { id: "pixart", name: "Pixel art", cat: "Retro", snap: "cell", cols: [90, 170, 280], code: `vec3 fx(vec2 p){${CELL}float w=C.x;vec3 k=vec3(0);float mv=9.;
    for(int j=0;j<4;j++){vec2 d=vec2(j%2==0?-1.:1.,j<2?-1.:1.)*w;vec3 a=vec3(0),b=vec3(0);for(int i=0;i<4;i++){vec3 s=S(m+d*vec2(i%2,i/2)*1.3,w*1.3);a+=s;b+=s*s;}a*=.25;b=b*.25-a*a;float v=b.r+b.g+b.b;if(v<mv){mv=v;k=a;}}
    vec3 e=S(m-vec2(w,0),w),f=S(m+vec2(w,0),w),g=S(m-vec2(0,w),w),h=S(m+vec2(0,w),w);float edge=length(f-e)+length(h-g),dark=dot(e+f+g+h,vec3(.0748,.1467,.0285))-L(S(m,w));
    float l=L(k);k=max(mix(vec3(l),k,1.45),0.);l=max(l,.004);float t=smoothstep(0.,1.,l)*.45+l*.55,q5=t*6.,b5=floor(q5)+step(bayer(c),(q5<1.?smoothstep(.5,.95,q5):smoothstep(.28,.72,fract(q5))));float n=(b5+.35)/6.6;
    k*=n/l;k=mix(k,vec3(n),max(0.,max(k.r,max(k.g,k.b))-1.)*.6);k=mix(k,k*vec3(.80,.78,1.12)+vec3(.035,.03,.10),smoothstep(.5,.05,n));k*=mix(vec3(1),vec3(1.05,1.,.92),smoothstep(.5,.9,n));
    float line=smoothstep(.30,.46,edge/(.55+.75*l))*step(.004,dark);return mix(k,k*.16+vec3(.03,.025,.07),line*.92);}` },
  { id: "c64", name: "Home computer", cat: "Retro", snap: "cell", cols: [50, 130, 220], code: pick(C64) + `vec3 fx(vec2 p){${CELL}return pick(K(m)*1.05+(bayer(c)-.5)*.24);}` },
  { id: "cga", name: "Office PC", cat: "Retro", snap: "cell", cols: [50, 130, 220], code: pick("000000 55ffff ff55ff ffffff") + `vec3 fx(vec2 p){${CELL}vec3 k=K(m);k=mix(vec3(L(k)),k,.8)*1.15;return pick(k+(bayer(c)-.5)*.5);}` },
  { id: "mac", name: "1-bit screen", cat: "Retro", snap: "cell", cols: [80, 180, 300], code: `vec3 fx(vec2 p){${CELL}return mix(vec3(.10,.11,.12),vec3(.93,.94,.90),step(bayer(c),L(K(m))*1.02));}` },
  { id: "vhs", name: "Camcorder tape", cat: "Retro", live: 1, cols: [120, 240, 400], code: `vec3 fx(vec2 p){float u=R.x/400.,y=floor(p.y/C.x);
    p.x+=(vn(vec2(y*.09,T*2.))-.5)*5.*u+(h21(vec2(y,floor(T*24.)))-.5)*1.2*u;float b=fract(p.y/R.y*.9-T*.11),tr=smoothstep(.0,.03,b)*smoothstep(.10,.06,b);
    p.x+=tr*(h21(vec2(y,floor(T*30.)))-.3)*34.*u;vec3 k=vec3(S(p+vec2(4.*u,0),5.*u).r,S(p,2.*u).g,S(p-vec2(4.*u,0),5.*u).b);
    float l=L(S(p,1.6*u));l+=(l-L(S(p-vec2(3.*u,0),3.*u)))*.5;k=mix(k,k-L(k)+l,.75);k=mix(vec3(L(k)),k,1.12)*vec3(1.04,.98,1.04)*.92+.05;
    k+=(h21(vec2(floor(p.x/u),y)+jit())-.5)*(.10+tr*.7);if(p.y>R.y-7.*u)k=mix(k,vec3(h21(vec2(floor(p.x/u/6.),y+jit().x))),.6);return k*(.9+.1*sin(p.y/C.x*6.283));}` },
  { id: "crt", name: "Old TV", cat: "Retro", live: 1, cols: [60, 130, 220], code: `vec3 fx(vec2 p){vec2 v=p/R*2.-1.;v*=1.+vec2(.05,.06)*v.yx*v.yx+.015;vec2 a=abs(v);vec2 s=(v*.5+.5)*R;
    vec2 c=floor(s/C.x),q=fract(s/C.x);vec3 k=S(vec2(s.x,(c.y+.5)*C.x),C.x*.6);k=k*k*1.1;float l=L(k);
    float sc=exp(-pow((q.y-.5)*(3.6-1.7*l),2.));float w=q.x*3.;vec3 mk=vec3(smoothstep(1.4,.2,abs(w-.5)),smoothstep(1.4,.2,abs(w-1.5)),smoothstep(1.4,.2,abs(w-2.5)));
    k=k*sc*(.55+1.25*mk)+S(s,C.x*5.)*S(s,C.x*5.)*.18;k*=1.+.05*sin(s.y/R.y*5.-T*5.);k*=1.-.35*dot(v*v,v*v)*.5;
    k=pow(max(k,0.),vec3(.5));return k*smoothstep(1.,.985,max(a.x,a.y));}` },
  { id: "glitch", name: "Glitch", cat: "Retro", live: 1, cols: [10, 24, 60], code: `vec3 fx(vec2 p){float u=R.x/400.,t=floor(T*7.),y=floor(p.y/C.x),z=floor(p.y/(C.x*3.7));
    float on=step(.76,h21(vec2(z,t))),j=(h21(vec2(y,t+3.))-.5)*on;p.x+=j*70.*u;float d=(3.+on*9.)*u;
    vec3 k=vec3(S(p+vec2(d,0),1.).r,S(p,1.).g,S(p-vec2(d,0),1.).b);vec2 bl=floor(p/vec2(C.x*3.,C.x));float r=h21(bl+floor(vec2(h21(vec2(t,5.)),h21(vec2(t,8.)))*311.));
    if(r>.975)k=k.brg;else if(r>.955)k=1.-k;else if(r>.93)k=S((bl+.5)*vec2(C.x*3.,C.x),C.x);return k*(.94+.06*step(.5,fract(p.y/(3.*u))));}` },
  { id: "synth", name: "Synthwave", cat: "Retro", cols: [60, 130, 260], code: ramp("0d0630 3b1382 b0208f ff4f7b ffb35c fff3c4") + `vec3 fx(vec2 p){float u=R.x/400.;vec3 s=S(p,1.);float l=L(s);
    vec3 k=ramp(l*1.02);float e=E(p,1.4*u);k+=vec3(.1,.75,.95)*smoothstep(.35,1.1,e)*.75;k+=ramp(L(S(p,26.*u)))*.14;return k*(.84+.16*step(.35,fract(p.y/C.x)));}` },
  { id: "seventies", name: "Faded print", cat: "Retro", code: `vec3 fx(vec2 p){float u=R.x/400.;vec2 v=p/R;vec3 k=S(p,1.);k=mix(k,S(p,10.*u),.22);k=mix(vec3(L(k)),k,.82);
    k=vec3(.10,.07,.09)+k*vec3(.93,.83,.68);k=mix(k,k*k*(3.-2.*k),.35);float lk=smoothstep(.75,0.,length((v-vec2(1.02,.12))*vec2(1.,.8)));k+=vec3(.75,.28,.06)*lk*.6;
    k+=(vn(p/u*1.6)-.5)*.07;return k*(1.-.45*pow(length(v-.5)*1.25,3.));}` },
  { id: "film", name: "Silent film", cat: "Retro", live: 1, code: `vec3 fx(vec2 p){float u=R.x/400.,t=floor(T*16.);vec2 v=p/R;p.y+=(h21(vec2(t,1.))-.5)*3.*u;float l=L(S(p,1.4*u));l=smoothstep(.04,.95,l);
    l*=.9+.14*h21(vec2(t,2.));l+=(h21(floor(p/u/1.3)+jit())-.5)*.16;for(int i=0;i<3;i++){float f=float(i),x=h21(vec2(floor(t/9.),f+5.));l+=.35*smoothstep(1.*u,0.,abs(p.x-x*R.x-sin(t+f)*u))*step(.45,h21(vec2(t,f)));
    vec2 d=vec2(h21(vec2(t,f+11.)),h21(vec2(t,f+19.)))*R;l-=.7*smoothstep(3.5*u,1.5*u,length(p-d)+2.*u*vn(p/u*.5))*step(.5,h21(vec2(t,f+31.)));}
    l*=1.-.9*pow(length(v-.5)*1.25,3.);return l*vec3(1.05,.93,.72);}` },
  { id: "thermal", name: "Heat camera", cat: "Retro", cols: [40, 110, 260], snap: "cell", code: ramp("050318 27107a 8b1a8f e2453a fb9a1b fbe94f ffffff") + `vec3 fx(vec2 p){${CELL}return ramp(L(S(m,C.x*1.6)));}` },
  { id: "nv", name: "Night vision", cat: "Retro", live: 1, code: `vec3 fx(vec2 p){float u=R.x/400.;vec2 v=(p-R*.5)/min(R.x,R.y);float l=pow(L(S(p,1.5*u)),.75)*1.1+L(S(p,14.*u))*.2;
    l+=(h21(floor(p/u/1.2)+jit())-.5)*.28;l*=.88+.12*sin(p.y/u*2.1);l*=smoothstep(.95,.3,length(v*vec2(1.,.85)));return vec3(.12,1.,.32)*l+vec3(.4)*pow(max(l,0.),5.);}` },

  { id: "comic", name: "Comic", cat: "Print", cols: [40, 90, 170], code: `vec3 fx(vec2 p){float u=R.x/400.;vec3 k=S(p,2.5*u);k=mix(vec3(L(k)),k,1.5);float l=L(k);vec3 b=clamp(floor(k*4.+.6)/4.,0.,1.);
    b=mix(b,vec3(1.,.97,.88),.12);float d=dots(p,C.x,.6,(1.-l)*.75);k=mix(b*1.12,b*.62,d*step(l,.8));float e=smoothstep(.38,.62,E(p,1.5*u));return mix(k,vec3(.05,.04,.08),max(e,step(l,.13)));}` },
  { id: "news", name: "Newspaper", cat: "Print", cols: [50, 110, 220], code: `vec3 fx(vec2 p){float l=L(K(p));float d=dots(p,C.x,.785,pow(1.-l,1.15)*1.05);
    vec3 pa=vec3(.90,.88,.82)*(.95+.07*vn(p/R.x*140.));return mix(pa,vec3(.13,.13,.14),d*(.88+.12*vn(p/R.x*500.)));}` },
  { id: "riso", name: "Two-ink poster", cat: "Print", cols: [50, 110, 220], code: `vec3 fx(vec2 p){float u=R.x/400.;vec3 a=S(p,C.x*.6),b=S(p+vec2(2.5,-2.)*u,C.x*.6);float l=L(b);
    float pk=dots(p,C.x,.26,pow(1.-(a.g*.75+a.b*.25),1.1)*1.05),bl=dots(p+vec2(2.5,-2.)*u,C.x,1.31,pow(1.-(b.r*.7+l*.3),1.5)*1.05);
    float g=.86+.14*vn(p/u*1.4);return vec3(.97,.95,.90)*mix(vec3(1),vec3(1.,.36,.44),pk*g)*mix(vec3(1),vec3(.10,.36,.66),bl*g);}` },
  { id: "pop", name: "Pop art", cat: "Print", cols: [60, 120, 220], code: `vec3 fx(vec2 p){float u=R.x/400.;vec2 h=floor(p/R*2.);vec2 z=fract(p/R*2.)*R;float l=L(S(z,3.5*u)),n=h.x+2.*h.y;
    vec3 a,b,c;if(n<.5){a=vec3(.13,.10,.35);b=vec3(.94,.24,.42);c=vec3(1.,.86,.25);}else if(n<1.5){a=vec3(.42,.07,.22);b=vec3(.10,.66,.68);c=vec3(1.,.80,.78);}
    else if(n<2.5){a=vec3(.03,.27,.28);b=vec3(1.,.55,.15);c=vec3(.70,.92,.95);}else{a=vec3(.12,.12,.14);b=vec3(.42,.72,.25);c=vec3(1.,.55,.75);}
    vec3 k=l<.3?a:l<.6?mix(b,a,dots(p,C.x,.785,(.6-l)*1.7)):mix(c,b,dots(p,C.x,.785,(.85-l)*1.5));vec2 e=abs(fract(p/R*2.)-.5);return mix(k,vec3(1),step(.492,max(e.x,e.y)));}` },
  { id: "sketch", name: "Pencil", cat: "Print", cols: [60, 120, 220], code: `vec3 fx(vec2 p){float u=R.x/400.;vec2 w=p+(vec2(vn(p/u*.12),vn(p/u*.12+9.))-.5)*2.5*u;float l=L(S(w,2.*u)),e=smoothstep(.12,.75,E(w,1.2*u));float g=vn(p/u*1.7);
    float a=0.;vec2 r=rot(.8)*w/C.x,s=rot(-.6)*w/C.x;a+=smoothstep(.62,.25,l)*smoothstep(.35,.05,abs(fract(r.x)-.5));a+=smoothstep(.36,.08,l)*smoothstep(.35,.05,abs(fract(s.x)-.5));
    a=a*.55+e*.95+smoothstep(.9,.2,l)*.16;return mix(vec3(.95,.94,.91),vec3(.20,.20,.23),clamp(a*(.6+.7*g),0.,1.));}` },
  { id: "engrave", name: "Banknote", cat: "Print", cols: [50, 100, 180], code: `vec3 fx(vec2 p){float l=L(K(p));vec2 q=rot(.35)*p/C.x;q.y+=.55*sin(q.x*.32)+l*1.1;
    float d=abs(fract(q.y)-.5)*2.,w=2.4/C.x,t=pow(1.-l,.9);float a=smoothstep(t+w,t-w,d);vec2 s=rot(-.9)*p/C.x;float d2=abs(fract(s.y)-.5)*2.,t2=(.42-l)*1.8;a=max(a,smoothstep(t2+w,t2-w,d2)*step(0.01,t2));
    return mix(vec3(.88,.91,.83),vec3(.08,.25,.20),a);}` },
  { id: "blueprint", name: "Blueprint", cat: "Print", cols: [10, 20, 40], code: `vec3 fx(vec2 p){float u=R.x/400.;float e=smoothstep(.14,.6,E(p,1.1*u));float l=L(S(p,3.*u));vec3 k=vec3(.07,.24,.50)*(.85+.35*l);
    vec2 g=abs(fract(p/C.x)-.5),h=abs(fract(p/C.x*4.)-.5);float w=u/C.x;k+=.10*step(.5-w*.6,max(g.x,g.y))+.035*step(.5-w*2.,max(h.x,h.y));
    float hat=smoothstep(.3,.1,l)*smoothstep(.3,.1,abs(fract((p.x+p.y)/u/6.)-.5));return mix(k,vec3(.90,.96,1.),clamp(e+hat*.22,0.,1.)*(.8+.2*vn(p/u)));}` },
  { id: "oil", name: "Oil paint", cat: "Print", cols: [70, 130, 260], code: `vec3 fx(vec2 p){float s=C.x*.9;vec3 best=vec3(0);float mv=9.;for(int j=0;j<4;j++){vec2 d=vec2(j%2==0?-1.:1.,j<2?-1.:1.);vec3 a=vec3(0),b=vec3(0);
    for(int y=0;y<3;y++)for(int x=0;x<3;x++){vec3 c=S(p+d*vec2(x,y)*s,s);a+=c;b+=c*c;}a/=9.;b=b/9.-a*a;float v=b.r+b.g+b.b;if(v<mv){mv=v;best=a;}}
    vec3 k=mix(vec3(L(best)),best,1.3);float t=vn(rot(L(best)*5.)*p/s*vec2(.5,2.6));return k*(.90+.2*t);}` },
];
const CATS = ["Blocks", "Letters", "Retro", "Print"];

/* ---------- original 16x16 block textures, drawn in code ---------- */
function makeBlocks() {
  const list = [], n = 16;
  let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const add = (base, fn) => { seed = list.length * 7919 + 11; const d = new Uint8ClampedArray(n * n * 4), st = {};
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = fn(x, y, st), c = Array.isArray(r) ? r : base.map(v => v * r);
      for (let i = 0; i < 3; i++) d[(y * n + x) * 4 + i] = c[i]; d[(y * n + x) * 4 + 3] = 255; } list.push(d); };
  const grain = a => () => 1 + (rnd() - .5) * a;
  const plank = (x, y) => { const row = y >> 2, j = (row * 7 + 3) % 16; return y % 4 === 3 ? .72 : x === j ? .78 : 1.04 + (rnd() - .5) * .13 + ((y % 4) === 1 && (x + row * 5) % 7 < 4 ? -.07 : 0); };
  const mortar = m => (x, y) => { const row = y >> 2; return y % 4 === 3 || (x + (row % 2 ? 4 : 0)) % 8 === 7 ? m : 1 + (rnd() - .5) * .16; };
  const metal = (x, y) => (x === 0 || y === 0 ? 1.12 : x === 15 || y === 15 ? .76 : x === 1 || y === 1 ? .9 : (x + y) % 11 < 2 ? 1.12 : 1) + (rnd() - .5) * .03;
  const wool = (x, y) => .98 + ((x + (y >> 1)) % 4 === 0 ? -.06 : 0) + ((y % 4) === 2 ? .04 : 0) + (rnd() - .5) * .07;
  const cobble = (x, y, s) => { s.p ??= Array.from({ length: 9 }, (_, i) => [(i % 3) * 5.4 + 1 + rnd() * 3.5, (i / 3 | 0) * 5.4 + 1 + rnd() * 3.5, .85 + rnd() * .35]);
    const e = s.p.map(q => { let a = Math.abs(q[0] - x), b = Math.abs(q[1] - y); a = Math.min(a, 16 - a); b = Math.min(b, 16 - b); return [Math.hypot(a, b), q[2]]; }).sort((a, b) => a[0] - b[0]);
    return e[1][0] - e[0][0] < .9 ? .62 : e[0][1] + (rnd() - .5) * .1; };
  const leaf = (x, y) => { const r = rnd(); return r < .2 ? .55 : r > .8 ? 1.3 : 1; };
  const bark = (x, y, s) => { s.c ??= Array.from({ length: 16 }, () => .78 + rnd() * .4); return s.c[x] + (rnd() - .5) * .14; };
  const ore = c => (x, y, s) => { s.p ??= Array.from({ length: 5 }, (_, i) => [2 + ((i * 7) % 12), 2 + i * 2.8]); const h = s.p.some(q => Math.abs(q[0] - x) + Math.abs(q[1] - y) < 2.2);
    return h ? c.map(v => v * (.8 + rnd() * .4)) : [126, 126, 126].map(v => v * (.92 + rnd() * .16)); };
  // ground and stone
  add([112, 160, 66], grain(.28)); add([134, 96, 67], grain(.34));
  add(0, (x, y) => (y < 3 + ((x * 5 + 3) % 3) ? [106, 152, 60] : [134, 96, 67]).map(v => v * (.86 + rnd() * .28)));
  for (const [c, a] of [[[126, 126, 126], .14], [[219, 207, 163], .1], [[132, 127, 126], .4], [[160, 166, 179], .06], [[249, 254, 254], .04], [[188, 189, 189], .16], [[84, 84, 90], .22], [[150, 103, 86], .22], [[80, 58, 42], .3], [[190, 102, 33], .12], [[221, 223, 226], .05]]) add(c, grain(a));
  add([130, 130, 130], cobble); add([84, 86, 92], cobble); add([110, 122, 88], cobble);
  // wood
  for (const c of [[164, 132, 80], [194, 176, 122], [116, 86, 50], [68, 44, 22], [170, 92, 52], [160, 115, 82], [122, 56, 52], [228, 180, 172], [216, 186, 88]]) add(c, plank);
  for (const c of [[108, 86, 52], [212, 212, 206], [60, 46, 28], [150, 116, 76]]) add(c, bark);
  // leaves, bricks, minerals
  for (const c of [[62, 104, 34], [44, 74, 40], [92, 132, 52], [226, 160, 188]]) add(c, leaf);
  add([152, 98, 82], mortar(1.15)); add([48, 24, 28], mortar(.6)); add([124, 124, 124], mortar(.72)); add([230, 226, 214], mortar(.86)); add([100, 158, 150], mortar(.8));
  for (const c of [[246, 208, 62], [222, 222, 222], [100, 220, 214], [44, 200, 90], [34, 68, 140], [172, 26, 10], [18, 18, 20], [188, 106, 80], [68, 62, 68]]) add(c, metal);
  add([18, 12, 28], (x, y) => rnd() > .88 ? 3 : 1); add([146, 184, 250], (x, y) => (x * 3 + y * 5) % 17 < 2 ? 1.12 : 1);
  add([56, 92, 214], (x, y) => 1 + .18 * Math.sin((y + Math.sin(x * .8)) * 1.6)); add([214, 98, 22], (x, y) => 1 + .35 * Math.sin(x * .7 + Math.sin(y * .6) * 2));
  add([200, 120, 24], (x) => x % 4 === 0 ? .8 : 1.05); add([170, 142, 14], (x, y) => y === 4 || y === 11 ? [150, 60, 20] : .85 + ((x * 3) % 4) * .1); add([116, 150, 32], x => x % 5 < 2 ? .8 : 1.12);
  add(0, ore([40, 40, 42])); add(0, ore([240, 200, 70])); add(0, ore([90, 220, 220])); add(0, ore([200, 40, 30]));
  add(0, (x, y) => y % 8 === 7 || y === 0 ? [158, 126, 76] : [[150, 50, 40], [50, 90, 60], [60, 70, 130], [170, 140, 70], [90, 60, 100]][(x * 3 + (y >> 3) * 2 >> 2) % 5].map(v => v * (x % 3 === 2 ? .6 : 1)));
  // 16 cloth colours, smooth concrete in the same family, and baked clay (good for skin)
  const dyes = [[234, 236, 237], [241, 118, 20], [189, 69, 180], [58, 175, 217], [249, 198, 40], [112, 185, 26], [238, 141, 172], [63, 68, 72], [142, 142, 135], [21, 138, 145], [122, 42, 173], [53, 57, 157], [114, 72, 41], [85, 110, 28], [161, 39, 35], [21, 21, 26]];
  dyes.forEach(c => add(c, wool)); [2, 4, 6, 9, 10, 11, 14, 5].forEach(i => add(dyes[i].map(v => v * .82), grain(.04)));
  for (const c of [[210, 178, 161], [162, 84, 38], [150, 88, 109], [113, 109, 138], [186, 133, 35], [104, 118, 53], [162, 78, 79], [58, 42, 36], [135, 107, 98], [87, 91, 91], [118, 70, 86], [74, 60, 91], [77, 51, 36], [76, 83, 42], [143, 61, 47], [37, 23, 16], [152, 94, 68], [226, 196, 172], [200, 150, 118], [178, 122, 92], [236, 214, 196], [214, 44, 92], [176, 28, 66], [232, 92, 132], [124, 22, 48], [246, 196, 214], [214, 170, 192], [92, 66, 52], [44, 36, 34]]) add(c, grain(.07));
  return list;
}
const EMOJI = [..."😀😎🥰😡🤖👽👻💀🎃🐸🐷🐻🐼🦊🐯🐨🐔🐧🐳🐙🦋🐞🌹🌸🌻🍀🌲🌵🍁🍎🍊🍋🍉🍇🍓🍑🥑🥕🌽🍞🍩🍪🍫🧀🔥💧⭐🌙🌍🌈🧊💜💙💚💛🧡🖤🤍🤎💗🎱⚽🏀🎾💎👑🎩👖👗🧱📦📷📺💿🪵🗿🌑🌕🧿"];
const RAMP = " .`':,-~;=+*!?icvxzoesajnkLTYFCJUXZO0Q&8%#$MWB@";
const KANA = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾊﾋﾎﾏﾐ012";

/* closest tile to a colour; flat typed arrays (r,g,b,var) for 3x faster LUT builds */
function packStats(list) {
  const n = list.length, r = new Float32Array(n), g = new Float32Array(n), b = new Float32Array(n), v = new Float32Array(n);
  for (let k = 0; k < n; k++) { const a = list[k]; r[k] = a[0]; g[k] = a[1]; b[k] = a[2]; v[k] = a[3] || 0; }
  return { n, r, g, b, v };
}
function nearestTile(list, R, G, B) { let e = 1e9, best = 0; for (let k = 0; k < list.length; k++) { const a = list[k], m = (R + a[0]) / 512, x = (2 + m) * (R - a[0]) ** 2 + 4 * (G - a[1]) ** 2 + (3 - m) * (B - a[2]) ** 2 + (a[3] || 0); if (x < e) { e = x; best = k; } } return best; }

const NO_STAMP = new Float32Array(24), NO_PAPER = new Float32Array(8);
class Engine {
  constructor(canvas) {
    this.cv = canvas; this.gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: "high-performance" });
    if (!this.gl) throw Error("webgl2"); this.init();
    canvas.addEventListener("webglcontextlost", e => e.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => this.init());
  }
  init() {
    const gl = this.gl; this.progs = {}; this.pr = null; this.bufs = {}; this.atlases = new Map();
    this.blocks = this.blockLut = this.emoji = this.emojiLut = null;
    this.half = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")); this.n1 = this.n2 = 0;
    this.pend = {}; this.par = gl.getExtension("KHR_parallel_shader_compile");
    this.maxTex = Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096);
    this.tb = null; this.tbArr = null;
    gl.bindVertexArray(gl.createVertexArray());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
    this.vs = this.shader(gl.VERTEX_SHADER, `#version 300 es
void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);}`);
    // ultra-fast passthrough crop/flip when no adjustments or levels are active
    this.prepFast = this.link(`#version 300 es
precision highp float;uniform sampler2D src;uniform vec2 R;uniform vec4 crop;uniform float F;out vec4 o;
void main(){vec2 v=gl_FragCoord.xy/R;if(F>.5)v.y=1.-v.y;o=vec4(texture(src,crop.xy+v*crop.zw).rgb,1);}`);
    // crops, mirrors and grades the picture before any effect sees it (skips idle optional ops)
    this.prep = this.link(this.prepSource = `#version 300 es
precision highp float;uniform sampler2D src;uniform vec2 R;uniform vec4 crop,a2,a3;uniform vec2 lev;uniform vec3 adj;uniform float T,F;out vec4 o;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 jit(){float t=floor(T*24.);return floor(vec2(h(vec2(t,3.7)),h(vec2(t+.5,71.3)))*vec2(509.,521.));}
void main(){vec2 v=gl_FragCoord.xy/R;if(F>.5)v.y=1.-v.y;vec2 u=crop.xy+v*crop.zw;vec3 c=texture(src,u).rgb;
if(a3.x>0.){vec2 e=max(abs(crop.zw)/R,1./vec2(textureSize(src,0)))*1.2;c+=(c-.25*(texture(src,u+vec2(e.x,0)).rgb+texture(src,u-vec2(e.x,0)).rgb+texture(src,u+vec2(0,e.y)).rgb+texture(src,u-vec2(0,e.y)).rgb))*a3.x*2.2;}
c=(c-lev.x)/(lev.y-lev.x);c=(c-.5)*adj.y+.5;c=pow(clamp(c,0.,1.),vec3(adj.x));
if(a2.z!=0.||a2.w!=0.){float l=dot(c,vec3(.299,.587,.114));c+=a2.z*.55*smoothstep(.35,1.,l)*c+a2.w*.42*pow(1.-l,3.)*smoothstep(-.02,.25,l+.1);}
if(a2.x!=0.||a2.y!=0.)c*=vec3(1.+.26*a2.x+.10*a2.y,1.-.14*a2.y,1.-.30*a2.x+.10*a2.y);
if(adj.z!=1.){float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,adj.z);}
if(a3.y>0.)c=mix(c,c*.72+.17,a3.y);
if(a3.z>0.)c+=(h(floor(gl_FragCoord.xy/max(1.,R.x/520.))+jit())-.5)*.34*a3.z;
if(a3.w>0.)c*=1.-a3.w*1.3*smoothstep(.25,.85,length(v-.5));
o=vec4(clamp(c,0.,1.),1);}`);
    this.srcTex = this.tex(gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR);
  }
  // light trails: every spot keeps the brightest light it has seen. Dim parts stay as they were first, so noise can't build up
  trailSource = `#version 300 es
precision highp float;uniform sampler2D src;uniform vec2 R;uniform float K;out vec4 o;
void main(){vec3 c=texture(src,gl_FragCoord.xy/R).rgb;o=vec4(c*mix(smoothstep(.15,.5,max(c.r,max(c.g,c.b))),1.,K),1);}`;
  // mode 0 is off; the others are described at longShot() in extras.js. Averages need more than 8 bits a colour, or faint light is lost
  trails(mode, batch = 1) { const gl = this.gl; if (mode > 1 && !this.half) throw Error("no half float"); this.trailOn = mode; this.trailBatch = batch; this.n1 = this.n2 = 0;
    for (const k of ["trail", "group"]) { const b = this.bufs[k]; if (b) { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.f); delete this.bufs[k]; } } }
  /* draws tex into b: over it, or blended as the nth of an average, or keeping whichever is brighter */
  addTo(b, tex, W, H, how, n) { const gl = this.gl, P = this.progs.trail ??= this.link(this.trailSource);
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, W, H); gl.useProgram(P.p); gl.uniform2f(P.u.R, W, H); gl.uniform1f(P.u.K, how === "lights" && n > 1 ? 0 : 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    if (n > 1) { gl.enable(gl.BLEND); if (how === "mean") { gl.blendColor(0, 0, 0, 1 / n); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); } else gl.blendEquation(gl.MAX); }
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ZERO); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
  trailTex() { return this.trailOn ? (this.n2 ? this.bufs.trail : this.n1 ? this.bufs.group : null)?.t : null; }
  gather(W, H) { const gl = this.gl; if (!W || !H || gl.isContextLost()) return; const deep = this.trailOn > 1, old = this.bufs.trail, all = this.buffer("trail", W, H, false, deep); if (old !== all) this.n1 = this.n2 = 0;
    if (!deep) return this.addTo(all, this.srcTex, W, H, "lights", ++this.n2);
    const group = this.buffer("group", W, H, false, true); this.addTo(group, this.srcTex, W, H, "mean", ++this.n1);
    if (this.n1 >= this.trailBatch) { this.n1 = 0; this.addTo(all, group.t, W, H, this.trailOn === 2 ? "mean" : "max", ++this.n2); } }
  ensureBlocks() { if (!this.blocks) this.packBlocks(this.tiles || makeBlocks()); }
  ensureEmoji() { if (!this.emoji) this.packEmoji(); }
  shader(type, s) { const gl = this.gl, o = gl.createShader(type); gl.shaderSource(o, s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(o)); return o; }
  // starts a compile without waiting for it; link() waits and collects the result
  begin(fs) { const gl = this.gl, p = gl.createProgram(), sh = gl.createShader(gl.FRAGMENT_SHADER); gl.shaderSource(sh, fs); gl.compileShader(sh); gl.attachShader(p, this.vs); gl.attachShader(p, sh); gl.linkProgram(p); return { p, sh }; }
  link(fs, job = this.begin(fs)) { const gl = this.gl, { p, sh } = job;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(sh) || gl.getProgramInfoLog(p));
    gl.deleteShader(sh);
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    gl.useProgram(p); ["src", "chars", "blocks", "emoji", "blockLut", "emojiLut", "glowTex"].forEach((k, i) => u[k] && gl.uniform1i(u[k], i));
    return { p, u, hasBlocks: !!(u.blocks || u.blockLut), hasEmoji: !!(u.emoji || u.emojiLut), hasChars: !!u.chars }; }
  fxSource(fx) { return GLSL_HEAD + fx.code + "\nvoid main(){vec2 p=gl_FragCoord.xy;if(F>.5)p.y=R.y-p.y;vec3 c=clamp(fx(p),0.,1.);" + (fx.lens ? "" : "if(M<.999)c=mix(S(p,1.),c,M);") + "if(flareAmt>0.)c=1.-(1.-c)*(1.-lensFlare(p));if(ST[0].z>0.){vec2 g=vec2(R.x/285.,0);c=mix(c,ST[1].rgb,min(stAt(p)+(stAt(p+g)+stAt(p-g))*.22,1.)*.96);}outc=vec4(c,1);}"; }
  prog(fx) { const hit = this.progs[fx.code]; if (hit) return hit; const job = this.pend[fx.code]; delete this.pend[fx.code]; return this.progs[fx.code] = this.link(job ? "" : this.fxSource(fx), job); }
  /* true once a look can be drawn without freezing the live picture; otherwise compiles it in the background */
  warm(fx) { const gl = this.gl; if (!this.par) return true; let ok = true;
    for (const f of [fx, fx.look, ...(fx.glow || [])]) if (f && !this.progs[f.code]) { const job = this.pend[f.code] ??= this.begin(this.fxSource(f)); if (!gl.getProgramParameter(job.p, this.par.COMPLETION_STATUS_KHR)) ok = false; }
    return ok; }
  tex(t, min, mag) { const gl = this.gl, x = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(t, x);
    gl.texParameteri(t, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(t, gl.TEXTURE_MAG_FILTER, mag);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) if (t !== gl.TEXTURE_2D || w !== gl.TEXTURE_WRAP_R) gl.texParameteri(t, w, gl.CLAMP_TO_EDGE); return x; }
  // colour cube: for any colour, which tile is the closest match (flat typed arrays for speed)
  lut(avgs, name) { const gl = this.gl, N = 32, d = new Uint8Array(N * N * N), s = packStats(avgs), n = s.n, ar = s.r, ag = s.g, ab = s.b, av = s.v;
    for (let b = 0, i = 0; b < N; b++) { const B = (b + .5) * 8;
      for (let g = 0; g < N; g++) { const G = (g + .5) * 8;
        for (let r = 0; r < N; r++, i++) { const R = (r + .5) * 8; let e = 1e9, best = 0;
          for (let k = 0; k < n; k++) { const dr = R - ar[k], dg = G - ag[k], db = B - ab[k], m = (R + ar[k]) * 0.001953125;
            const x = (2 + m) * dr * dr + 4 * dg * dg + (3 - m) * db * db + av[k]; if (x < e) { e = x; best = k; } }
          d[i] = best; } } }
    this.keep?.(name, { kind: "3d", w: N, h: N, d: N, data: d });
    const t = this.tex(gl.TEXTURE_3D, gl.NEAREST, gl.NEAREST); gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, N, N, N, 0, gl.RED, gl.UNSIGNED_BYTE, d); return t; }
  useTiles(list) { this.tiles = list; if (this.blocks || list) this.packBlocks(list || makeBlocks()); }
  packBlocks(list) { const gl = this.gl; if (this.blocks) { gl.deleteTexture(this.blocks); gl.deleteTexture(this.blockLut); } const all = new Uint8Array(list.length * 1024); list.forEach((d, i) => all.set(d, i * 1024));
    this.keep?.("blocks", { kind: "array", w: 16, h: 16, d: list.length, rgba: true, data: all });
    this.blocks = this.tex(gl.TEXTURE_2D_ARRAY, gl.NEAREST_MIPMAP_NEAREST, gl.NEAREST);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, 16, 16, list.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, all); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    this.blockLut = this.lut(list.map(tileStats), "blockLut"); }
  packEmoji() { const gl = this.gl, s = 48, n = EMOJI.length, c = document.createElement("canvas"); c.width = c.height = s; const x = c.getContext("2d", { willReadFrequently: true });
    x.font = `${s * .8}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#888";
    const all = new Uint8Array(n * s * s * 4), av = EMOJI.map((e, k) => { x.clearRect(0, 0, s, s); x.fillText(e, s / 2, s * .54); const d = x.getImageData(0, 0, s, s).data; all.set(d, k * s * s * 4);
      let a = 1, r0 = 0, r1 = 0, r2 = 0; for (let i = 0; i < d.length; i += 4) { const al = d[i + 3]; a += al; r0 += d[i] * al; r1 += d[i + 1] * al; r2 += d[i + 2] * al; } return [r0 / a, r1 / a, r2 / a]; });
    c.width = c.height = 0; this.keep?.("emoji", { kind: "array", w: s, h: s, d: n, rgba: true, data: all });
    this.emoji = this.tex(gl.TEXTURE_2D_ARRAY, gl.LINEAR_MIPMAP_NEAREST, gl.LINEAR);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, s, s, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, all); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); this.emojiLut = this.lut(av, "emojiLut"); }
  // letters drawn at the exact size used, so they stay sharp: 64 by darkness, then 32 kana
  atlas(cw, ch) { const key = cw + "x" + ch, hit = this.atlases.get(key); if (hit) return hit; const gl = this.gl;
    const c = document.createElement("canvas"); c.width = cw * 16; c.height = ch * 6; const x = c.getContext("2d", { willReadFrequently: true });
    x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle"; const font = `bold ${cw / .56}px Consolas,Menlo,"Roboto Mono","DejaVu Sans Mono",monospace`; x.font = font;
    const put = (s, i) => { const X = (i % 16) * cw, Y = (i / 16 | 0) * ch; x.save(); x.beginPath(); x.rect(X, Y, cw, ch); x.clip(); x.fillText(s, X + cw / 2, Y + ch / 2, cw * 1.1); x.restore(); };
    const inks = [...RAMP].map(s => { x.clearRect(0, 0, cw, ch); put(s, 0); const d = x.getImageData(0, 0, cw, ch).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i]; return [s, n]; });
    const max = Math.max(...inks.map(i => i[1])); x.clearRect(0, 0, c.width, c.height);
    for (let g = 0; g < 64; g++) put(inks.reduce((a, b) => Math.abs(b[1] / max - g / 63) < Math.abs(a[1] / max - g / 63) ? b : a)[0], g);
    x.font = `bold ${cw * 1.25}px "MS Gothic","Hiragino Sans","Noto Sans CJK JP",monospace`; [...KANA].forEach((s, i) => put(s, 64 + i));
    const d = x.getImageData(0, 0, c.width, c.height).data, a = new Uint8Array(c.width * c.height); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
    this.keep?.("chars" + key, { kind: "2d", w: c.width, h: c.height, data: a });
    const t = this.tex(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, c.width, c.height, 0, gl.RED, gl.UNSIGNED_BYTE, a);
    c.width = c.height = 0;
    if (this.atlases.size > 10) { const [k, o] = this.atlases.entries().next().value; gl.deleteTexture(o); this.atlases.delete(k); }
    this.atlases.set(key, t); return t; }
  /* picks a cell size, and an output size that fits whole cells (unless fixed) */
  layout(fx, aspect, long, cols, fixed) {
    let W = fixed ? fixed[0] : aspect >= 1 ? long : long * aspect, H = fixed ? fixed[1] : W / aspect, c = W / (cols || 100), ch = c;
    if (fx.snap === "block") c = ch = c >= 12 ? 16 * Math.round(c / 16) : 8;
    else if (fx.snap === "cell") c = ch = Math.max(2, Math.round(c));
    else if (fx.snap === "text") { c = Math.max(6, Math.round(c)); ch = Math.round(c * 1.64); }
    if (!fixed) { if (fx.snap) { W = cols * c; H = Math.max(1, Math.round(W / aspect / ch)) * ch; } W = Math.round(W); H = Math.round(H); if (W > this.maxTex || H > this.maxTex) { const s = this.maxTex / Math.max(W, H); W = Math.floor(W * s); H = Math.floor(H * s); } W = Math.max(2, W + (W % 2)); H = Math.max(2, H + (H % 2)); }
    return { W, H, c, ch };
  }
  /* 48x48 sample of the uploaded picture. Without sync it returns the previous sample, so drawing never waits. */
  probe(x, y, w, h, sync) { const gl = this.gl, q = this.pr ??= { f: gl.createFramebuffer(), b: gl.createBuffer(), d: new Uint8Array(9216), s: null, ok: false }; let got = null;
    if (q.s) {
      if (gl.getSyncParameter(q.s, gl.SYNC_STATUS) === gl.SIGNALED) { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, q.b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, q.d); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteSync(q.s); q.s = null; got = q.d; }
      else if (!sync) return null;
      else { gl.deleteSync(q.s); q.s = null; }
    }
    const to = this.buffer("pr", 48, 48, false); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, q.f); gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.srcTex, 0); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.f);
    gl.blitFramebuffer(x, y, x + w, y + h, 0, 0, 48, 48, gl.COLOR_BUFFER_BIT, gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, to.f);
    if (sync) { gl.readPixels(0, 0, 48, 48, gl.RGBA, gl.UNSIGNED_BYTE, q.d); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return q.d; }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, q.b); if (!q.ok) { gl.bufferData(gl.PIXEL_PACK_BUFFER, 9216, gl.STREAM_READ); q.ok = true; } gl.readPixels(0, 0, 48, 48, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); q.s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); return got; }
  upload(source) { const gl = this.gl, sw = source.videoWidth || source.width || 0, sh = source.videoHeight || source.height || 0;
    if (!sw || !sh) return;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.srcTex);
    // Always texImage2D: Chrome only copies video straight across the GPU for texImage2D (texSubImage2D takes a slower
    // path through an extra image), and iOS WebKit has colour/stale-frame quirks with texSubImage2D on video
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); }
  buffer(name, W, H, mip, half = false) { const gl = this.gl; let b = this.bufs[name]; if (b && b.W === W && b.H === H) return b;
    if (b) { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.f); }
    const t = this.tex(gl.TEXTURE_2D, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, gl.LINEAR); gl.texStorage2D(gl.TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(W, H))) + 1 : 1, half ? gl.RGBA16F : gl.RGBA8, W, H);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return this.bufs[name] = { t, f, W, H }; }
  _runPrep(W, H, o, flip) {
    const gl = this.gl, cr = o.crop, lv = o.lev, ad = o.adj, a2 = o.a2, a3 = o.a3;
    const clean = lv[0] === 0 && lv[1] === 1 && ad[0] === 1 && ad[1] === 1 && ad[2] === 1 && a2[0] === 0 && a2[1] === 0 && a2[2] === 0 && a2[3] === 0 && a3[0] === 0 && a3[1] === 0 && a3[2] === 0 && a3[3] === 0;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.trailTex() || this.srcTex);
    if (clean) {
      const u = this.prepFast.u; gl.useProgram(this.prepFast.p);
      gl.uniform2f(u.R, W, H); gl.uniform4f(u.crop, cr[0], cr[1], cr[2], cr[3]); gl.uniform1f(u.F, flip);
    } else {
      const u = this.prep.u; gl.useProgram(this.prep.p);
      gl.uniform2f(u.R, W, H); gl.uniform4f(u.crop, cr[0], cr[1], cr[2], cr[3]); gl.uniform2f(u.lev, lv[0], lv[1]);
      gl.uniform3f(u.adj, ad[0], ad[1], ad[2]); gl.uniform4f(u.a2, a2[0], a2[1], a2[2], a2[3]); gl.uniform4f(u.a3, a3[0], a3[1], a3[2], a3[3]);
      gl.uniform1f(u.T, o.time % 1000); gl.uniform1f(u.F, flip);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /* a third of the picture's size; thumbnails are small enough already */
  glowSize(W, H) { const k = Math.max(W, H) > 700 ? 3 : 1; return [Math.max(2, Math.round(W / k)), Math.max(2, Math.round(H / k))]; }
  _runFx(P, W, H, c, ch, flip, fx, time, mixAmt, flare = 0, stamp = null, paper = null) {
    const gl = this.gl, u = P.u;
    gl.useProgram(P.p);
    if (u["PR[0]"]) gl.uniform4fv(u["PR[0]"], fx.p32 ??= Object.assign(new Float32Array(32), fx.p));
    gl.uniform2f(u.R, W, H);
    if (u.C) gl.uniform2f(u.C, c, ch);
    if (u["ST[0]"]) gl.uniform4fv(u["ST[0]"], stamp || NO_STAMP);
    if (u["PA[0]"]) gl.uniform4fv(u["PA[0]"], paper || NO_PAPER);
    if (u.T) gl.uniform1f(u.T, time % 1000);
    gl.uniform1f(u.F, flip);
    if (u.X) gl.uniform1f(u.X, this.tiles ? 1 : 0);
    if (u.M) gl.uniform1f(u.M, mixAmt);
    if (u.flareAmt) gl.uniform1f(u.flareAmt, flare);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /* async PBO readback for thumbnails: returns null while GPU finishes, or {btn, W, H, data} when ready */
  pollThumb() {
    const gl = this.gl, tb = this.tb;
    if (!tb || !tb.s || gl.isContextLost()) return null;
    if (gl.getSyncParameter(tb.s, gl.SYNC_STATUS) !== gl.SIGNALED) {
      if (performance.now() - tb.at > 1500) { gl.deleteSync(tb.s); tb.s = null; tb.btn = null; }
      return null;
    }
    const len = tb.W * tb.H * 4;
    if (!this.tbArr || this.tbArr.length < len) this.tbArr = new Uint8ClampedArray(len);
    const view = this.tbArr.subarray(0, len);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, tb.b);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, view);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.deleteSync(tb.s); tb.s = null;
    const res = { btn: tb.btn, fxId: tb.fxId, W: tb.W, H: tb.H, data: view };
    tb.btn = null;
    return res;
  }
  cancelThumb() {
    const gl = this.gl, tb = this.tb;
    if (tb && tb.s) { gl.deleteSync(tb.s); tb.s = null; tb.btn = null; }
  }
  hasPendingThumb() { return !!(this.tb && this.tb.s); }
  _kickThumbRead(W, H, btn, fxId) {
    const gl = this.gl, tb = this.tb ??= { b: gl.createBuffer(), cap: 0, s: null, W: 0, H: 0, btn: null, fxId: "", at: 0 };
    if (tb.s) { gl.deleteSync(tb.s); tb.s = null; }
    const need = W * H * 4;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, tb.b);
    if (need > tb.cap) { gl.bufferData(gl.PIXEL_PACK_BUFFER, need, gl.STREAM_READ); tb.cap = need; }
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    tb.W = W; tb.H = H; tb.btn = btn; tb.fxId = fxId; tb.at = performance.now();
    tb.s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
  }
  /* o: {fx,cols,long,fixed,crop:[x,y,w,h],aspect,lev,adj,time,thumb,thumbBtn,stamp,paper} ; call upload() first */
  render(o) {
    const gl = this.gl; if (gl.isContextLost()) return null;
    const { W, H, c, ch } = this.layout(o.fx, o.aspect, o.long, o.cols, o.fixed);
    const dst = o.thumb ? this.buffer("to", W, H, false) : null;
    // Direct single-pass path for Original & passthrough modes (Portrait/Food/Pets): no FBO, no mipmap
    if (o.fx.code === FX[0].code && !o.look && !(o.flare > 0) && !o.stamp) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null);
      if (!dst && (this.cv.width !== W || this.cv.height !== H)) { this.cv.width = W; this.cv.height = H; }
      gl.viewport(0, 0, W, H);
      this._runPrep(W, H, o, dst ? 0 : 1);
      if (dst) {
        if (o.thumbBtn) { this._kickThumbRead(W, H, o.thumbBtn, o.fx.id); return null; }
        const d = new Uint8ClampedArray(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return new ImageData(d, W, H);
      }
      return;
    }
    const P = this.prog(o.fx);
    const letters = P.hasChars ? this.atlas(c, ch) : null;
    if (P.hasBlocks) this.ensureBlocks();
    if (P.hasEmoji) this.ensureEmoji();
    const raw = this.buffer(o.thumb ? "ts" : "ms", W, H, true), src = o.look ? this.buffer(o.thumb ? "tl" : "ml", W, H, true) : raw;
    gl.viewport(0, 0, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, raw.f);
    this._runPrep(W, H, o, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, raw.t); gl.generateMipmap(gl.TEXTURE_2D);
    const mixAmt = o.mix ?? 1;
    if (o.look) {
      const lp = this.prog(o.look);
      if (lp.hasBlocks) this.ensureBlocks();
      if (lp.hasEmoji) this.ensureEmoji();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, raw.t);
      gl.bindFramebuffer(gl.FRAMEBUFFER, src.f);
      this._runFx(lp, W, H, W / 100, W / 100, 0, o.look, o.time, mixAmt);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.generateMipmap(gl.TEXTURE_2D);
    }
    // small passes first, for filters where every pixel has to look far around itself. Each one sees the picture as src and the pass before it as glow
    if (o.fx.glow) { const [w, h] = this.glowSize(W, H);
      o.fx.glow.forEach((f, i) => { const g = this.prog(f), b = this.buffer((o.thumb ? "tg" : "mg") + i, w, h, true); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t);
        gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, w, h); this._runFx(g, w, h, c * w / W, ch * w / W, 0, f, o.time, 1); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, b.t); gl.generateMipmap(gl.TEXTURE_2D); }); }
    if (P.hasChars) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, letters); }
    if (P.hasBlocks) {
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.blocks);
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_3D, this.blockLut);
    }
    if (P.hasEmoji) {
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.emoji);
      gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_3D, this.emojiLut);
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t);
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null);
    if (!dst && (this.cv.width !== W || this.cv.height !== H)) { this.cv.width = W; this.cv.height = H; }
    gl.viewport(0, 0, W, H);
    this._runFx(P, W, H, c, ch, dst ? 0 : 1, o.fx, o.time, mixAmt, o.flare, o.stamp && prints.stampFor(o.fx, W, H), o.paper);
    if (dst) {
      if (o.thumbBtn) { this._kickThumbRead(W, H, o.thumbBtn, o.fx.id); return null; }
      const d = new Uint8ClampedArray(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return new ImageData(d, W, H);
    }
  }
}
