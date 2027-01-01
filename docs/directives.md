# Auditoria das diretivas em comentários · RC.18.65

O inventário abrange os 89 ficheiros .arq versionados, incluindo três novos exemplos, e os leitores de diretivas no compilador, SDK, Studio e MCP. Encontrámos 24 nomes nos ficheiros e um adicional no SDK, `@ifcReference`, produzido durante a ligação a IFC. As contagens incluem exemplos e testes. Não medem a utilização em projetos do atelier.

**Critério de decisão.** Se apagar uma linha altera o que se vai construir, a posição, o material, a ligação, o corte ou uma quantidade, o dado deve integrar o modelo tipado. Se altera o cenário em análise, deve pertencer a um estudo identificável. Uma evidência ou decisão requer a sua origem e a revisão exata a que se refere.

## Geometria já nativa

| Diretiva anterior | Linhas | Decisão e motivo |
|---|---:|---|
| `@catchment` | 6 | `catchment` define os pontos, faces, espessura e índices de descarga. Os caudais calculados continuam a ser resultados derivados. |
| `@skylight` | 1 | `skylight` referencia a cobertura, abre o vão e define dimensões, aro, isolamento, remate e opção de abertura sem vidro. |
| `@siteWall` | 4 | `siteWall` representa muros e vedações. Inclui implantação, perfil, fundação, pilares, capeamento e portões. `siteBoundary` dá suporte às arestas. |

## Oito candidatos a integrar no modelo físico

| Diretiva | Linhas | Próxima representação e teste decisivo |
|---|---:|---|
| `@drainage` | 1 | RC.18.66. Ligar a pendente e o ponto baixo à caleira, à saída e ao tubo de queda. Preservar cotas e comprimento em corte. |
| `@stormwater` | 5 | RC.18.66. Rede de troços e nós com caixas, sumidouros, descargas e transbordos. Distinguir embutido, courette e exterior. Verificar continuidade até à descarga. |
| `@footing` | 2 | Fundação estrutural com ID, posição, dimensões, material e elemento apoiado. Distinguir sapatas de fundações corridas integradas em muros. Preservar áreas de contacto. |
| `@masonry` | 5 | Painéis de alvenaria entre vigas e pilares, unidades, juntas, aparelho e camadas. Comparar área líquida e blocos cortados em torno dos vãos. |
| `@placement` | 3 | Posição da caixilharia no vão, pré-aro, guias, vedantes, remates e caixa de estore. Preservar o anfitrião e testar interferências. |
| `@membrane` | 7 | Camadas de impermeabilização ligadas ao suporte, com percurso, bandas e sobreposições. Comparar superfícies, remates e continuidade. |
| `@return` | 27 | Retorno de isolamento aplicado ao encontro, com espessura e referência à camada. Comparar juntas, área e volume. |
| `@insulation` | 18 | Propriedade funcional do material ou da camada da composição. Evitar criar um segundo sólido sobre a camada existente. Não inferir desempenho térmico pelo nome. |

## Quatro diretivas a separar por responsabilidade

| Diretiva | Linhas | Integrar no modelo | Preservar fora da geometria |
|---|---:|---|---|
| `@parcel` | 11 | O contorno local em milímetros já pode ser `siteBoundary`. A ordem dos vértices define as referências às arestas. | Identificação cadastral, georreferenciação, origem e limites urbanísticos. O planeamento ainda lê a diretiva completa. |
| `@pt` | 14 | Função de espaços e vãos, dimensões livres e obstruções observadas, com unidade e proveniência. | Município, âmbito, referências, exceções e revisão profissional. |
| `@study` | 4 | Norte, posição geográfica e relações de referência. Cargas como casos de ação associados aos elementos. | Data, hora, cenários e atribuições de responsabilidade, cada qual com revisão. |
| `@rainfall` | 4 | Diâmetro interior e propriedades físicas das tubagens. Distinguir diâmetro exterior, espessura e secção útil. | Intensidade, duração, período de retorno, fatores e hipóteses hidráulicas. Variar o cenário sem duplicar a rede. |

## Dois recursos da linguagem

| Diretiva | Linhas | Decisão |
|---|---:|---|
| `@arqon` | 56 | Manter como cabeçalho de compatibilidade da edição 1. O compilador já valida versões repetidas e incompatíveis. Avaliar cabeçalho explícito na próxima edição. |
| `@param` | 9 | Dar aos módulos parâmetros tipados, unidades e validação no ponto de importação. Hoje a expansão acontece antes do compilador. |

## Oito dados de projeto, estudos ou evidências

| Diretiva | Linhas | Destino recomendado |
|---|---:|---|
| `@camera` | 6 | Vistas nomeadas num conjunto de apresentação, referenciando o modelo e a revisão. |
| `@deliverable` | 6 | Registo de peças desenhadas e dependências para detetar desenhos desatualizados. |
| `@discipline` | 4 | Manifesto da equipa, especialidade, âmbito e responsável por ficheiro. |
| `@fieldReview` | 1 | Histórico de revisão profissional vinculado ao conteúdo. Não transferir a aprovação numa migração. |
| `@ifcReference` | 0 | Manifesto de ligação externa com identidade, revisão e correspondências. A geometria adotada deve ter elementos próprios. |
| `@legup` | 4 | Ligação ao projeto e às versões existentes no LegUp. Não gerar um segundo histórico. |
| `@pdm` | 3 | Regras municipais, fontes datadas e condicionantes verificáveis. Ligar os resultados ao terreno. |
| `@survey` | 3 | Evidência do levantamento, referencial, tolerâncias e confiança. Promover apenas a geometria reconciliada e aceite. |

## Reproduzir

```sh
node tools/audit-directives.mjs
node tools/audit-directives.mjs examples/native-site-walls.arq
```

Sem argumentos, o comando inventaria ficheiros .arq conhecidos pelo Git. Com caminhos explícitos funciona fora do repositório. Produz JSON com nome, categoria, ficheiro e linha. Não copia o conteúdo das diretivas. Uma diretiva não classificada resulta em código de saída 1. O inventário é lexical e não expande imports nem procura modelos dentro de arquivos JSON.

As três diretivas migradas mantêm leitores de compatibilidade. Até migrar, remover comentários pode apagar dados importantes. Os restantes destinos são recomendações de arquitetura. Manter as diretivas existentes até haver leitores, migração e testes de equivalência para cada uma.
