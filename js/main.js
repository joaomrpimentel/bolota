// Brota — prova de estilo "massinha": raymarching de SDF em WebGL2, animação stop-motion a 12 fps.
'use strict';

const BOIL_FPS = 8;     // textura troca de "desenho" 8x/s, só enquanto algo anima
const PASTEL = new URLSearchParams(location.search).get('pastel') === '1' ? 1 : 0; // paleta pastel (teste)
const SCALE = new URLSearchParams(location.search).get('q') === 'hi' ? 1 : 0.75; // resolução interna

const canvas = document.getElementById('c');
const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
if (!gl) document.body.innerHTML = '<p style="font:16px sans-serif;padding:2em">WebGL2 indisponível.</p>';

const VS = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.0-1.0,0,1); }`;

const FS = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes;
uniform float uTime, uFrame, uGrow, uSquash, uBlink, uPastel;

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

// todas as cores passam por aqui; com uPastel, dessatura e clareia (giz/massinha de bebê)
vec3 lin(vec3 c){
  vec3 p = mix(c, vec3(1.0,0.98,0.97), 0.38);                    // clareia...
  p = clamp(mix(vec3(dot(p, vec3(0.299,0.587,0.114))), p, 1.45), 0.0, 1.0); // ...e devolve a saturação
  c = mix(c, p, uPastel);
  return pow(c, vec3(2.2));
}

// ---------- cena ----------
const vec3 PLANT = vec3(0.35, 1.03, 0.15);
const vec3 CRIT  = vec3(-0.75, 1.25, 0.4);

vec4 plant(vec3 p){
  float g = uGrow;
  float s1 = clamp(g,0.,1.), s2 = clamp(g-1.,0.,1.), s3 = clamp(g-2.,0.,1.);
  vec3 q = p - PLANT;
  q.y /= 1.0 + uSquash; q.xz /= 1.0 - 0.5*uSquash;            // estica/achata no crescimento

  // semente
  vec4 r = vec4(sdEll(q - vec3(0,0.02,0), vec3(0.11,0.075,0.09)*(1.0-0.4*s2)), lin(vec3(0.78,0.55,0.32)));
  if (g < 0.02) return r;

  float h = 0.12 + 0.55*s1 + 0.45*s2 + 0.12*s3;
  float rad = 0.032 + 0.018*s2;
  vec3 b = q; b.x -= 0.07*sin(b.y*2.6)*s1;                      // caule levemente torto, feito à mão
  vec3 green = lin(vec3(0.36,0.66,0.24));
  r = smU(r, vec4(sdCap(b, vec3(0), vec3(0,h,0), rad), green), 0.05);

  // par de folhas
  float ls = 0.55*s1 + 0.55*s2;
  float hy = mix(h*0.92, h*0.55, s2);
  vec3 lq = b - vec3(0, hy, 0);
  lq.x = abs(lq.x);
  lq -= vec3(0.17*ls, 0.03*ls, 0);
  lq.xy = rot(0.5) * lq.xy;
  vec3 leaf = lin(vec3(0.44,0.76,0.28));
  r = smU(r, vec4(sdEll(lq, vec3(0.2,0.045,0.1)*ls + 0.001), leaf), 0.04);

  // botão
  vec3 tq = b - vec3(0, h, 0);
  if (s2 > 0.0 && s3 < 1.0) r = smU(r, vec4(length(tq) - 0.06*s2*(1.0-s3), green), 0.03);

  // flor
  if (s3 > 0.0){
    vec3 f = tq; f.yz = rot(0.7) * f.yz;                       // flor virada pra câmera
    float sect = 6.2831/6.0;
    float a = atan(f.z, f.x); a = mod(a + sect*0.5, sect) - sect*0.5;
    vec3 pf = vec3(cos(a)*length(f.xz), f.y, sin(a)*length(f.xz));
    vec4 pet = vec4(sdEll(pf - vec3(0.14*s3,0,0), vec3(0.09,0.04,0.075)*s3 + 0.001), lin(vec3(0.96,0.52,0.62)));
    r = smU(r, pet, 0.03);
    r = smU(r, vec4(length(f - vec3(0,0.02,0)) - 0.075*s3, lin(vec3(1.0,0.8,0.25))), 0.02);
  }
  return r;
}

vec4 critter(vec3 p){
  float bob = 0.012*sin(uTime*2.2);
  vec3 q = p - CRIT - vec3(0, bob, 0);
  q.xz = rot(-0.35) * q.xz;                                     // olhando pra planta
  vec4 r = vec4(sdEll(q, vec3(0.27, 0.22 + bob, 0.25)), lin(vec3(0.58,0.5,0.86)));
  // pézinhos
  vec3 fq = q; fq.x = abs(fq.x);
  r = smU(r, vec4(sdEll(fq - vec3(0.13,-0.19,0.08), vec3(0.08,0.05,0.09)), lin(vec3(0.5,0.42,0.78))), 0.04);
  // folhinha na cabeça
  r = smU(r, vec4(sdCap(q, vec3(0,0.18,0), vec3(0.04,0.33,0), 0.018), lin(vec3(0.36,0.66,0.24))), 0.03);
  vec3 lq = q - vec3(0.1,0.36,0); lq.xy = rot(0.5)*lq.xy;
  r = smU(r, vec4(sdEll(lq, vec3(0.08,0.025,0.05)), lin(vec3(0.44,0.76,0.28))), 0.02);
  // bochechas
  vec3 cq = q; cq.x = abs(cq.x);
  r = smU(r, vec4(sdEll(cq - vec3(0.16,-0.04,0.17), vec3(0.05,0.03,0.025)), lin(vec3(0.98,0.56,0.62))), 0.015);
  // olhos
  vec3 eq = q; eq.x = abs(eq.x); eq -= vec3(0.085, 0.05, 0.2);
  if (uBlink > 0.5){
    r = U(r, vec4(sdEll(eq, vec3(0.06, 0.065, 0.045)), lin(vec3(0.98,0.97,0.94))));
    r = U(r, vec4(length(eq - vec3(-0.008,0.0,0.04)) - 0.03, vec3(0.012)));
  } else {
    // olho fechado: tracinho de massinha (elipsoide achatado demais estraga a distância e escurece a cena)
    r = U(r, vec4(sdCap(eq, vec3(-0.045,-0.005,0.03), vec3(0.045,-0.005,0.03), 0.013), lin(vec3(0.3,0.22,0.35))));
  }
  return r;
}

bool gFull = false;                                            // true: ignora o volume envolvente externo (AO)
vec4 map(vec3 p){
  // cenário: chão + fundo curvo (ciclorama de papel)
  vec4 r = smU(vec4(p.y, lin(vec3(0.9,0.84,0.72))), vec4(p.z+3.2, lin(vec3(0.74,0.84,0.9))), 1.6);

  // volume envolvente: longe da ilha não calcula ruído nem objetos
  // limite inferior conservador (sdEll pode superestimar e o raio atravessaria objetos)
  float bnd = (length((p - vec3(0,1.0,0)) / vec3(2.05,1.75,1.75)) - 1.0) * 1.75;
  if (bnd > 0.2 && !gFull) return U(r, vec4(bnd, vec3(-1)));

  // calombos de massinha; uFrame só avança durante animações ("ferve" em ciclo de 3 desenhos)
  float boil = mod(uFrame, 3.0);
  vec3 bp = p*5.0 + vec3(boil*1.7, boil*0.9, 0);
  float lump = (vnoise(bp)-0.5)*0.03 + (vnoise(p*23.0 + boil*3.1)-0.5)*0.008;

  // ilha
  vec3 soil = lin(vec3(0.6,0.36,0.22));
  vec4 isl = vec4(sdEll(p - vec3(0,0.47,0), vec3(1.8,0.55,1.5)), soil);
  isl = smU(isl, vec4(sdEll(p - vec3(0.1,0.18,0.05), vec3(1.2,0.35,1.0)), lin(vec3(0.52,0.3,0.18))), 0.3);
  vec4 grass = vec4(sdEll(p - vec3(0,0.85,0), vec3(1.8,0.22,1.52)), lin(vec3(0.47,0.74,0.32)));
  isl = smU(isl, grass, 0.06);
  // pedra + pedrinha
  vec3 stone = lin(vec3(0.6,0.62,0.68));
  isl = smU(isl, vec4(sdEll(p - vec3(1.15,1.02,-0.55), vec3(0.22,0.15,0.18)), stone), 0.05);
  isl = smU(isl, vec4(sdEll(p - vec3(1.38,0.99,-0.25), vec3(0.09,0.06,0.08)), stone), 0.04);

  vec4 obj = isl;
  // esferas envolventes: fora delas devolve a distância até a esfera, nunca pula o objeto
  float dp = length(p - PLANT - vec3(0,0.8,0)) - 1.2;
  obj = dp < 0.1 ? smU(obj, plant(p), 0.04) : U(obj, vec4(dp, vec3(-1)));
  float dc = length(p - CRIT) - 0.52;
  obj = dc < 0.1 ? U(obj, critter(p)) : U(obj, vec4(dc, vec3(-1)));
  obj.x += lump;
  return U(r, obj);
}

vec3 normal(vec3 p){
  vec2 e = vec2(0.0015, 0);
  return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x, map(p+e.yxy).x-map(p-e.yxy).x, map(p+e.yyx).x-map(p-e.yyx).x));
}
float shadow(vec3 ro, vec3 rd){
  float res = 1.0, t = 0.02;
  for (int i=0; i<40; i++){
    vec4 m = map(ro + rd*t); float h = m.x;
    if (m.y >= 0.0) res = min(res, 9.0*h/t);                    // cor -1 = volume envolvente, não faz penumbra
    t += clamp(h, 0.015, 0.25);
    if (res < 0.002 || t > 6.0) break;
  }
  return clamp(res, 0., 1.);
}
float ao(vec3 p, vec3 n){
  float o = 0.0, s = 1.0; gFull = true;
  for (int i=1; i<=5; i++){ float h = 0.03*float(i)*float(i); vec4 m = map(p+n*h); o += (h - (m.y < 0.0 ? h : m.x))*s; s *= 0.75; }
  gFull = false;
  return clamp(1.0 - 1.6*o, 0., 1.);
}

void main(){
  // enquadra pela altura, mas em telas mais estreitas que 1,7:1 enquadra pela largura (nada corta)
  vec2 uv = (2.0*gl_FragCoord.xy - uRes) / min(uRes.y, uRes.x/1.7);
  vec3 ro = vec3(0.0, 2.7, 5.0), ta = vec3(0.0, 0.95, 0.0);
  vec3 ww = normalize(ta-ro), uu = normalize(cross(ww, vec3(0,1,0))), vv = cross(uu, ww);
  vec3 rd = normalize(uv.x*uu + uv.y*vv + 2.35*ww);

  float t = 0.0; vec4 m = vec4(0);
  for (int i=0; i<110; i++){
    m = map(ro + rd*t);
    if (m.x < 0.0008*t) break;
    t += m.x*0.8;
    if (t > 14.0) break;
  }
  vec3 p = ro + rd*t, n = normal(p), alb = m.yzw;
  vec3 L = normalize(vec3(-0.65, 0.95, 0.55));
  float dif = clamp((dot(n,L) + 0.3)/1.3, 0., 1.);              // luz "embrulhada": material macio
  float sh = shadow(p + n*0.01, L);
  float occ = ao(p, n);
  float sky = 0.5 + 0.5*n.y;
  float bounce = clamp(0.5 - 0.5*n.y, 0., 1.);
  vec3 hv = normalize(L - rd);
  float spe = pow(clamp(dot(n,hv),0.,1.), 18.0) * 0.12 * sh;    // brilho fosco de massinha
  float fre = pow(1.0 - clamp(dot(n,-rd),0.,1.), 3.0);

  vec3 col = alb * vec3(1.0,0.9,0.78) * 2.1 * dif * mix(0.3 + 0.15*uPastel, 1.0, sh);
  col += alb * vec3(0.5,0.6,0.75) * 0.55 * sky * occ;
  col += alb * vec3(0.6,0.45,0.3) * 0.25 * bounce * occ;
  col += alb * alb * 0.35 * fre * occ;                          // "subsuperfície" falsa na borda
  col += vec3(1.0,0.95,0.85) * spe;
  col *= mix(0.55, 1.0, occ);

  col = col / (1.0 + col*0.55);                                  // tone map suave
  col = pow(col, vec3(1.0/2.2));
  vec2 q = gl_FragCoord.xy / uRes;
  col *= 0.75 + 0.25*pow(16.0*q.x*q.y*(1.0-q.x)*(1.0-q.y), 0.25); // vinheta leve
  o = vec4(col, 1);
}`;

