// node test/rules.test.js — percorre as 40.320 ordens e confere que só uma é perfeita
'use strict';
const R = require('../js/rules.js');
function* perms(a, n = a.length) {
  if (n <= 1) { yield a.slice(); return; }
  for (let i = 0; i < n; i++) { yield* perms(a, n - 1); const j = n % 2 ? 0 : i; [a[j], a[n - 1]] = [a[n - 1], a[j]]; }
}
const count = {}; const perfect = [];
for (const order of perms(R.ITEMS.slice())) {
  let s = R.initial();
  for (const it of order) s = R.apply(s, it)[0];
  const e = R.ending(s);
  count[e] = (count[e] || 0) + 1;
  if (e === 'boa-noite') perfect.push(order.join(' > '));
}
console.log(count);
console.log('perfeitas:', perfect);
const want = 'pedra > semente > nuvem > bolota > minhoca > sol > abelha > vagalume';
if (perfect.length !== 1 || perfect[0] !== want) { console.error('FALHOU'); process.exit(1); }
for (const e of Object.keys(R.ENDINGS)) if (!count[e]) { console.error('final inalcançável:', e); process.exit(1); }
console.log('ok');
