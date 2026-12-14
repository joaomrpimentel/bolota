// Brota — regras puras (sem DOM). Roda no navegador (window.Rules) e no node (module.exports).
'use strict';
(function (root) {
  const ITEMS = ['bolota', 'semente', 'nuvem', 'minhoca', 'pedra', 'sol', 'abelha', 'vagalume'];
  const LABEL = { bolota: 'Bolota', semente: 'semente', nuvem: 'nuvem', minhoca: 'minhoca', pedra: 'pedra',
                  sol: 'sol', abelha: 'abelha', vagalume: 'vagalume' };
  const PERFECT_GOOD = 11;

  function initial() {
    return {
      placed: [], plant: 0, plantDead: null, protectedSeed: false,
      wet: false, cracked: false, stone: false, sun: false, night: false,
      bolota: null,   // { mood: 'ok'|'bored'|'scared'|'melted'|'bloated', pos, insomnia }
      worm: null,     // 'here' | 'friend' | 'gone'
      bee: null,      // 'pollinated' | 'gone'
      good: 0, bad: 0,
    };
  }

  const alive = s => s.plant > 0 && !s.plantDead;
  const bolOk = s => s.bolota && s.bolota.mood === 'ok';

  // aplica um item; devolve [novoEstado, eventos]
  function apply(prev, item) {
    const s = JSON.parse(JSON.stringify(prev));
    const ev = [];
    const good = t => { s.good++; ev.push({ kind: 'good', text: t }); };
    const bad = t => { s.bad++; ev.push({ kind: 'bad', text: t }); };
    const say = t => ev.push({ kind: 'neutral', text: t });
    s.placed.push(item);

    switch (item) {
      case 'pedra':
        s.stone = true;
        if (alive(s) && s.plant === 1) { s.plantDead = 'esmagada'; bad('A pedra cai bem em cima da semente.'); }
        else good('A pedra se acomoda na ilha.');
        break;

      case 'semente':
        s.plant = 1;
        if (s.bolota && s.bolota.mood !== 'melted') { s.plantDead = 'comida'; bad('Bolota acha a semente na grama… e come!'); }
        else if (s.wet) { s.plantDead = 'afogada'; bad('A semente afunda na lama.'); }
        else if (s.cracked) { s.plantDead = 'seca'; bad('A semente cai na terra rachada e não brota.'); }
        else if (s.stone) { s.protectedSeed = true; good('A semente rola e para encostada na pedra.'); }
        else say('A semente fica solta na grama.');
        break;

      case 'nuvem':
        s.wet = true; s.cracked = false;
        if (alive(s) && s.plant === 1) {
          if (s.protectedSeed) { s.plant = 2; good('Chove! A semente brota.'); }
          else { s.plantDead = 'levada'; bad('A enxurrada leva a semente embora.'); }
        } else say('Chove na ilha.');
        if (bolOk(s)) say('Bolota pula nas poças.');
        break;

      case 'bolota':
        s.bolota = { mood: 'ok', pos: 'home', insomnia: false };
        if (alive(s) && s.plant === 1) { s.plantDead = 'comida'; bad('Bolota acha a semente na grama… e come!'); }
        else if (s.worm === 'here') { s.bolota.mood = 'scared'; s.bolota.pos = 'rock'; bad('Uma minhoca! Bolota se assusta e se esconde.'); }
        else if (s.sun && !(alive(s) && s.plant >= 4)) { s.bolota.mood = 'melted'; bad('Sol forte e nenhuma sombra: Bolota derrete!'); }
        else if (alive(s) && s.plant === 2) good('Bolota vê o broto e rega com as mãozinhas.');
        else if (alive(s) && s.plant >= 3) say('Bolota chega e fica admirando a planta.');
        else { s.bolota.mood = 'bored'; bad('Nada pra fazer… Bolota dorme de tédio.'); }
        break;

      case 'minhoca':
        if (!s.wet) { s.worm = 'gone'; bad('Terra seca: a minhoca se enterra e não volta.'); break; }
        s.worm = 'here';
        if (alive(s) && s.plant === 2) { s.plant = 3; good('A minhoca afofa a terra: o broto vira mudinha.'); }
        else say('A minhoca põe a cabeça pra fora da terra molhada.');
        if (bolOk(s)) { s.worm = 'friend'; good('Bolota leva um susto, mas vira amiga da minhoca.'); }
        break;

      case 'sol':
        s.sun = true; s.night = false;
        if (alive(s) && s.plant === 3) { s.plant = 4; good('O sol faz a mudinha virar uma árvore florida.'); }
        else if (alive(s) && s.plant === 2) { s.plantDead = 'murcha'; bad('Sol demais pro broto sem raiz: murchou.'); }
        else if (alive(s) && s.plant === 1 && !s.wet) { s.plantDead = 'seca'; s.cracked = true; bad('A terra racha no sol e a semente seca.'); }
        else if (s.plant === 0 && !s.wet) { s.cracked = true; bad('A terra vazia seca e racha.'); }
        else say('Faz sol na ilha.');
        s.wet = false;
        if (bolOk(s)) {
          if (alive(s) && s.plant >= 4) { s.bolota.pos = 'shade'; good('Bolota deita na sombra da árvore.'); }
          else { s.bolota.mood = 'melted'; bad('Sem sombra nenhuma: Bolota derrete!'); }
        }
        break;

      case 'abelha':
        if (s.night) { s.bee = 'gone'; say('É noite: a abelha está dormindo e vai embora.'); break; }
        if (alive(s) && s.plant === 4) {
          s.plant = 5; s.bee = 'pollinated'; good('A abelha poliniza as flores: frutas!');
          if (bolOk(s)) good('Bolota come uma fruta.');
        } else {
          s.bee = 'gone';
          if (s.bolota && (s.bolota.mood === 'ok' || s.bolota.mood === 'bored')) { s.bolota.mood = 'bloated'; bad('Sem flores, a abelha pica a Bolota!'); }
          else say('A abelha não acha flores e vai embora.');
        }
        break;

      case 'vagalume':
        s.night = true;
        if (alive(s) && s.plant >= 4 && bolOk(s)) good('Anoitece. Os vagalumes acendem a árvore.');
        else if (bolOk(s)) { s.bolota.insomnia = true; bad('Bolota corre atrás dos vagalumes a noite toda.'); }
        else say('Anoitece. Vagalumes piscam na ilha.');
        break;
    }
    return [s, ev];
  }

  const ENDINGS = {
    'boa-noite': 'Boa noite', comilona: 'Comilona', panqueca: 'Panqueca', balao: 'Balão', enxurrada: 'Enxurrada',
    deserto: 'Deserto', insonia: 'Insônia', esconde: 'Esconde-esconde', soneca: 'Soneca', quase: 'Quase',
  };

  function ending(s) {
    const b = s.bolota || {};
    if (s.good === PERFECT_GOOD && s.bad === 0 && s.placed[s.placed.length - 1] === 'vagalume') return 'boa-noite';
    if (s.plantDead === 'comida') return 'comilona';
    if (b.mood === 'melted') return 'panqueca';
    if (b.mood === 'bloated') return 'balao';
    if (s.plantDead === 'levada') return 'enxurrada';
    if (s.cracked || s.plantDead === 'seca') return 'deserto';
    if (b.insomnia) return 'insonia';
    if (b.mood === 'scared') return 'esconde';
    if (b.mood === 'bored') return 'soneca';
    return 'quase';
  }

  const api = { ITEMS, LABEL, ENDINGS, PERFECT_GOOD, initial, apply, ending };
  if (typeof module !== 'undefined') module.exports = api; else root.Rules = api;
})(typeof window !== 'undefined' ? window : globalThis);
