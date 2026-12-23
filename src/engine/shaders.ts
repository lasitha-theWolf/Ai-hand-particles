// GLSL ES 3.00. `#version` has to be the very first characters of each shader.

/** One triangle that covers the whole target. */
export const fullscreenVert = `#version 300 es
out vec2 uv; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); uv=p*.5+.5; gl_Position=vec4(p,0,1);}
`;

/** One pixel is one particle: reads its position and velocity, writes the next ones. */
export const simulateFrag = `#version 300 es
precision highp float; precision highp int;
in vec2 uv; layout(location=0) out vec4 oP; layout(location=1) out vec4 oV;
uniform sampler2D tP, tV;
uniform float t, dt, blend; uniform int world, prevWorld; uniform float N;
uniform vec4 H[42];      // 21 points x 2 hands: xyz, w = how present the hand is (0..1)
uniform vec4 HV[42];     // their velocity
uniform vec4 pinch[2];   // xyz, w = pinch strength
uniform vec4 stretch;    // axis.xy, amount, how present two hands are
uniform vec3 mid;        // the middle between two hands
const ivec2 B[21]=ivec2[21](ivec2(0,1),ivec2(1,2),ivec2(2,3),ivec2(3,4),ivec2(0,5),ivec2(5,6),ivec2(6,7),ivec2(7,8),ivec2(5,9),ivec2(9,10),ivec2(10,11),ivec2(11,12),ivec2(9,13),ivec2(13,14),ivec2(14,15),ivec2(15,16),ivec2(13,17),ivec2(17,18),ivec2(18,19),ivec2(19,20),ivec2(0,17));
// integer hash: float hashes lose precision past ~100,000 particles and draw stripes
vec3 h3(uint n){ uvec3 v=uvec3(n,n^0x9E3779B9u,n+0x7F4A7C15u)*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return vec3(v>>8u)/16777216.; }
mat3 ry(float a){ float c=cos(a),s=sin(a); return mat3(c,0,-s, 0,1,0, s,0,c); }
mat3 rx(float a){ float c=cos(a),s=sin(a); return mat3(1,0,0, 0,c,s, 0,-s,c); }
// cheap divergence-free flow: makes the motion look like smoke instead of noise
vec3 flow(vec3 p){ return vec3(sin(p.y*2.3+t*.5)+cos(p.z*3.1-t*.3), sin(p.z*2.7+t*.4)+cos(p.x*2.9+t*.2), sin(p.x*3.3-t*.35)+cos(p.y*2.1+t*.45)); }

// where particle i wants to be in each world
vec3 home(int w, float i, vec3 p){
  float u=(i+.5)/N; uint n=uint(i); vec3 r=h3(n);
  if(w==0){ float y=1.-2.*u, a=float((n*2654435769u)>>8u)/16777216.*6.2831853, q=sqrt(1.-y*y); vec3 s=vec3(cos(a)*q,y,sin(a)*q);
    return ry(t*.25)*rx(.35)*s*(.52+.035*r.x*r.x+.015*sin(s.y*9.+t*1.4)); }
  if(w==1){ float q=.07+pow(u,.62)*.98, arm=floor(r.x*3.), a=arm*2.0943951+q*5.2-t*.28/(q+.25);
    vec3 m=h3(n+9u); a+=(m.x-.5)*(.35+m.y*m.y*2.6)/(1.+q*1.4); vec3 g=vec3(cos(a)*q,(r.z-.5)*.16*exp(-q*2.4)*(r.y+.4),sin(a)*q);
    if(m.z>.90) g=normalize(h3(n+31u)-.5)*.17*sqrt(r.y); return rx(-.82)*g; }
  if(w==2){ float k=floor(r.z*5.), a=u*6.2831853*3.+k*1.2566; float R=.42+.16*cos(1.5*a+t*.5+k*.5);
    vec3 c=vec3(cos(a)*R, sin(a*1.5+t*.35+k*.3)*.40, sin(a)*R); float w2=.006+.05*pow(r.y,4.);
    return ry(t*.32)*c+(r-.5)*w2*2.; }
  // world 3: walk along the bones of the tracked hand
  int hand=(H[21].w>.05 && (H[0].w<=.05 || r.x>.5))?21:0; if(H[hand].w<=.05) return normalize(p+1e-4)*(.45+.5*r.y)+.05*flow(p);
  ivec2 b=B[int(mod(i,21.))]; float f=r.y; vec3 a=H[hand+b.x].xyz, c=H[hand+b.y].xyz; if(h3(n+5u).x<.34){ a=mix(H[hand+1].xyz,H[hand].xyz,r.x); c=mix(H[hand+5].xyz,H[hand+17].xyz,r.x); b.x=9; }
  float tip=mod(i,21.)<4.?1.:.85; vec3 o=normalize(r-.5+1e-4)*pow(r.z,.5)*.17*distance(H[hand+5].xyz,H[hand+9].xyz)*tip*(b.x==9?1.2:1.); return mix(a,c,f)+o; }

void main(){
  ivec2 px=ivec2(gl_FragCoord.xy); vec4 P=texelFetch(tP,px,0), V=texelFetch(tV,px,0); vec3 p=P.xyz, v=V.xyz;
  float i=float(px.x)+float(px.y)*float(textureSize(tP,0).x); float r=h3(uint(i)+77u).x;
  vec3 T=home(world,i,p); if(blend<1.) T=mix(home(prevWorld,i,p),T,smoothstep(0.,1.,clamp(blend*1.7-r*.7,0.,1.)));
  if(world!=3){ // two hands: grow the shape and pull it along the line between the hands
    vec2 ax=stretch.xy; float al=dot(T.xy,ax); vec2 pe=T.xy-ax*al; vec3 S=vec3(ax*al*(1.+stretch.z*1.1)+pe*(1.+stretch.z*.35),T.z*(1.+stretch.z*.35));
    T=mix(T,S+mid*.55,stretch.w); }
  float k=world==3?26.:(world==2?7.:9.); vec3 a=(T-p)*k*(.6+.8*r); a+=flow(p*1.7)*(world==2?.22:.10);
  for(int j=0;j<42;j++){ float w=H[j].w; if(w<.02||world==3) continue; vec3 d=p-H[j].xyz; d.z*=.55; float q=dot(d,d);
    float g=exp(-q*52.)*w; a+=d/(sqrt(q)+.03)*g*7.5*(1.-pinch[j/21].w); a+=HV[j].xyz*g*3.2; }
  for(int j=0;j<2;j++){ if(pinch[j].w<.02||world==3) continue; vec3 d=pinch[j].xyz-p; float q=length(d)+.05; vec3 n=d/q;
    a+=pinch[j].w*(n*7./(q*1.4+.35)+cross(n,vec3(0,0,1))*5./(q*2.+.4)); }
  v+=a*dt; v*=exp(-dt*(world==3?8.:3.1)); float s=length(v); if(s>6.) v*=6./s; p+=v*dt;
  oP=vec4(p,1); oV=vec4(v,mix(V.w,min(length(v)*.55,1.6),.12)); }
`;

