// Brota — shader da cena (massinha via raymarching de SDF). Exporta window.BROTA_VS / BROTA_FS.
'use strict';
window.BROTA_VS = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.0-1.0,0,1); }`;

window.BROTA_FS = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes;
uniform float uTime, uFrame, uFrameB, uSunFrame, uBlink, uPastel, uSquash, uRain, uSun, uNight;
uniform vec4 uPlant;   // x crescimento 0..5, y murcha, z molhado, w rachado
uniform vec2 uStone;   // x presença, y queda
uniform vec4 uBol;     // xyz posição, w presença
uniform vec4 uBolS;    // derreter, inchar, medo, sono
uniform vec4 uBolA;    // achatar/esticar, inclinar pra frente, braço esq, braço dir
uniform vec4 uBolB;    // boca, giro, susto (olhos), balanço lateral
uniform float uWorm;   // 0..1 saindo da terra (passa de 1 no "boing")
uniform vec4 uCloud;   // xyz posição, w presença
uniform vec4 uBee;     // xyz posição, w presença
uniform vec4 uFly;     // xyz centro dos vagalumes, w raio
uniform vec4 uFruit;   // xyz posição, w raio (fruta caindo)
uniform vec4 uExtra;
uniform float uIcon;   // 0 cena; >0 ícone do botão (só o objeto, fundo transparente); 8 = vagalume
uniform vec3 uCam, uTa; uniform float uFocal;
uniform vec2 uView;    // x escala (px por unidade), y deslocamento do centro pra cima (px): cena acima da bandeja
uniform vec4 uEmo[6];  // expressões da Bolota: xyz posição, w escala
uniform float uEmoN;   // quantas expressões ativas (compactadas no começo do array)
uniform vec4 uEmoB;    // esfera que envolve todas as expressões ativas
uniform vec4 uEmoK[6]; // x tipo (1 ! · 2 ? · 3 coração · 4 … · 5 Z · 6 nota · 7 gota · 8 brilho), y giro, z balão (0/1)   // x queda da semente, y sol abaixo do lugar, z aperto da nuvem, w achatar abelha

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
// cápsula que afina (raio ra em a, rb em b): raios de sol, gotas
float sdCone(vec3 p, vec3 a, vec3 b, float ra, float rb){
  vec3 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h)-mix(ra,rb,h);
}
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
float lumpB(vec3 p, float frame){
  float boil = mod(frame, 3.0);
  return (vnoise(p*5.0 + vec3(boil*1.7, boil*0.9, 0))-0.5)*0.03 + (vnoise(p*23.0 + boil*3.1)-0.5)*0.008;
}
bool gNoLump = false;  // sombra e AO: calombos não mudam nada visível
float lumpf(vec3 p){ return gNoLump ? 0.0 : lumpB(p, uFrame); }
// versão para objetos pequenos: calombos mais finos
float lumpS(vec3 p){
  if (gNoLump) return 0.0;
  float boil = mod(uFrame, 3.0);
  return (vnoise(p*11.0 + vec3(boil*1.7, boil*0.9, 0))-0.5)*0.016 + (vnoise(p*31.0 + boil*3.1)-0.5)*0.006;
}

const vec3 PLANT = vec3(0.12, 1.03, -0.4);
const vec3 STONE = vec3(0.62, 1.01, -0.5);
const vec3 WORM  = vec3(-0.25, 1.0, 0.62);
const vec3 SUN   = vec3(2.3, 3.25, -2.2);
const vec3 DARK  = vec3(0.03, 0.02, 0.03);

// ---------- planta: semente → broto → mudinha → árvore florida → frutas ----------
const vec3 DOTS[7] = vec3[7](vec3(0.2004,0.5011,0.8419), vec3(-0.5493,0.3495,0.7590), vec3(0.6991,0.1498,0.6991), vec3(-0.1504,0.8521,0.5013), vec3(0.4494,0.7990,0.3995), vec3(-0.8055,0.1007,0.5840), vec3(0.0499,0.0499,0.9975));
vec4 plant(vec3 p){
  float gp = uPlant.x, wilt = uPlant.y;
  float s0 = clamp(gp,0.,1.), s1 = clamp(gp-1.,0.,1.), s2 = clamp(gp-2.,0.,1.), s3 = clamp(gp-3.,0.,1.), s4 = clamp(gp-4.,0.,1.);
  vec3 q = p - PLANT;
  q.y /= 1.0 + uSquash; q.xz /= 1.0 - 0.5*uSquash;
  q.x -= wilt*0.35*q.y*q.y;                                        // murcha: tomba pro lado
  vec3 dead = lin(vec3(0.62,0.5,0.28));

  vec4 r = vec4(sdEll(q - vec3(0,0.02+uExtra.x,0), vec3(0.11,0.075,0.09)*s0*(1.0-0.5*s2) + 0.001), lin(vec3(0.78,0.55,0.32)));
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
    vec3 dc = mix(lin(vec3(0.97,0.6,0.72)), lin(vec3(0.95,0.36,0.22)), s4);
    float ds = 0.055*s3*(1.0-s4) + 0.08*s4;
    for (int i=0; i<7; i++){
      vec3 dp = cc - DOTS[i]*k*1.02;
      r = smU(r, vec4(length(dp) - ds, dc), 0.015);
    }
  }
  return r;
}

// ---------- Bolota ----------
vec4 critter(vec3 p){
  float melt = uBolS.x, bloat = uBolS.y, scared = uBolS.z, sleep = uBolS.w;
  float sq = uBolA.x, fwd = uBolA.y, armL = uBolA.z, armR = uBolA.w;
  float mouth = uBolB.x, yaw = uBolB.y, sur = uBolB.z, sway = uBolB.w;
  float sc = uBol.w * (1.0 + 0.45*bloat) * (1.0 - 0.3*scared);
  float bob = 0.012*sin(uTime*2.2)*(1.0-melt);
  vec3 q = (p - uBol.xyz - vec3(0, bob, 0)) / sc;
  q.xz = rot(yaw) * q.xz;
  // pivô na base: inclina pra frente e pros lados
  q.y += 0.22;
  q.yz = rot(fwd) * q.yz;
  q.xy = rot(sway) * q.xy;
  q.y -= 0.22;
  // achata/estica preservando volume (cartoon), a partir da base
  float sy = max(0.35, 1.0 + sq);
  q.y = (q.y + 0.22)/sy - 0.22; q.xz *= sqrt(sy);

  vec3 purple = mix(lin(vec3(0.58,0.5,0.86)), lin(vec3(0.82,0.5,0.8)), bloat*0.6);
  vec4 r = vec4(sdEll(q - vec3(0,-0.17*melt,0), mix(vec3(0.27, 0.22 + bob, 0.25), vec3(0.46,0.06,0.42), melt)), purple);
  vec3 fq = q; fq.x = abs(fq.x);
  if (melt < 0.9)
    r = smU(r, vec4(sdEll(fq - vec3(0.13,-0.19,0.08), vec3(0.08,0.05,0.09)*(1.0-melt) + 0.01), lin(vec3(0.5,0.42,0.78))), 0.04);
  // bracinhos: 0 = caído junto do corpo, 1 = pra cima
  if (melt < 0.8){
    float ar = 0.045*(1.0-melt);
    float aL = mix(-1.1, 1.25, armL), aR = mix(-1.1, 1.25, armR);
    vec3 shL = vec3(-0.21,-0.01,0.04), shR = vec3(0.21,-0.01,0.04);
    r = smU(r, vec4(sdCap(q, shL, shL + vec3(-cos(aL), sin(aL), 0.18)*0.14, ar), purple), 0.035);
    r = smU(r, vec4(sdCap(q, shR, shR + vec3( cos(aR), sin(aR), 0.18)*0.14, ar), purple), 0.035);
  }
  float top = mix(0.18, -0.12, melt);
  r = smU(r, vec4(sdCap(q, vec3(0,top,0), vec3(0.04,top+0.15,0), 0.018), lin(vec3(0.36,0.66,0.24))), 0.03);
  vec3 lq = q - vec3(0.1,top+0.18,0); lq.xy = rot(0.5 + 0.15*sin(uTime*3.0))*lq.xy;
  r = smU(r, vec4(sdEll(lq, vec3(0.08,0.025,0.05)), lin(vec3(0.44,0.76,0.28))), 0.02);
  vec3 cq = q; cq.x = abs(cq.x);
  float ch = 1.0 + 0.6*bloat;
  r = smU(r, vec4(sdEll(cq - mix(vec3(0.16,-0.04,0.17), vec3(0.2,-0.13,0.3), melt), vec3(0.05,0.03,0.025)*ch), lin(vec3(0.98,0.56,0.62))), 0.015);
  // olhos (saltam no susto)
  vec3 eq = q; eq.x = abs(eq.x); eq -= mix(vec3(0.085, 0.05, 0.2), vec3(0.1, -0.1, 0.3), melt) + vec3(0,0,0.025*sur);
  if (uBlink > 0.5 && sleep < 0.5){
    float er = 1.0 + 0.25*scared + 0.45*sur;
    r = U(r, vec4(sdEll(eq, vec3(0.06, 0.065, 0.045)*er), lin(vec3(0.98,0.97,0.94))));
    r = U(r, vec4(length(eq - vec3(-0.008,0.0,0.04*er)) - 0.03*(1.0-0.3*scared-0.35*sur), DARK));
  } else {
    r = U(r, vec4(sdCap(eq, vec3(-0.045,-0.005,0.03), vec3(0.045,-0.005,0.03), 0.013), lin(vec3(0.3,0.22,0.35))));
  }
  // boca
  if (mouth > 0.15 && melt < 0.5)
    r = U(r, vec4(sdEll(q - vec3(0,-0.075,0.225), vec3(0.045, 0.012 + 0.04*mouth, 0.03)), lin(vec3(0.42,0.12,0.18))));
  r.x *= sc * min(sy, 1.0/sqrt(sy));
  return r;
}

vec4 worm(vec3 p){
  vec3 q = p - WORM;
  float H = 0.3*uWorm, sw = 0.06*sin(uTime*2.4);
  vec4 r = vec4(sdCap(q, vec3(0,-0.2,0), vec3(sw*uWorm, H - 0.05, 0), 0.05), lin(vec3(0.94,0.56,0.55)));
  float ring = smoothstep(0.6, 0.9, sin(q.y*55.0));
  r.yzw = mix(r.yzw, lin(vec3(0.85,0.45,0.48)), ring*0.6);
  if (uWorm > 0.6){
    vec3 eq = q - vec3(sw*uWorm, H - 0.05, 0); eq.x = abs(eq.x);
    r = U(r, vec4(length(eq - vec3(0.02,0.015,0.042)) - 0.013, DARK));
  }
  return r;
}

// nuvem de massinha; aperta (uExtra.z) quando chove
vec4 cloud(vec3 p){
  vec3 q = (p - uCloud.xyz) / uCloud.w;
  float sqz = uExtra.z;
  q.y /= 1.0 - 0.25*sqz; q.x /= 1.0 + 0.12*sqz;
  vec3 c = mix(lin(vec3(0.95,0.96,0.99)), lin(vec3(0.72,0.76,0.84)), uRain);
  vec4 r = vec4(length(q) - 0.36, c);
  r = smU(r, vec4(length(q - vec3(0.38,-0.06,0)) - 0.27, c), 0.12);
  r = smU(r, vec4(length(q - vec3(-0.37,-0.08,0.05)) - 0.25, c), 0.12);
  r = smU(r, vec4(length(q - vec3(0.1,0.2,-0.02)) - 0.28, c), 0.12);
  r.x *= uCloud.w * (1.0 - 0.25*sqz);
  return r;
}

// gotas gordinhas de massinha
vec4 rain(vec3 p){
  float cyl = max(length(p.xz - uCloud.xz) - 0.55, max(p.y - (uCloud.y - 0.15), 1.0 - p.y));
  if (cyl > 0.15) return PX(cyl);
  vec3 cs = vec3(0.24, 0.45, 0.24);
  vec3 r = p - uCloud.xyz; r.y += uTime*3.0;
  vec3 id = floor(r/cs);
  vec3 l = mod(r, cs) - cs*0.5;
  l.xz -= (vec2(h13(id), h13(id+7.1)) - 0.5)*0.08;
  l.y  -= (h13(id+3.3) - 0.5)*0.2;
  float d = sdCone(l, vec3(0,-0.03,0), vec3(0,0.05,0), 0.034*uRain, 0.006*uRain);
  d = min(d, 0.08);                                               // não pula gotas de células vizinhas
  return vec4(max(d, cyl), lin(vec3(0.45,0.66,0.96)));
}

// sol de massinha: gira em passos (stop-motion); a textura gira junto e "ferve" sozinha
vec4 sun(vec3 p, vec3 sp){
  float st = floor(uTime*8.0)/8.0;                                // tempo em passos de 8 quadros/s
  vec3 q = p - sp;
  q.xy = rot(st*0.25) * q.xy;
  float s = uSun;
  vec4 r = vec4(length(q) - 0.34*s, lin(vec3(1.0,0.8,0.3)));
  float sect = 6.2831/8.0;
  float a = atan(q.y, q.x); a = mod(a + sect*0.5, sect) - sect*0.5;
  vec3 rq = vec3(cos(a)*length(q.xy), sin(a)*length(q.xy), q.z);
  float pulse = 1.0 + 0.08*sin(st*3.0);
  r = smU(r, vec4(sdCone(rq, vec3(0.38*s,0,0), vec3(0.6*s*pulse,0,0), 0.075*s, 0.035*s), lin(vec3(1.0,0.66,0.22))), 0.05);
  r.x += lumpB(q + 7.0, uSunFrame)*0.8;
  return r;
}

vec4 bee(vec3 p){
  vec3 q = (p - uBee.xyz) / uBee.w;
  q.xy = rot(0.25*sin(uTime*7.0)) * q.xy;                        // balança no voo
  float stripe = step(0.5, fract(q.x*13.0 + 0.25)) * step(abs(q.x), 0.06);
  vec4 r = vec4(sdEll(q, vec3(0.09,0.065,0.065)), mix(lin(vec3(1.0,0.78,0.2)), lin(vec3(0.15,0.1,0.08)), stripe));
  r = smU(r, vec4(sdCone(q, vec3(-0.08,0,0), vec3(-0.13,0,0), 0.02, 0.004), lin(vec3(0.15,0.1,0.08))), 0.01);
  vec3 eq = q; eq.z = abs(eq.z);
  r = U(r, vec4(length(eq - vec3(0.075,0.02,0.03)) - 0.016, DARK));
  vec3 wq = q; wq.z = abs(wq.z);
  float flap = 0.5*sin(uTime*45.0);
  wq -= vec3(-0.01,0.065,0.035); wq.yz = rot(flap) * wq.yz;
  r = U(r, vec4(sdEll(wq - vec3(0,0,0.03), vec3(0.05,0.022,0.045)), lin(vec3(0.9,0.94,1.0))));
  r.x *= uBee.w;
  return r;
}

// base da câmera (para as expressões ficarem viradas pra ela)
vec3 gCR = vec3(1,0,0), gCU = vec3(0,1,0), gCF = vec3(0,0,1);

// símbolos de massinha: "cobrinhas" roladas no plano xy, viradas pra câmera
vec4 glyph(vec3 q, float k){
  float d = 1e5; vec3 c = vec3(1);
  if (k < 1.5){                                                   // !
    d = min(sdCone(q, vec3(0,0.02,0), vec3(0,0.14,0), 0.026, 0.04), length(q - vec3(0,-0.065,0)) - 0.036);
    c = lin(vec3(0.93,0.3,0.22));
  } else if (k < 2.5){                                            // ?
    d = sdCap(q, vec3(-0.055,0.075,0), vec3(-0.035,0.12,0), 0.028);
    d = min(d, sdCap(q, vec3(-0.035,0.12,0), vec3(0.02,0.135,0), 0.028));
    d = min(d, sdCap(q, vec3(0.02,0.135,0), vec3(0.058,0.1,0), 0.028));
    d = min(d, sdCap(q, vec3(0.058,0.1,0), vec3(0.03,0.055,0), 0.028));
    d = min(d, sdCap(q, vec3(0.03,0.055,0), vec3(0.0,0.02,0), 0.028));
    d = min(d, length(q - vec3(0,-0.065,0)) - 0.034);
    c = lin(vec3(0.3,0.5,0.92));
  } else if (k < 3.5){                                            // coração
    vec3 h = q; h.x = abs(h.x);
    d = length(h - vec3(0.048,0.035,0)) - 0.058;
    d = min(d, sdCone(h, vec3(0.04,0.02,0), vec3(0,-0.085,0), 0.05, 0.012));
    c = lin(vec3(0.95,0.3,0.42));
  } else if (k < 4.5){                                            // …
    vec3 h = q; h.x = abs(h.x);
    d = min(length(q) - 0.026, length(h - vec3(0.065,0,0)) - 0.026);
    c = lin(vec3(0.35,0.3,0.32));
  } else if (k < 5.5){                                            // Z
    d = sdCap(q, vec3(-0.055,0.06,0), vec3(0.055,0.06,0), 0.024);
    d = min(d, sdCap(q, vec3(0.055,0.06,0), vec3(-0.055,-0.06,0), 0.024));
    d = min(d, sdCap(q, vec3(-0.055,-0.06,0), vec3(0.055,-0.06,0), 0.024));
    c = lin(vec3(0.62,0.72,0.98));
  } else if (k < 6.5){                                            // nota musical
    vec3 h = q - vec3(-0.03,-0.06,0); h.xy = rot(0.45)*h.xy;
    d = sdEll(h, vec3(0.048,0.034,0.034));
    d = min(d, sdCap(q, vec3(0.012,-0.055,0), vec3(0.012,0.09,0), 0.015));
    d = min(d, sdCap(q, vec3(0.012,0.09,0), vec3(0.065,0.045,0), 0.016));
    c = lin(vec3(0.55,0.4,0.9));
  } else if (k < 7.5){                                            // gota de suor
    d = sdCone(q, vec3(0,-0.03,0), vec3(0,0.07,0), 0.05, 0.006);
    c = lin(vec3(0.5,0.8,0.98));
  } else {                                                        // brilho
    vec3 h = abs(q);
    d = min(sdCone(h, vec3(0), vec3(0.11,0,0), 0.034, 0.004), sdCone(h, vec3(0), vec3(0,0.11,0), 0.034, 0.004));
    c = lin(vec3(1.0,0.84,0.3));
  }
  return vec4(d, c);
}
vec4 emote(vec3 p, vec4 e, vec4 k){
  vec3 dd = p - e.xyz;
  vec3 q = vec3(dot(dd,gCR), dot(dd,gCU), dot(dd,gCF)) / e.w;
  q.xy = rot(k.y) * q.xy;
  vec4 r;
  if (k.z > 0.5){                                                 // balão com rabinho
    r = vec4(sdEll(q, vec3(0.2,0.175,0.075)), lin(vec3(1.0,0.96,0.88)));
    r = smU(r, vec4(sdCone(q, vec3(-0.08,-0.12,0), vec3(-0.17,-0.25,-0.01), 0.055, 0.014), lin(vec3(1.0,0.96,0.88))), 0.04);
    r = U(r, glyph((q - vec3(0,0.005,0.068))*vec3(1,1,1.6), k.x));
  } else r = glyph(q, k.x);
  r.x *= e.w;
  return r;
}

bool gNoCloud = false; // true: ponto no chão/fundo do cenário, a nuvem não sombreia ali
bool gFull = false;   // true: ignora o volume envolvente externo (AO)
bool gShadow = false; // true: sol e abelha não fazem sombra nem AO
vec4 map(vec3 p){
  // cenário: chão + fundo curvo (ciclorama de papel)
  vec4 r = uIcon > 0.5 ? vec4(1e5, vec3(0))
         : smU(vec4(p.y, lin(vec3(0.9,0.84,0.72))), vec4(p.z+3.2, lin(vec3(0.74,0.84,0.9))), 1.6);
  if (uIcon > 7.5){                                              // vagalume (só no ícone)
    vec3 q = p - uTa;
    r = U(r, vec4(sdEll(q - vec3(0.02,0,0), vec3(0.06,0.04,0.04)), lin(vec3(0.3,0.22,0.18))));
    r = smU(r, vec4(sdEll(q + vec3(0.06,0.005,0), vec3(0.05,0.042,0.042)), vec3(2.2,2.6,0.7)), 0.02);
    r = U(r, vec4(sdEll(q - vec3(0.0,0.045,0.0), vec3(0.055,0.012,0.035)), lin(vec3(0.9,0.94,1.0))));
    r = U(r, vec4(length(q - vec3(0.07,0.01,0.025)) - 0.012, DARK));
    return r;
  }

  // céu: nuvem, chuva, sol, abelha, fruta (cada um com esfera envolvente e calombos de massinha)
  // nuvem só faz sombra enquanto chove (estacionada no canto, a sombra no fundo vira um borrão)
  if (uCloud.w > 0.01 && !(gShadow && (uRain < 0.05 || gNoCloud))){
    float d = length(p - uCloud.xyz) - 0.85*uCloud.w;
    if (d < 0.1){ vec4 c = cloud(p); if (c.x < 0.05) c.x += lumpf(p)*0.8; r = U(r, c); } else r = U(r, PX(d));
    if (uRain > 0.01) r = U(r, rain(p));
  }
  vec3 sp = SUN - vec3(0, uExtra.y, 0);
  if (uSun > 0.01 && !gShadow){
    float d = length(p - sp) - 0.75;
    if (d < 0.1) r = U(r, sun(p, sp)); else r = U(r, PX(d));
  }
  if (uBee.w > 0.01 && !gShadow){
    float d = length(p - uBee.xyz) - 0.17*uBee.w;
    if (d < 0.1){ vec4 c = bee(p); if (c.x < 0.03) c.x += lumpS(p)*0.6; r = U(r, c); } else r = U(r, PX(d));
  }
  // expressões (sem sombra nem AO): uma esfera envolve todas; o laço só roda perto delas e só pelas ativas
  // (laço fixo de 6 com índice dinâmico custava caro em GPU integrada mesmo sem nenhuma expressão)
  if (!gShadow && uEmoN > 0.5){
    float db = length(p - uEmoB.xyz) - uEmoB.w;
    if (db > 0.1) r = U(r, PX(db));
    else for (int i=0; i<6; i++){
      if (float(i) >= uEmoN) break;
      vec4 e = uEmo[i];
      float d = length(p - e.xyz) - 0.32*e.w;
      if (d < 0.1){ vec4 c = emote(p, e, uEmoK[i]); if (c.x < 0.03) c.x += lumpS(p*1.7)*0.35*e.w; r = U(r, c); } else r = U(r, PX(d));
    }
  }
  if (uFruit.w > 0.005){
    float d = length(p - uFruit.xyz) - uFruit.w - 0.05;
    r = d < 0.1 ? U(r, vec4(length(p - uFruit.xyz) - uFruit.w + lumpS(p)*0.5, lin(vec3(0.95,0.36,0.22)))) : U(r, PX(d));
  }
  // Bolota e pedra podem estar caindo do céu: ficam fora do volume da ilha
  if (uBol.w > 0.01){
    float d = length(p - uBol.xyz) - 0.75*(1.0 + 0.45*uBolS.y);
    if (d < 0.1){ vec4 c = critter(p); if (c.x < 0.05 && !gNoLump) c.x += lumpB(p, uFrameB)*0.7; r = U(r, c); } else r = U(r, PX(d));
  }

  // volume envolvente da ilha (limite inferior conservador)
  float bnd = (length((p - vec3(0,1.45,-0.1)) / vec3(2.1,2.25,1.9)) - 1.0) * 1.9;
  if (uIcon < 0.5 && bnd > 0.2 && !gFull) return U(r, PX(bnd));

  vec3 soil = lin(vec3(0.6,0.36,0.22)) * mix(1.0, 0.62, uPlant.z);
  vec4 isl = vec4(sdEll(p - vec3(0,0.47,0), vec3(1.8,0.55,1.5)), soil);
  isl = smU(isl, vec4(sdEll(p - vec3(0.1,0.18,0.05), vec3(1.2,0.35,1.0)), lin(vec3(0.52,0.3,0.18)) * mix(1.0, 0.62, uPlant.z)), 0.3);
  vec3 gc = mix(lin(vec3(0.47,0.74,0.32)), lin(vec3(0.78,0.68,0.4)), uPlant.w) * mix(1.0, 0.8, uPlant.z);
  float crack = (uPlant.w > 0.001 && p.y > 0.9) ? uPlant.w * smoothstep(0.035, 0.0, abs(vnoise(p*3.2) - 0.5)) : 0.0;
  gc = mix(gc, lin(vec3(0.42,0.3,0.18)), crack);
  isl = smU(isl, vec4(sdEll(p - vec3(0,0.85,0), vec3(1.8,0.22,1.52)), gc), 0.06);
  if (uIcon > 0.5) isl = vec4(1e5, vec3(0));

  if (uStone.x > 0.01){
    vec3 stone = lin(vec3(0.6,0.62,0.68));
    vec3 sp2 = p - STONE - vec3(0, uStone.y, 0);
    isl = smU(isl, vec4(sdEll(sp2, vec3(0.24,0.17,0.2)*uStone.x), stone), uStone.y > 0.05 ? 0.001 : 0.05);
    isl = smU(isl, vec4(sdEll(sp2 - vec3(0.27,-0.04,0.22), vec3(0.09,0.06,0.08)*uStone.x), stone), 0.04);
  }
  vec4 obj = isl;
  if (uPlant.x > 0.01){
    // só semente (caindo ou no chão): esfera pequena que acompanha a queda; planta crescida: esfera da árvore
    float dp = uPlant.x < 1.02 ? length(p - PLANT - vec3(0, 0.02 + uExtra.x, 0)) - 0.25
                               : length(p - PLANT - vec3(0,1.2,0)) - 1.5;
    obj = dp < 0.1 ? smU(obj, plant(p), 0.04) : U(obj, PX(dp));
  }
  if (uWorm > 0.01){
    float dw = length(p - WORM - vec3(0,0.05,0)) - 0.45;
    obj = dw < 0.1 ? smU(obj, worm(p), 0.03) : U(obj, PX(dw));
  }
  if (obj.x < 0.05) obj.x += lumpf(p);
  return U(r, obj);
}

// laços com início não-constante (Z = 0, mas o compilador não sabe): impede desenrolar e copiar map() várias
// vezes. No Windows (ANGLE → HLSL) o shader desenrolado demorava muito pra compilar e podia travar o navegador
#define Z min(int(uFrame), 0)
vec3 normal(vec3 p){
  vec3 n = vec3(0.0);
  for (int i=Z; i<4; i++){
    vec3 e = 2.0*vec3(float(((i+3)>>1)&1), float((i>>1)&1), float(i&1)) - 1.0;   // tetraedro: (+--) (--+) (-+-) (+++)
    n += e*map(p + e*0.0015).x;
  }
  return normalize(n);
}
float shadow(vec3 ro, vec3 rd){
  float res = 1.0, t = 0.02; gShadow = true; gNoLump = true;
  for (int i=Z; i<32; i++){
    vec4 m = map(ro + rd*t); float h = m.x;
    if (m.y >= 0.0) res = min(res, 9.0*h/t);
    t += clamp(h, 0.02, 0.3);
    if (res < 0.002 || t > 6.0) break;
  }
  gShadow = false; gNoLump = false;
  return clamp(res, 0., 1.);
}
float ao(vec3 p, vec3 n){
  float o = 0.0, s = 1.0; gFull = true; gShadow = true; gNoLump = true;   // sol e abelha também não escurecem o fundo
  for (int i=Z+1; i<=5; i++){ float h = 0.03*float(i)*float(i); vec4 m = map(p+n*h); o += (h - (m.y < 0.0 ? h : m.x))*s; s *= 0.75; }
  gFull = false; gShadow = false; gNoLump = false;
  return clamp(1.0 - 1.6*o, 0., 1.);
}

void main(){
  vec2 uv = uIcon > 0.5 ? (2.0*gl_FragCoord.xy - uRes) / uRes.y : (2.0*gl_FragCoord.xy - uRes - vec2(0, 2.0*uView.y)) / uView.x;
  vec3 ro = uCam, ta = uTa;
  vec3 ww = normalize(ta-ro), uu = normalize(cross(ww, vec3(0,1,0))), vv = cross(uu, ww);
  gCF = -ww; gCR = normalize(cross(vec3(0,1,0), gCF)); gCU = cross(gCF, gCR);
  vec3 rd = normalize(uv.x*uu + uv.y*vv + uFocal*ww);

  float t = 0.0; vec4 m = vec4(0);
  for (int i=Z; i<128; i++){
    m = map(ro + rd*t);
    if (m.x < 0.002*t) break;                                     // ~1/4 de pixel na resolução de jogo
    t += m.x*0.9;
    if (t > 16.0) break;
  }
  t += m.x;                                                       // passo final de graça: cola na superfície (sem faixas no fundo)
  if (uIcon > 0.5 && t > 15.0){ o = vec4(0); return; }            // ícone: fundo transparente
  vec3 p = ro + rd*t, n = normal(p), alb = max(m.yzw, 0.0);
  float night = uNight;
  vec3 L = normalize(mix(vec3(-0.65, 0.95, 0.55), vec3(0.5, 0.9, 0.3), night));
  float dif = clamp((dot(n,L) + 0.3)/1.3, 0., 1.);
  gNoCloud = p.y < 0.35 || p.z < -1.7;
  float sh = shadow(p + n*0.01, L);
  gNoCloud = false;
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
  vec3 sp = SUN - vec3(0, uExtra.y, 0);
  if (uSun > 0.01 && length(p - sp) < 0.8) col += alb * 0.3 * uSun;   // sol um pouco mais vivo, ainda sombreado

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
  if (uIcon < 0.5) col *= 0.75 + 0.25*pow(16.0*q.x*q.y*(1.0-q.x)*(1.0-q.y), 0.25);
  o = vec4(col, 1);
}`;
