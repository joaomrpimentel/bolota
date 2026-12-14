// Brota — shader da cena (massinha via raymarching de SDF). Exporta window.BROTA_VS / BROTA_FS.
'use strict';
window.BROTA_VS = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.0-1.0,0,1); }`;

window.BROTA_FS = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes;
uniform float uTime, uFrame, uBlink, uPastel, uSquash, uRain, uSun, uNight;
uniform vec4 uPlant;   // x crescimento 0..5, y murcha, z molhado, w rachado
uniform vec2 uStone;   // x presença, y queda
uniform vec4 uBol;     // xyz posição, w presença
uniform vec4 uBolS;    // derreter, inchar, medo, sono
uniform float uWorm;   // 0..1 saindo da terra
uniform vec4 uCloud;   // xyz posição, w presença
uniform vec4 uBee;     // xyz posição, w presença
uniform vec4 uFly;     // xyz centro dos vagalumes, w raio

// ---------- ruído ----------
float h13(vec3 p){ p = fract(p*0.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x), mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x), mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y), f.z);
}

// ---------- primitivas ----------
float sdEll(vec3 p, vec3 r){ float k0 = length(p/r), k1 = length(p/(r*r)); return k0*(k0-1.0)/k1; }
float sdCap(vec3 p, vec3 a, vec3 b, float r){ vec3 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h)-r; }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }

// união suave que também mistura as cores: massinha apertada uma na outra
vec4 smU(vec4 a, vec4 b, float k){
  float h = clamp(0.5+0.5*(b.x-a.x)/k, 0., 1.);
  return vec4(mix(b.x,a.x,h)-k*h*(1.-h), mix(b.yzw,a.yzw,h));
}
vec4 U(vec4 a, vec4 b){ return b.x < a.x ? b : a; }
// cor -1 = volume envolvente (proxy): nunca é atingido, sombra e AO ignoram
vec4 PX(float d){ return vec4(d, vec3(-1)); }

vec3 lin(vec3 c){
  vec3 p = mix(c, vec3(1.0,0.98,0.97), 0.38);
  p = clamp(mix(vec3(dot(p, vec3(0.299,0.587,0.114))), p, 1.45), 0.0, 1.0);
  c = mix(c, p, uPastel);
  return pow(c, vec3(2.2));
}

// calombos de massinha; uFrame só avança durante animações ("ferve" em ciclo de 3 desenhos)
float lumpf(vec3 p){
  float boil = mod(uFrame, 3.0);
  return (vnoise(p*5.0 + vec3(boil*1.7, boil*0.9, 0))-0.5)*0.03 + (vnoise(p*23.0 + boil*3.1)-0.5)*0.008;
}

const vec3 PLANT = vec3(0.12, 1.03, -0.4);
const vec3 STONE = vec3(0.62, 1.01, -0.5);
const vec3 WORM  = vec3(-0.25, 1.0, 0.62);
const vec3 SUN   = vec3(2.3, 3.55, -2.2);

// ---------- planta: semente → broto → mudinha → árvore florida → frutas ----------
const vec3 DOTS[7] = vec3[7](vec3(0.2,0.5,0.84), vec3(-0.55,0.35,0.76), vec3(0.7,0.15,0.7), vec3(-0.15,0.85,0.5),
                             vec3(0.45,0.8,0.4), vec3(-0.8,0.1,0.58), vec3(0.05,0.05,1.0));
vec4 plant(vec3 p){
  float gp = uPlant.x, wilt = uPlant.y;
  float s0 = clamp(gp,0.,1.), s1 = clamp(gp-1.,0.,1.), s2 = clamp(gp-2.,0.,1.), s3 = clamp(gp-3.,0.,1.), s4 = clamp(gp-4.,0.,1.);
  vec3 q = p - PLANT;
  q.y /= 1.0 + uSquash; q.xz /= 1.0 - 0.5*uSquash;
  q.x -= wilt*0.35*q.y*q.y;                                        // murcha: tomba pro lado
  vec3 dead = lin(vec3(0.62,0.5,0.28));

  vec4 r = vec4(sdEll(q - vec3(0,0.02,0), vec3(0.11,0.075,0.09)*s0*(1.0-0.5*s2) + 0.001), lin(vec3(0.78,0.55,0.32)));
  if (gp < 1.02) return r;

  float h = 0.12 + 0.55*s1 + 0.45*s2 + 0.2*s3;
  float rad = 0.032 + 0.018*s2 + 0.05*s3;
  vec3 b = q; b.x -= 0.07*sin(b.y*2.6)*s1*(1.0-s3);
  vec3 green = mix(lin(vec3(0.36,0.66,0.24)), dead, wilt);
  vec3 stemC = mix(green, lin(vec3(0.5,0.33,0.2)), s3);
  float trunkR = rad * (1.0 + 0.5*s3*clamp(1.0 - b.y/h, 0., 1.));  // tronco mais grosso embaixo
  r = smU(r, vec4(sdCap(b, vec3(0), vec3(0,h,0), trunkR), stemC), 0.05);

  float ls = (0.55*s1 + 0.55*s2)*(1.0-s3);
  if (ls > 0.01){
    float hy = mix(h*0.92, h*0.55, s2);
    vec3 lq = b - vec3(0, hy, 0);
    lq.x = abs(lq.x);
    lq -= vec3(0.17*ls, 0.03*ls, 0);
    lq.xy = rot(0.5 - wilt*1.2) * lq.xy;
    r = smU(r, vec4(sdEll(lq, vec3(0.2,0.045,0.1)*ls + 0.001), mix(lin(vec3(0.44,0.76,0.28)), dead, wilt)), 0.04);
  }
  if (s3 > 0.01){
    vec3 cc = b - vec3(0, h + 0.2*s3, 0);
    vec3 leaf = mix(lin(vec3(0.34,0.64,0.27)), dead, wilt);
    float k = 0.42*s3;
    vec4 can = vec4(length(cc) - k, leaf);
    can = smU(can, vec4(length(cc - vec3(0.42,-0.12,0.05)*s3) - 0.32*s3, leaf), 0.1);
    can = smU(can, vec4(length(cc - vec3(-0.42,-0.08,0.1)*s3) - 0.32*s3, leaf), 0.1);
    can = smU(can, vec4(length(cc - vec3(0.05,0.24,-0.05)*s3) - 0.3*s3, leaf), 0.1);
    r = smU(r, can, 0.08);
    // flores que viram frutas
    vec3 dc = mix(lin(vec3(0.97,0.6,0.72)), lin(vec3(0.95,0.36,0.22)), s4);
    float ds = 0.055*s3*(1.0-s4) + 0.08*s4;
    for (int i=0; i<7; i++){
      vec3 dp = cc - normalize(DOTS[i])*k*1.02;
      r = smU(r, vec4(length(dp) - ds, dc), 0.015);
    }
  }
  return r;
}

// ---------- Bolota ----------
vec4 critter(vec3 p){
  float melt = uBolS.x, bloat = uBolS.y, scared = uBolS.z, sleep = uBolS.w;
  float sc = uBol.w * (1.0 + 0.45*bloat) * (1.0 - 0.3*scared);
  float bob = 0.012*sin(uTime*2.2)*(1.0-melt);
  vec3 q = (p - uBol.xyz - vec3(0, bob, 0)) / sc;
  q.xz = rot(-0.35) * q.xz;
  vec3 purple = mix(lin(vec3(0.58,0.5,0.86)), lin(vec3(0.82,0.5,0.8)), bloat*0.6);
  vec4 r = vec4(sdEll(q - vec3(0,-0.17*melt,0), mix(vec3(0.27, 0.22 + bob, 0.25), vec3(0.46,0.06,0.42), melt)), purple);
  vec3 fq = q; fq.x = abs(fq.x);
  if (melt < 0.9)
    r = smU(r, vec4(sdEll(fq - vec3(0.13,-0.19,0.08), vec3(0.08,0.05,0.09)*(1.0-melt) + 0.01), lin(vec3(0.5,0.42,0.78))), 0.04);
  float top = mix(0.18, -0.12, melt);
  r = smU(r, vec4(sdCap(q, vec3(0,top,0), vec3(0.04,top+0.15,0), 0.018), lin(vec3(0.36,0.66,0.24))), 0.03);
  vec3 lq = q - vec3(0.1,top+0.18,0); lq.xy = rot(0.5)*lq.xy;
  r = smU(r, vec4(sdEll(lq, vec3(0.08,0.025,0.05)), lin(vec3(0.44,0.76,0.28))), 0.02);
  vec3 cq = q; cq.x = abs(cq.x);
  float ch = 1.0 + 0.6*bloat;
  r = smU(r, vec4(sdEll(cq - mix(vec3(0.16,-0.04,0.17), vec3(0.2,-0.13,0.3), melt), vec3(0.05,0.03,0.025)*ch), lin(vec3(0.98,0.56,0.62))), 0.015);
  vec3 eq = q; eq.x = abs(eq.x); eq -= mix(vec3(0.085, 0.05, 0.2), vec3(0.1, -0.1, 0.3), melt);
  if (uBlink > 0.5 && sleep < 0.5){
    float er = 1.0 + 0.25*scared;
    r = U(r, vec4(sdEll(eq, vec3(0.06, 0.065, 0.045)*er), lin(vec3(0.98,0.97,0.94))));
    r = U(r, vec4(length(eq - vec3(-0.008,0.0,0.04)) - 0.03*(1.0-0.3*scared), vec3(0.012)));
  } else {
    r = U(r, vec4(sdCap(eq, vec3(-0.045,-0.005,0.03), vec3(0.045,-0.005,0.03), 0.013), lin(vec3(0.3,0.22,0.35))));
  }
  r.x *= sc;
  return r;
}

vec4 worm(vec3 p){
  vec3 q = p - WORM;
  float H = 0.3*uWorm, sw = 0.05*sin(uTime*2.0);
  vec4 r = vec4(sdCap(q, vec3(0,-0.2,0), vec3(sw*uWorm, H - 0.05, 0), 0.05), lin(vec3(0.94,0.56,0.55)));
  // aneizinhos
  float ring = smoothstep(0.6, 0.9, sin(q.y*55.0));
  r.yzw = mix(r.yzw, lin(vec3(0.85,0.45,0.48)), ring*0.6);
  if (uWorm > 0.6){
    vec3 eq = q - vec3(sw*uWorm, H - 0.05, 0); eq.x = abs(eq.x);
    r = U(r, vec4(length(eq - vec3(0.02,0.015,0.042)) - 0.012, vec3(0.012)));
  }
  return r;
}

vec4 cloud(vec3 p){
  vec3 q = (p - uCloud.xyz) / uCloud.w;
  vec3 c = mix(lin(vec3(0.95,0.96,0.99)), lin(vec3(0.7,0.74,0.82)), uRain);
  vec4 r = vec4(length(q) - 0.36, c);
  r = smU(r, vec4(length(q - vec3(0.38,-0.06,0)) - 0.27, c), 0.12);
  r = smU(r, vec4(length(q - vec3(-0.37,-0.08,0.05)) - 0.25, c), 0.12);
  r = smU(r, vec4(length(q - vec3(0.1,0.2,-0.02)) - 0.28, c), 0.12);
  r.x *= uCloud.w;
  return r;
}

vec4 rain(vec3 p){
  float cyl = max(length(p.xz - uCloud.xz) - 0.55, max(p.y - (uCloud.y - 0.15), 1.0 - p.y));
  if (cyl > 0.15) return PX(cyl);
  vec3 cs = vec3(0.22, 0.42, 0.22);
  vec3 r = p - uCloud.xyz; r.y += uTime*3.2;
  vec3 id = floor(r/cs);
  vec3 l = mod(r, cs) - cs*0.5;
  l.xz -= (vec2(h13(id), h13(id+7.1)) - 0.5)*0.08;
  l.y  -= (h13(id+3.3) - 0.5)*0.2;
  float d = sdCap(l, vec3(0,-0.035,0), vec3(0,0.035,0), 0.02*uRain);
  d = min(d, 0.08);                                               // não pula gotas de células vizinhas
  return vec4(max(d, cyl), lin(vec3(0.45,0.66,0.96)));
}

vec4 sun(vec3 p){
  vec3 q = p - SUN;
  float s = uSun;
  vec3 y = lin(vec3(1.0,0.8,0.3));
  vec4 r = vec4(length(q) - 0.34*s, y);
  float sect = 6.2831/8.0;
  float a = atan(q.y, q.x) + uTime*0.15; a = mod(a + sect*0.5, sect) - sect*0.5;
  vec3 rq = vec3(cos(a)*length(q.xy), sin(a)*length(q.xy), q.z);
  r = smU(r, vec4(sdCap(rq, vec3(0.46*s,0,0), vec3(0.62*s,0,0), 0.055*s), lin(vec3(1.0,0.68,0.25))), 0.03);
  return r;
}

vec4 bee(vec3 p){
  vec3 q = (p - uBee.xyz) / uBee.w;
  float stripe = step(0.5, fract(q.x*13.0 + 0.25));
  vec4 r = vec4(sdEll(q, vec3(0.085,0.06,0.06)), mix(lin(vec3(1.0,0.8,0.22)), vec3(0.03), stripe*step(abs(q.x), 0.06)));
  vec3 wq = q; wq.z = abs(wq.z);
  float flap = 0.4*sin(uTime*40.0);
  wq -= vec3(-0.01,0.06,0.035); wq.yz = rot(flap) * wq.yz;
  r = U(r, vec4(sdEll(wq, vec3(0.045,0.022,0.04)), lin(vec3(0.93,0.95,1.0))));
  r.x *= uBee.w;
  return r;
}

bool gFull = false;   // true: ignora o volume envolvente externo (AO)
bool gShadow = false; // true: sol e abelha não fazem sombra
vec4 map(vec3 p){
  // cenário: chão + fundo curvo (ciclorama de papel)
  vec4 r = smU(vec4(p.y, lin(vec3(0.9,0.84,0.72))), vec4(p.z+3.2, lin(vec3(0.74,0.84,0.9))), 1.6);

  // céu: nuvem, chuva, sol, abelha (cada um com esfera envolvente)
  if (uCloud.w > 0.01){
    float d = length(p - uCloud.xyz) - 0.85*uCloud.w;
    r = d < 0.1 ? U(r, cloud(p)) : U(r, PX(d));
    if (uRain > 0.01) r = U(r, rain(p));
  }
  if (uSun > 0.01 && !gShadow){
    float d = length(p - SUN) - 0.75;
    r = d < 0.1 ? U(r, sun(p)) : U(r, PX(d));
  }
  if (uBee.w > 0.01 && !gShadow){
    float d = length(p - uBee.xyz) - 0.16*uBee.w;
    r = d < 0.1 ? U(r, bee(p)) : U(r, PX(d));
  }
  // Bolota e pedra podem estar caindo do céu: ficam fora do volume da ilha
  if (uBol.w > 0.01){
    float d = length(p - uBol.xyz) - 0.62*(1.0 + 0.45*uBolS.y);
    if (d < 0.1){ vec4 c = critter(p); c.x += lumpf(p)*0.7; r = U(r, c); } else r = U(r, PX(d));
  }

  // volume envolvente da ilha (limite inferior conservador)
  float bnd = (length((p - vec3(0,1.45,-0.1)) / vec3(2.1,2.25,1.9)) - 1.0) * 1.9;
  if (bnd > 0.2 && !gFull) return U(r, PX(bnd));

  float lump = lumpf(p);
  vec3 soil = lin(vec3(0.6,0.36,0.22)) * mix(1.0, 0.62, uPlant.z);
  vec4 isl = vec4(sdEll(p - vec3(0,0.47,0), vec3(1.8,0.55,1.5)), soil);
  isl = smU(isl, vec4(sdEll(p - vec3(0.1,0.18,0.05), vec3(1.2,0.35,1.0)), lin(vec3(0.52,0.3,0.18)) * mix(1.0, 0.62, uPlant.z)), 0.3);
  vec3 gc = mix(lin(vec3(0.47,0.74,0.32)), lin(vec3(0.78,0.68,0.4)), uPlant.w) * mix(1.0, 0.8, uPlant.z);
  // rachaduras na grama seca
  float crack = uPlant.w * smoothstep(0.035, 0.0, abs(vnoise(p*3.2) - 0.5)) * step(0.9, p.y);
  gc = mix(gc, lin(vec3(0.42,0.3,0.18)), crack);
  isl = smU(isl, vec4(sdEll(p - vec3(0,0.85,0), vec3(1.8,0.22,1.52)), gc), 0.06);

  if (uStone.x > 0.01){
    vec3 stone = lin(vec3(0.6,0.62,0.68));
    vec3 sp = p - STONE - vec3(0, uStone.y, 0);
    isl = smU(isl, vec4(sdEll(sp, vec3(0.24,0.17,0.2)*uStone.x), stone), uStone.y > 0.05 ? 0.001 : 0.05);
    isl = smU(isl, vec4(sdEll(sp - vec3(0.27,-0.04,0.22), vec3(0.09,0.06,0.08)*uStone.x), stone), 0.04);
  }
  vec4 obj = isl;
  if (uPlant.x > 0.01){
    float dp = length(p - PLANT - vec3(0,1.2,0)) - 1.5;
    obj = dp < 0.1 ? smU(obj, plant(p), 0.04) : U(obj, PX(dp));
  }
  if (uWorm > 0.01){
    float dw = length(p - WORM - vec3(0,0.05,0)) - 0.4;
    obj = dw < 0.1 ? smU(obj, worm(p), 0.03) : U(obj, PX(dw));
  }
  obj.x += lump;
  return U(r, obj);
}

vec3 normal(vec3 p){
  vec2 e = vec2(0.0015, 0);
  return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x, map(p+e.yxy).x-map(p-e.yxy).x, map(p+e.yyx).x-map(p-e.yyx).x));
}
float shadow(vec3 ro, vec3 rd){
  float res = 1.0, t = 0.02; gShadow = true;
  for (int i=0; i<40; i++){
    vec4 m = map(ro + rd*t); float h = m.x;
    if (m.y >= 0.0) res = min(res, 9.0*h/t);
    t += clamp(h, 0.015, 0.25);
    if (res < 0.002 || t > 6.0) break;
  }
  gShadow = false;
  return clamp(res, 0., 1.);
}
float ao(vec3 p, vec3 n){
  float o = 0.0, s = 1.0; gFull = true;
  for (int i=1; i<=5; i++){ float h = 0.03*float(i)*float(i); vec4 m = map(p+n*h); o += (h - (m.y < 0.0 ? h : m.x))*s; s *= 0.75; }
  gFull = false;
  return clamp(1.0 - 1.6*o, 0., 1.);
}

void main(){
  vec2 uv = (2.0*gl_FragCoord.xy - uRes) / min(uRes.y, uRes.x/1.7);
  vec3 ro = vec3(0.0, 3.0, 5.7), ta = vec3(0.0, 1.45, 0.0);
  vec3 ww = normalize(ta-ro), uu = normalize(cross(ww, vec3(0,1,0))), vv = cross(uu, ww);
  vec3 rd = normalize(uv.x*uu + uv.y*vv + 2.35*ww);

  float t = 0.0; vec4 m = vec4(0);
  for (int i=0; i<128; i++){
    m = map(ro + rd*t);
    if (m.x < 0.0008*t) break;
    t += m.x*0.8;
    if (t > 16.0) break;
  }
  vec3 p = ro + rd*t, n = normal(p), alb = max(m.yzw, 0.0);
  float night = uNight;
  vec3 L = normalize(mix(vec3(-0.65, 0.95, 0.55), vec3(0.5, 0.9, 0.3), night));
  float dif = clamp((dot(n,L) + 0.3)/1.3, 0., 1.);
  float sh = shadow(p + n*0.01, L);
  float occ = ao(p, n);
  float sky = 0.5 + 0.5*n.y;
  float bounce = clamp(0.5 - 0.5*n.y, 0., 1.);
  vec3 hv = normalize(L - rd);
  float spe = pow(clamp(dot(n,hv),0.,1.), 18.0) * (0.12 + 0.25*uPlant.z) * sh;
  float fre = pow(1.0 - clamp(dot(n,-rd),0.,1.), 3.0);

  vec3 key = mix(vec3(1.0,0.9,0.78)*2.1*(1.0 + 0.15*uSun), vec3(0.45,0.55,0.95)*0.5, night) * (1.0 - 0.35*uRain);
  vec3 amb = mix(vec3(0.5,0.6,0.75)*0.55, vec3(0.22,0.28,0.55)*0.32, night);
  vec3 col = alb * key * dif * mix(0.3 + 0.15*uPastel, 1.0, sh);
  col += alb * amb * sky * occ;
  col += alb * vec3(0.6,0.45,0.3) * 0.25 * bounce * occ * (1.0 - 0.7*night);
  col += alb * alb * 0.35 * fre * occ * (1.0 - 0.6*night);
  col += key * 0.45 * spe;
  col *= mix(0.55, 1.0, occ);
  if (uSun > 0.01 && length(p - SUN) < 0.8) col += alb * 0.9 * uSun;   // sol brilha

  // vagalumes: brilho ao longo do raio
  if (night > 0.01){
    vec3 g = vec3(0);
    for (int i=0; i<7; i++){
      float fi = float(i);
      float a = uTime*0.45 + fi*0.9;
      vec3 fp = uFly.xyz + vec3(cos(a)*uFly.w, 0.25*sin(uTime*1.3 + fi*2.1), sin(a)*uFly.w*0.7);
      float tc = dot(fp - ro, rd);
      if (tc > 0.0 && tc < t + 0.2){
        float d = length(ro + rd*tc - fp);
        float bl = 0.55 + 0.45*sin(uTime*3.0 + fi*2.3);
        g += vec3(0.85,1.0,0.45) * bl * (exp(-d*d*2500.0)*1.6 + exp(-d*d*90.0)*0.22);
      }
    }
    col += g * night;
  }

  col = col / (1.0 + col*0.55);
  col = pow(col, vec3(1.0/2.2));
  vec2 q = gl_FragCoord.xy / uRes;
  col *= 0.75 + 0.25*pow(16.0*q.x*q.y*(1.0-q.x)*(1.0-q.y), 0.25);
  o = vec4(col, 1);
}`;