function compile(type, src){
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
const prog = gl.createProgram();
gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
gl.linkProgram(prog);
if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
gl.useProgram(prog);
gl.bindVertexArray(gl.createVertexArray());
const U = {};
for (const n of ['uRes','uTime','uFrame','uGrow','uSquash','uBlink','uPastel']) U[n] = gl.getUniformLocation(prog, n);

// ---------- estado ----------
const NAMES = ['semente', 'broto', 'mudinha', 'flor'];
const st = { level: 0, g: 0, v: 0, blink: 1, nextBlink: 2, blinkEnd: 0 };
const lvlEl = document.getElementById('lvl');

function setLevel(n, instant){
  st.level = ((n % 4) + 4) % 4;
  if (instant){ st.g = st.level; st.v = 0; }
  lvlEl.textContent = NAMES[st.level];
}
canvas.addEventListener('pointerdown', () => setLevel(st.level + 1));
addEventListener('keydown', e => { if (e.key === 'r' || e.key === 'R') setLevel(0); });

function resize(){
  const dpr = Math.min(devicePixelRatio || 1, 2);
  // limita ~1,4 Mpx internos (telas grandes/ultrawide), upscale pelo navegador
  const px = innerWidth * innerHeight * dpr * dpr;
  const sc = SCALE * Math.min(1, Math.sqrt(1.4e6 / (px * SCALE * SCALE)));
  canvas.width = Math.round(innerWidth * dpr * sc);
  canvas.height = Math.round(innerHeight * dpr * sc);
  gl.viewport(0, 0, canvas.width, canvas.height);
}
addEventListener('resize', resize);

let last = performance.now() / 1000, boilFrame = 0, boilT = 0;
resize();

function draw(t, frame){
  gl.uniform2f(U.uRes, canvas.width, canvas.height);
  gl.uniform1f(U.uTime, t);
  gl.uniform1f(U.uFrame, frame);
  gl.uniform1f(U.uGrow, st.g);
  gl.uniform1f(U.uSquash, Math.max(-0.25, Math.min(0.25, st.v * 0.06)));
  gl.uniform1f(U.uBlink, st.blink);
  gl.uniform1f(U.uPastel, PASTEL);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function tick(nowMs){
  const now = nowMs / 1000, dt = Math.min(0.05, now - last); last = now;
  // mola com um pouco de "boing"
  const k = 60, c = 7;
  st.v += (k * (st.level - st.g) - c * st.v) * dt;
  st.g += st.v * dt;
  if (st.g < 0) { st.g = 0; st.v = 0; }
  // piscar
  if (now > st.nextBlink){ st.blink = 0; st.blinkEnd = now + 0.17; st.nextBlink = now + 2 + Math.random()*3; }
  if (st.blink === 0 && now > st.blinkEnd) st.blink = 1;

  // a textura só "ferve" enquanto a planta está crescendo/balançando
  const animating = Math.abs(st.level - st.g) > 0.01 || Math.abs(st.v) > 0.05;
  if (animating){ boilT += dt; if (boilT >= 1 / BOIL_FPS){ boilT = 0; boilFrame++; } }
  draw(now, boilFrame);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

// gancho para testes headless
window.brota = { setLevel, state: st };
window.__px = { ready: true };
