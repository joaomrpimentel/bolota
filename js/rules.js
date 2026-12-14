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
      lv: {},         // nível de cada item: quantos acertos ele causou
    };
  }

  const alive = s => s.plant > 0 && !s.plantDead;
  const bolOk = s => s.bolota && s.bolota.mood === 'ok';

  // aplica um item; devolve [novoEstado, eventos]
  function apply(prev, item) {
    const s = JSON.parse(JSON.stringify(prev));
    const ev = [];
    const good = (t, act) => { s.good++; s.lv[item] = (s.lv[item] || 0) + 1; ev.push({ kind: 'good', text: t, act }); };
    const bad = (t, act) => { s.bad++; ev.push({ kind: 'bad', text: t, act }); };
    const say = (t, act) => ev.push({ kind: 'neutral', text: t, act });
    s.placed.push(item);

    switch (item) {
      case 'pedra':
        s.stone = true;
        if (alive(s) && s.plant === 1) { s.plantDead = 'esmagada'; bad('A pedra cai bem em cima da semente.', 'esmaga'); }
        else good('A pedra se acomoda na ilha.', 'pedra');
        break;

      case 'semente':
        s.plant = 1;
        if (s.bolota && s.bolota.mood !== 'melted') { s.plantDead = 'comida'; bad('Bolota acha a semente na grama… e come!', 'come'); }
        else if (s.wet) { s.plantDead = 'afogada'; bad('A semente afunda na lama.', 'afunda'); }
        else if (s.cracked) { s.plantDead = 'seca'; bad('A semente cai na terra rachada e não brota.', 'seca'); }
        else if (s.stone) { s.protectedSeed = true; good('A semente rola e para encostada na pedra.', 'encosta'); }
        else say('A semente fica solta na grama.', 'solta');
        break;

      case 'nuvem':
        s.wet = true; s.cracked = false;
        if (alive(s) && s.plant === 1) {
          if (s.protectedSeed) { s.plant = 2; good('Chove! A semente brota.', 'brota'); }
          else { s.plantDead = 'levada'; bad('A enxurrada leva a semente embora.', 'leva'); }
        } else say('Chove na ilha.', 'chove');
        if (s.bolota && s.bolota.mood === 'bored') { s.bolota.mood = 'ok'; say('A chuva acorda a Bolota, que sai pulando nas poças.', 'danca'); }
        else if (bolOk(s)) say('Bolota pula nas poças.', 'danca');
        break;

      case 'bolota':
        s.bolota = { mood: 'ok', pos: 'home', insomnia: false };
        if (alive(s) && s.plant === 1) { s.plantDead = 'comida'; bad('Bolota acha a semente na grama… e come!', 'come'); }
        else if (s.worm === 'here') { s.bolota.mood = 'scared'; s.bolota.pos = 'rock'; bad('Uma minhoca! Bolota se assusta e se esconde.', 'medo'); }
        else if (s.sun && !(alive(s) && s.plant >= 4)) { s.bolota.mood = 'melted'; bad('Sol forte e nenhuma sombra: Bolota derrete!', 'derrete'); }
        else if (alive(s) && s.plant === 2) good('Bolota vê o broto e rega com as mãozinhas.', 'rega');
        else if (alive(s) && s.plant >= 3) say('Bolota chega e fica admirando a planta.', 'admira');
        else { s.bolota.mood = 'bored'; bad('Nada pra fazer… Bolota dorme de tédio.', 'tedio'); }
        break;

      case 'minhoca':
        if (!s.wet) { s.worm = 'gone'; bad('Terra seca: a minhoca se enterra e não volta.', 'some'); break; }
        s.worm = 'here';
        if (alive(s) && s.plant === 2) { s.plant = 3; good('A minhoca afofa a terra: o broto vira mudinha.', 'afofa'); }
        else say('A minhoca põe a cabeça pra fora da terra molhada.', 'espia');
        if (bolOk(s)) { s.worm = 'friend'; good('Bolota leva um susto, mas vira amiga da minhoca.', 'amiga'); }
        break;

      case 'sol':
        s.sun = true; s.night = false;
        if (alive(s) && s.plant === 3) { s.plant = 4; good('O sol faz a mudinha virar uma árvore florida.', 'arvore'); }
        else if (alive(s) && s.plant === 2) { s.plantDead = 'murcha'; bad('Sol demais pro broto sem raiz: murchou.', 'murcha'); }
        else if (alive(s) && s.plant === 1 && !s.wet) { s.plantDead = 'seca'; s.cracked = true; bad('A terra racha no sol e a semente seca.', 'racha'); }
        else if (s.plant === 0 && !s.wet) { s.cracked = true; bad('A terra vazia seca e racha.', 'racha'); }
        else say('Faz sol na ilha.', 'sol');
        s.wet = false;
        if (bolOk(s)) {
          if (alive(s) && s.plant >= 4) { s.bolota.pos = 'shade'; good('Bolota deita na sombra da árvore.', 'sombra'); }
          else { s.bolota.mood = 'melted'; bad('Sem sombra nenhuma: Bolota derrete!', 'derrete'); }
        }
        break;

      case 'abelha':
        if (s.night) { s.bee = 'gone'; say('É noite: a abelha está dormindo e vai embora.', 'vai'); break; }
        if (alive(s) && s.plant === 4) {
          s.plant = 5; s.bee = 'pollinated'; good('A abelha poliniza as flores: frutas!', 'poliniza');
          if (bolOk(s)) good('Bolota come uma fruta.', 'fruta');
        } else {
          s.bee = 'gone';
          if (s.bolota && (s.bolota.mood === 'ok' || s.bolota.mood === 'bored')) { s.bolota.mood = 'bloated'; bad('Sem flores, a abelha pica a Bolota!', 'pica'); }
          else say('A abelha não acha flores e vai embora.', 'vai');
        }
        break;

      case 'vagalume':
        s.night = true;
        if (alive(s) && s.plant >= 4 && bolOk(s)) good('Anoitece. Os vagalumes acendem a árvore.', 'acende');
        else if (bolOk(s)) { s.bolota.insomnia = true; bad('Bolota corre atrás dos vagalumes a noite toda.', 'insonia'); }
        else say('Anoitece. Vagalumes piscam na ilha.', 'noite');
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

  // nível máximo de cada item = o que ele rende na ordem perfeita
  const PERFECT = ['pedra', 'semente', 'nuvem', 'bolota', 'minhoca', 'sol', 'abelha', 'vagalume'];
  const MAX_LV = (() => { let s = initial(); for (const it of PERFECT) s = apply(s, it)[0]; return s.lv; })();

  const api = { ITEMS, LABEL, ENDINGS, PERFECT_GOOD, PERFECT, MAX_LV, initial, apply, ending };
  if (typeof module !== 'undefined') module.exports = api; else root.Rules = api;
})(typeof window !== 'undefined' ? window : globalThis);
