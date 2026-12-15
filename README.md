# Bolota

Um quebra-cabeça de massinha no navegador. Oito coisas, uma ilha e uma ordem certa.

Cada item que você coloca mexe com o que já está na ilha. Só uma ordem leva tudo ao nível máximo; as outras levam a finais diferentes (e a Bolota reage a todos).

**Jogar:** https://joaomrpimentel.github.io/bolota/

- Tudo é desenhado em tempo real com raymarching de SDF em WebGL2: a "massinha" é feita de formas que se fundem, com calombos e textura que ferve enquanto algo anima.
- Sons sintetizados com WebAudio, sem arquivos.
- HTML/JS puro, sem build. Para rodar local, sirva a pasta (ex.: `python3 -m http.server`) e abra `index.html`.
- Português e inglês.

`node test/rules.test.js` testa as 40.320 ordens: só uma é perfeita e todos os finais são alcançáveis.

Inspirado no gênero dos jogos "grow". Mundo, personagens e arte são originais.

A Jotaverse experience — [jotaverse.com.br](https://jotaverse.com.br)