/** Places every particle on screen and picks its colour. */
export const particleVert = `#version 300 es
precision highp float; precision highp int; uniform sampler2D tP,tV; uniform vec2 res; uniform vec4 view; uniform float px, gain, blend; uniform int world, prevWorld; uniform vec3 pal[12]; out vec3 c;
void main(){ int s=textureSize(tP,0).x; ivec2 u=ivec2(gl_VertexID%s, gl_VertexID/s); vec3 p=texelFetch(tP,u,0).xyz; float e=texelFetch(tV,u,0).w;
  float z=2.6-p.z; vec2 q=p.xy*2.6/z*view.z+view.xy; gl_Position=vec4(q/vec2(res.x/res.y,1.),0,1);
  uint n=uint(gl_VertexID)*747796405u+2891336453u; n=((n>>((n>>28u)+4u))^n)*277803737u; float r=float(((n>>22u)^n)>>8u)/16777216., sp=step(.985,r);
  gl_PointSize=clamp(px*(1.+sp*1.2)*2.6/z,1.,9.);
  float d=clamp(length(p.xy)*1.1,0.,1.); vec3 A=mix(mix(pal[world*3],pal[world*3+1],smoothstep(.1,.9,mix(d,r,.35))),pal[world*3+2],clamp(e*.8+sp*.5,0.,1.));
  vec3 A0=mix(mix(pal[prevWorld*3],pal[prevWorld*3+1],smoothstep(.1,.9,mix(d,r,.35))),pal[prevWorld*3+2],clamp(e*.8+sp*.5,0.,1.));
  float fade=smoothstep(4.2,2.0,z)*.75+.25; c=mix(A0,A,clamp(blend,0.,1.))*gain*(world==3?.34:1.)*(.6+e*.5+sp*1.6)*fade; }
`;

/** A soft round dot. */
export const particleFrag = `#version 300 es
precision highp float; in vec3 c; out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q); if(d>1.) discard; o=vec4(c*(1.-d)*(1.-d*.4),1);}
`;

/** One direction of a Gaussian blur, for the glow. */
export const blurFrag = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D a; uniform vec2 d; void main(){ vec3 s=texture(a,uv).rgb*.227;
 s+=(texture(a,uv+d*1.385).rgb+texture(a,uv-d*1.385).rgb)*.316; s+=(texture(a,uv+d*3.231).rgb+texture(a,uv-d*3.231).rgb)*.0703; o=vec4(s,1);}
`;

/** Adds the glow, tone maps, and dithers so dark areas don't band. */
export const compositeFrag = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D a,b,c; uniform vec3 bg; uniform float t; void main(){ vec3 s=texture(a,uv).rgb+texture(b,uv).rgb*.55+texture(c,uv).rgb*.5;
 s=1.-exp(-s*1.25); vec2 q=uv-.5; s+=bg*(1.-dot(q,q)*1.6); float n=fract(sin(dot(gl_FragCoord.xy+t,vec2(12.9898,78.233)))*43758.5453); o=vec4(s+(n-.5)/255.,1);}
`;
