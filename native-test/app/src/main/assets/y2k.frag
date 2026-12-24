#version 300 es
precision highp float;precision highp int;precision highp sampler2DArray;precision highp sampler3D;
uniform sampler2D src,chars;uniform sampler2DArray blocks,emoji;uniform sampler3D blockLut,emojiLut;
uniform vec4 PR[8];uniform vec2 R,C;uniform vec3 D;uniform float T,F,X,M;out vec4 outc;
float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 S(vec2 p,float w){return textureLod(src,p/R,log2(max(w,1.))).rgb;}
vec3 K(vec2 m){vec3 a=S(m,C.x*.7);return clamp(a+(a-S(m,C.x*3.))*.4,0.,1.);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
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
float bx(vec2 q,vec2 c,vec2 h){vec2 d=abs(q-c)-h;return smoothstep(.03,-.03,max(d.x,d.y));}
float seg(vec2 q,int n){int B[10]=int[10](63,6,91,79,102,109,125,7,127,111);int b=B[n];float r=0.;
if((b&1)>0)r+=bx(q,vec2(.5,.06),vec2(.33,.05));if((b&2)>0)r+=bx(q,vec2(.92,.28),vec2(.08,.17));if((b&4)>0)r+=bx(q,vec2(.92,.72),vec2(.08,.17));if((b&8)>0)r+=bx(q,vec2(.5,.94),vec2(.33,.05));
if((b&16)>0)r+=bx(q,vec2(.08,.72),vec2(.08,.17));if((b&32)>0)r+=bx(q,vec2(.08,.28),vec2(.08,.17));if((b&64)>0)r+=bx(q,vec2(.5,.5),vec2(.33,.05));return min(r,1.);}
float stamp(vec2 p){float w=min(R.x,R.y)*.03,a=w*1.45;vec2 z=p-vec2(R.x-a*8.-w*1.6,R.y-w*4.);if(z.x<0.||z.y<0.||z.y>w*1.8||z.x>a*8.)return 0.;
int i=int(z.x/a);vec2 q=vec2((z.x-float(i)*a)/w,z.y/(w*1.8));if(q.x>1.||i==2||i==5)return 0.;float n=i<2?D.x:i<5?D.y:D.z;int d=int(n+.5);d=(i%3==0)?(d/10)%10:d%10;return seg(q,d);}float ln(float d,float t){return smoothstep(t,t*.4,abs(d));}
  float hud(vec2 p){float m=min(R.x,R.y),t=.0055*m;vec2 a=abs(p-R*.5),h=vec2(.17,.13)*m;float d=max(a.x-h.x,a.y-h.y),r=ln(d,t)*step(h.x*.55,a.x)*step(h.y*.5,a.y);
    r+=step(max(a.x,a.y),t*.5)*0.+ln(a.x,t*.7)*step(a.y,.018*m)+ln(a.y,t*.7)*step(a.x,.018*m);vec2 b=p-vec2(.06*m,R.y-.085*m),q=b/m;
    if(q.x>-.01&&q.x<.1&&q.y>-.01&&q.y<.05){vec2 e=abs(q-vec2(.036,.019))-vec2(.036,.019);r+=ln(max(e.x,e.y),.005);r+=step(.074,q.x)*step(q.x,.081)*step(.011,q.y)*step(q.y,.027);r+=step(.009,q.x)*step(q.x,.063)*step(.009,q.y)*step(q.y,.029)*step(.25,fract((q.x-.009)/.018));}return min(r,1.);}
  vec3 fx(vec2 p){float u=R.x/400.;vec2 v=p/R;float s=PR[2].x>0.?max(1.,min(R.x,R.y)/PR[2].x):1.;vec3 k=S(p,s*1.15);k+=(k-S(p,s*2.6+1.2*u))*PR[1].y;
    if(PR[2].y>0.){vec2 m=(floor(p/(8.*s))+.5)*8.*s;vec3 z=S(m,8.*s);k=mix(k,L(k)+(z-L(z))*1.05,PR[2].y);k+=(L(z)-L(k))*PR[2].y*.13*(.5+h21(m));}
    vec3 w=S(p,5.*u),b=S(p,18.*u);k+=vec3(.42,.08,.75)*max(0.,L(w)-L(k))*smoothstep(.6,.95,L(w))*PR[2].w*2.;k=1.-(1.-clamp(k,0.,1.))*(1.-b*b*PR[4].w);
    if(PR[5].y>0.){float a=0.;for(int i=0;i<8;i++)a+=smoothstep(.86,1.,L(S(vec2(p.x,(float(i)+.5)/8.*R.y),5.*u)));k+=vec3(.75,.6,1.)*min(a*.12,.5)*PR[5].y;}
    k*=PR[0].rgb;float f=smoothstep(1.,.1,length((v-vec2(.5,.45))*vec2(1.,1.1)));k*=mix(1.,.36+1.2*f,PR[3].x);k*=PR[2].z;
    k=mix(vec3(L(k)),k,PR[0].w);k=clamp(k,0.,1.);float c=PR[1].x;k=c>0.?mix(k,smoothstep(0.,1.,k),c):mix(k,.5+(k-.5)*.6,-c);k=PR[4].rgb+k*(1.-PR[4].rgb);
    float l=L(k),z=max(s,1.1*u);vec2 q=p/z+fract(T)*31.;k+=(h21(floor(q))-.5)*PR[1].z*(1.15-l);k+=(vec3(vn(q*.33),vn(q*.33+50.),vn(q*.33+90.))-.5)*PR[1].w*(1.2-l);
    if(PR[5].z>0.)k=floor(k*PR[5].z+bayer(floor(p/z)))/PR[5].z;if(PR[5].x>0.)k*=1.-PR[5].x*step(.5,fract(p.y/(3.2*u)));k*=1.-PR[3].y*pow(length(v-.5)*1.25,3.);
    float o=PR[3].z;if(o>0.){float d=stamp(p),g=stamp(p+vec2(1.4*u,0.))+stamp(p-vec2(1.4*u,0.));vec3 t=o<1.5?vec3(1.,.58,.12):o<2.5?vec3(1.,.92,.35):vec3(.96);k=mix(k,t,clamp(d+g*.22,0.,1.));}if(PR[3].w>0.)k=mix(k,vec3(.97),hud(p)*.92);return k;}
void main(){vec2 p=gl_FragCoord.xy;if(F>.5)p.y=R.y-p.y;vec3 c=clamp(fx(p),0.,1.);if(M<.999)c=mix(S(p,1.),c,M);outc=vec4(c,1);}