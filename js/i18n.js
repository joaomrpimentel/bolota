// Brota — textos em português e inglês. As frases das regras (rules.js) são as chaves em português.
'use strict';
(function () {
  const EN_EVENTS = {
    'A abelha não acha flores e vai embora.': 'The bee finds no flowers and flies off.',
    'A abelha poliniza as flores: frutas!': 'The bee pollinates the flowers: fruit!',
    'A chuva acorda a Bolota, que sai pulando nas poças.': 'The rain wakes Bolota up, and off she goes jumping in puddles.',
    'A enxurrada leva a semente embora.': 'The flood washes the seed away.',
    'A minhoca afofa a terra: o broto vira mudinha.': 'The worm loosens the soil: the sprout becomes a seedling.',
    'A minhoca põe a cabeça pra fora da terra molhada.': 'The worm pokes its head out of the wet soil.',
    'Anoitece. Os vagalumes acendem a árvore.': 'Night falls. The fireflies light up the tree.',
    'Anoitece. Vagalumes piscam na ilha.': 'Night falls. Fireflies blink over the island.',
    'A pedra cai bem em cima da semente.': 'The stone lands right on top of the seed.',
    'A pedra se acomoda na ilha.': 'The stone settles on the island.',
    'A semente afunda na lama.': 'The seed sinks into the mud.',
    'A semente cai na terra rachada e não brota.': 'The seed falls on cracked soil and never sprouts.',
    'A semente fica solta na grama.': 'The seed lies loose on the grass.',
    'A semente rola e para encostada na pedra.': 'The seed rolls and rests against the stone.',
    'A terra racha no sol e a semente seca.': 'The soil cracks in the sun and the seed dries out.',
    'A terra vazia seca e racha.': 'The empty soil dries and cracks.',
    'Bolota acha a semente na grama… e come!': 'Bolota finds the seed on the grass… and eats it!',
    'Bolota chega e fica admirando a planta.': 'Bolota arrives and admires the plant.',
    'Bolota come uma fruta.': 'Bolota eats a fruit.',
    'Bolota corre atrás dos vagalumes a noite toda.': 'Bolota chases the fireflies all night long.',
    'Bolota deita na sombra da árvore.': 'Bolota lies down in the shade of the tree.',
    'Bolota leva um susto, mas vira amiga da minhoca.': 'Bolota gets a fright, but makes friends with the worm.',
    'Bolota pula nas poças.': 'Bolota jumps in the puddles.',
    'Bolota vê o broto e rega com as mãozinhas.': 'Bolota sees the sprout and waters it with her little hands.',
    'Chove! A semente brota.': 'Rain! The seed sprouts.',
    'Chove na ilha.': 'It rains on the island.',
    'É noite: a abelha está dormindo e vai embora.': "It's night: the bee is sleepy and flies off.",
    'Faz sol na ilha.': 'The sun shines on the island.',
    'Nada pra fazer… Bolota dorme de tédio.': 'Nothing to do… Bolota falls asleep from boredom.',
    'O sol faz a mudinha virar uma árvore florida.': 'The sun turns the seedling into a flowering tree.',
    'Sem flores, a abelha pica a Bolota!': 'No flowers, so the bee stings Bolota!',
    'Sem sombra nenhuma: Bolota derrete!': 'No shade at all: Bolota melts!',
    'Sol demais pro broto sem raiz: murchou.': 'Too much sun for a rootless sprout: it wilted.',
    'Sol forte e nenhuma sombra: Bolota derrete!': 'Hot sun and no shade: Bolota melts!',
    'Terra seca: a minhoca se enterra e não volta.': 'Dry soil: the worm digs back down and never returns.',
    'Uma minhoca! Bolota se assusta e se esconde.': 'A worm! Bolota gets scared and hides.',
  };

  const T = {
    pt: {
      loading: 'amassando a massinha…', play: 'jogar', helpBtn: 'como jogar', endingsBtn: 'finais', lang: 'English',
      back: 'voltar', again: 'de novo', menu: 'menu', sound: 'som', soundOn: 'som: sim', soundOff: 'som: não',
      tRestart: 'recomeçar (R)', tMenu: 'menu (Esc)', tHelp: 'como jogar', tSound: 'som (M)', tLang: 'idioma', tEnds: 'finais',
      hint: 'R recomeça · M som · Esc menu',
      helpTitle: 'como jogar',
      help: [
        'Clique nos 8 ícones para colocar cada um na ilha.',
        'Cada coisa que chega mexe com o que já está lá: algumas ajudam, outras atrapalham.',
        'A ordem é tudo. Só uma ordem leva tudo ao nível máximo.',
        'Observe a Bolota: ela mostra quando algo dá certo… e quando dá errado.',
        'Cada ordem leva a um final. Descubra todos!',
      ],
      endTitle: 'nível', items: { bolota: 'Bolota', semente: 'semente', nuvem: 'nuvem', minhoca: 'minhoca', pedra: 'pedra', sol: 'sol', abelha: 'abelha', vagalume: 'vagalume' },
      endings: { 'boa-noite': 'Boa noite', comilona: 'Comilona', panqueca: 'Panqueca', balao: 'Balão', enxurrada: 'Enxurrada',
        deserto: 'Deserto', insonia: 'Insônia', esconde: 'Esconde-esconde', soneca: 'Soneca', quase: 'Quase' },
      found: (n, t) => `finais descobertos: ${n}/${t}`,
      score: (g, t) => `nível ${g} de ${t}`,
      rank: g => g >= 11 ? 'MAX! Ordem perfeita!' : g >= 9 ? 'Quase lá!' : g >= 6 ? 'Tá crescendo!' : g >= 3 ? 'Brotinho' : 'Ainda é semente',
      locked: '???',
      qualAuto: 'qualidade: auto', qualMax: 'qualidade: máxima',
      qualNote: 'Seu computador é mais modesto: baixamos um pouco a resolução e travamos em 30 quadros por segundo pra rodar liso.',
      qualOk: 'beleza', qualHi: 'qualidade máxima (vai ficar lento)',
    },
    en: {
      loading: 'kneading the clay…', play: 'play', helpBtn: 'how to play', endingsBtn: 'endings', lang: 'Português',
      back: 'back', again: 'again', menu: 'menu', sound: 'sound', soundOn: 'sound: on', soundOff: 'sound: off',
      tRestart: 'restart (R)', tMenu: 'menu (Esc)', tHelp: 'how to play', tSound: 'sound (M)', tLang: 'language', tEnds: 'endings',
      hint: 'R restart · M sound · Esc menu',
      helpTitle: 'how to play',
      help: [
        'Click the 8 icons to place each one on the island.',
        'Everything that arrives affects what is already there: some things help, others get in the way.',
        'Order is everything. Only one order takes everything to max level.',
        'Watch Bolota: she shows you when something goes right… and when it goes wrong.',
        'Every order leads to an ending. Find them all!',
      ],
      endTitle: 'level', items: { bolota: 'Bolota', semente: 'seed', nuvem: 'cloud', minhoca: 'worm', pedra: 'stone', sol: 'sun', abelha: 'bee', vagalume: 'firefly' },
      endings: { 'boa-noite': 'Good night', comilona: 'Greedy guts', panqueca: 'Pancake', balao: 'Balloon', enxurrada: 'Washout',
        deserto: 'Desert', insonia: 'Insomnia', esconde: 'Hide and seek', soneca: 'Nap time', quase: 'Almost' },
      found: (n, t) => `endings found: ${n}/${t}`,
      score: (g, t) => `level ${g} of ${t}`,
      rank: g => g >= 11 ? 'MAX! Perfect order!' : g >= 9 ? 'So close!' : g >= 6 ? 'Growing!' : g >= 3 ? 'Little sprout' : 'Still a seed',
      locked: '???',
      qualAuto: 'quality: auto', qualMax: 'quality: max',
      qualNote: 'Your computer is on the modest side: we lowered the resolution a bit and capped it at 30 frames per second so it runs smoothly.',
      qualOk: 'got it', qualHi: 'max quality (will be slow)',
    },
  };

  let lang = (() => {
    try { const v = localStorage.getItem('brota.lang'); if (v === 'pt' || v === 'en') return v; } catch { /* */ }
    return /^pt/i.test(navigator.language || '') ? 'pt' : 'en';
  })();

  window.I18N = {
    get lang() { return lang; },
    set(l) { lang = l; try { localStorage.setItem('brota.lang', l); } catch { /* */ } document.documentElement.lang = l === 'pt' ? 'pt-BR' : 'en'; },
    t(key, ...a) { const v = T[lang][key]; return typeof v === 'function' ? v(...a) : v; },
    event(pt) { return lang === 'pt' ? pt : (EN_EVENTS[pt] || pt); },
    item(it) { return T[lang].items[it]; },
    ending(id) { return T[lang].endings[id]; },
    _EN_EVENTS: EN_EVENTS,
  };
  document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
})();
