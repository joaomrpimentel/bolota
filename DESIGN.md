# Brota — design

Puzzle de ordem no estilo dos jogos "grow" (Eyezmaze): 8 itens, cada clique põe um item na ilha, os itens
reagem uns aos outros e a ordem decide o final. Mundo, itens e arte são nossos.

Visual: massinha 3D (raymarching de SDF em WebGL2), paleta atual (não pastel), render suave; a textura só
"ferve" (ciclo de 3 desenhos, 8x/s) enquanto algo anima. HTML/JS puro, sem build.

## Itens (barra, ordem fixa)

Bolota · semente · nuvem · minhoca · pedra · sol · abelha · vagalume

## Ordem perfeita

**pedra → semente → nuvem → Bolota → minhoca → sol → abelha → vagalume** (única entre 40.320)

| # | Item     | Cena                                                                          |
|---|----------|-------------------------------------------------------------------------------|
| 1 | pedra    | Cai na ilha vazia.                                                            |
| 2 | semente  | Rola e para encostada na pedra (protegida).                                   |
| 3 | nuvem    | Chove; a semente brota. A pedra segura a enxurrada.                           |
| 4 | Bolota   | Cai do céu, vê o broto e rega com as mãozinhas.                               |
| 5 | minhoca  | Afofa a terra molhada: broto vira mudinha. Bolota se assusta e vira amiga.    |
| 6 | sol      | Mudinha vira árvore florida. Bolota deita na sombra.                          |
| 7 | abelha   | Poliniza: frutas. Bolota come uma.                                            |
| 8 | vagalume | Anoitece, vagalumes acendem a árvore, Bolota dorme com a minhoca. "Boa noite" |

## Estado

- planta: 0 nada · 1 semente · 2 broto · 3 mudinha · 4 árvore florida · 5 árvore com frutas
- planta morta: comida · levada · esmagada · afogada · seca · murcha
- terra: molhada / rachada
- Bolota: ausente ou presente com humor ok · tédio · medo · derretida · inchada; insônia
- minhoca: ausente · aqui · amiga · foi embora
- sol, noite, pedra, abelha (polinizou / foi embora)

## Regras (item que chega × estado atual)

**pedra**: semente exposta na ilha → esmaga a semente. Senão, se acomoda (+).

**semente**: Bolota presente → Bolota come (comida). Terra molhada → afunda na lama (afogada). Terra rachada →
não brota (seca). Com pedra → encosta na pedra, protegida (+). Sem pedra → fica solta.

**nuvem**: chove, terra molhada, desfaz rachadura. Semente protegida → broto (+). Semente solta → enxurrada
leva (levada).

**Bolota**: semente na ilha → come (comida). Minhoca já está aqui → medo, se esconde atrás da pedra. Sol presente
e sem árvore → derrete. Broto → rega (+). Mudinha ou mais → só admira (visitante). Nada crescendo → tédio, dorme.

**minhoca**: terra seca → se enterra e vai embora. Terra molhada → fica; broto vira mudinha (+). Bolota presente
e bem → amigas (+).

**sol**: seca a terra; amanhece. Mudinha → árvore florida (+). Broto → murcha. Semente em terra seca → racha,
semente seca. Ilha sem planta e seca → racha. Bolota presente: com árvore → sombra (+); sem árvore → derrete.

**abelha**: à noite → está dormindo, vai embora. Árvore florida → frutas (+), Bolota bem come uma (+). Sem flores
→ pica a Bolota (inchada) ou só vai embora.

**vagalume**: anoitece. Árvore + Bolota bem → vagalumes acendem a árvore (+). Sem árvore e Bolota bem →
insônia (corre atrás deles a noite toda).

## Finais (prioridade de cima pra baixo)

| id         | nome            | condição                                         |
|------------|-----------------|--------------------------------------------------|
| boa-noite  | Boa noite       | 11 acertos (ordem perfeita)                      |
| comilona   | Comilona        | Bolota comeu a semente                           |
| panqueca   | Panqueca        | Bolota derreteu                                  |
| balao      | Balão           | Bolota inchou                                    |
| enxurrada  | Enxurrada       | semente levada pela chuva                        |
| deserto    | Deserto         | terra rachou / semente secou                     |
| insonia    | Insônia         | Bolota passou a noite atrás dos vagalumes        |
| esconde    | Esconde-esconde | Bolota com medo da minhoca                       |
| soneca     | Soneca          | Bolota dormiu de tédio                           |
| quase      | Quase           | o resto (mostra quantos acertos)                 |

Galeria de finais salva no localStorage.

## Próximos passos

1. ~~prova de estilo~~ · ~~itens, regras, finais (v0 com legendas)~~
2. Cenas de verdade da Bolota (cavar, regar, dançar, comer, derreter) no lugar das legendas
3. Ícones de massinha nos botões, som, galeria visual
