# Arqon RC.18.64 · Qualidade arquitetónica

No Studio, abrir **Briefing.arq → Briefing · Comparar alternativas**. Selecionar A, B ou C e escolher Compras, Noite, Trabalho ou Garagem. O traço verde liga os centros dos compartimentos aos centros das portas. Os pontos assinalam portas. O retângulo castanho representa a secretária e o tracejado à volta indica a folga. A secção Zonas, privacidade e janelas identifica a cor de cada zona.

## Caso sintético CASA63

| Medição | A · r7 | B · r8 | C · r9 |
|---|---:|---:|---:|
| Área dos compartimentos | 132 m² | 110 m² | 112 m² |
| Hall | 18 m² | 16,5 m² | 16,8 m² |
| Circulação | 13,64% | 15% | 15% |
| Entrada → cozinha | 14,31 m | 13,65 m | 13,07 m |
| Quarto 1 → banho | 14,03 m | 12,71 m | 12,80 m |
| Escritório | 15 m² | 7,2 m² | 10,8 m² |

C reduz 20 m² e cumpre o mínimo de 10 m² para o escritório. Fica aquém da preferência de 12 m². As compras continuam a passar pela sala e pelo hall. O vão nominal mais estreito do percurso mede 0,90 m. Em C, a circulação ocupa menos 1,2 m² do que em A, mas representa uma percentagem superior. O banho e o hall não têm janelas exteriores identificadas. Confirmar iluminação e ventilação no projeto.

A secretária de ensaio mede 1,40 × 0,70 m com 0,25 m de folga em redor. Na posição escolhida ultrapassa a parede em B. Cabe em A e C, mas o percurso até ao centro do escritório atravessa a zona de uso. Verificar a implantação e o acesso à cadeira. A garagem está ausente nas três versões. A continua aprovada no histórico simulado.

## Reproduzir no repositório

```sh
npm run build:ts
node tools/briefing.mjs compare examples/briefing.json > comparison.json
node -p 'JSON.stringify(require("./examples/briefing.json").quality)' > study.json
node tools/quality.mjs examples/briefing-c.arq study.json
```

Em MCP, usar `read_project` com `quality: true` para inspecionar portas, paredes partilhadas e janelas. Para as rotinas, usar `compare_alternatives` com o conteúdo integral do caso JSON em `caseJson`. O bloco opcional `quality` é comum às versões. O campo `qualityRevision` identifica a fonte e os pressupostos. A aprovação existente refere-se ao briefing e à proposta. Não certifica o estudo adicional nem cria versões no LegUp. Arquivar o JSON com a apresentação.

- `entry` identifica uma porta para o exterior. `zones` associa Piso.Compartimento a social, private, service ou circulation. A percentagem exige todos os compartimentos classificados.
- `routes` liga um compartimento ou porta exterior a outro compartimento. O caminho minimiza o número de portas no mesmo piso. Empates seguem a ordem do modelo. As distâncias passam pelos centros de espaços retangulares. Em polígonos irregulares preserva-se a conectividade sem estimar a distância. Portas exteriores não criam atalhos. Escadas, vãos livres sem portas e paredes sem lados identificados exigem revisão. Um percurso interrompido refere-se apenas à rede de portas modeladas.
- `furniture` usa metros a partir do canto inferior esquerdo do compartimento, eixos locais paralelos aos do modelo. Compara a folga com as paredes e outros móveis do estudo. Uma interseção com o percurso pede revisão. Não calcula uma rota alternativa nem avalia a abertura das folhas ou a acessibilidade regulamentar.
- `north` é o ângulo horário de +Y até ao norte em graus. Sem norte, o azimute é desconhecido. O indicador divide a área bruta das janelas exteriores verticais pela área de piso. Não considera caixilharia, claraboias, obstruções ou iluminância.
- `sightlines` testa um único raio em planta, da entrada ao centro da última porta de cada espaço privado, com portas abertas. Ausência de alerta não garante privacidade. Vizinhos, mobiliário opaco, alturas e vistas oblíquas exigem análise complementar.
