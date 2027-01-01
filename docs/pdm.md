# Verificação dos PDM em estudos de moradias

**Revisão das referências em 1 de janeiro de 2027.** O Arqon compara um conjunto de parâmetros de moradias novas em solo urbano. Selecione a categoria do terreno após consulta das plantas e do regulamento aplicáveis. A designação da freguesia, o nome do ficheiro ou as coordenadas, por si sós, não identificam o regime da parcela.

## Fazer o primeiro ensaio

1. Abra [PDM-Ovar.arq](../examples/pdm-ovar.arq). Em **Terreno**, confira a parcela e os limites de estudo indicados em `@parcel`. Ao abrir um projeto novo, declare primeiro a parcela.
2. Use **Alt+K** e pesquise **PDM**. Em **Editar enquadramento**, selecione município, categoria, simulação ou carta consultada, referência e regime. Para uma carta consultada, indique a folha, data, escala, parcela e versão. Use **Outro regime ou uso** quando houver dúvida sobre direitos, colmatação, plano especial, terrenos em várias zonas ou exceções. A comparação numérica fica suspensa.
3. Confirme a correspondência dos níveis do edifício com a contagem regulamentar dos pisos. Complete as medições pedidas pelo perfil. **Aplicar PDM ao rascunho** atualiza a anotação `@pdm` e recalcula a comparação. Ao mudar de município, confirme também os dados em `@pt` e `@licensing`.
4. Em **PT → Preparar processo**, confirme município, procedimento e datas. Verifique a secção do PDM na memória e as linhas **PDM** no quadro. Confirme os avisos antes de descarregar os [quatro documentos](licenciamento-pt.md). Alterar o modelo exige nova exportação.
5. No exemplo de Ovar, a área bruta é 240 m² e a parcela tem 324 m². Com zero exclusões, o índice é 0,741. A hipótese do projeto admite 0,80. A referência H2 é 0,70 e corresponde a 226,80 m². O excesso de 13,20 m² merece revisão mesmo que a verificação do projeto passe.

## Cobertura e fontes

Os códigos abaixo são identificadores internos. O articulado e a cartografia oficiais prevalecem.

| Perfil e exemplo | Verificações incluídas | Confirmar em separado |
| --- | --- | --- |
| [Santa Maria da Feira](../examples/licensing.arq) · PT.SMF.2026 | C1–C3, H1–H3 e BD. Utilização, pisos, ocupação quando aplicável, frente pública e parâmetros dos lotes. [Aviso 30853/2026/2, arts. 30.º, 36.º a 38.º, 41.º a 43.º e 45.º](https://diariodarepublica.pt/dr/detalhe/aviso/30853-2026-1205178971) | [Plantas](https://cm-feira.pt/pt/web/guest/pdm), lote ou parcela, tipologia, frente exígua, último piso especial e transição do plano. |
| [Ovar](../examples/pdm-ovar.arq) · PT.OVR.2024 | H1, H2 e BD. Ocupação, utilização, impermeabilização, pisos acima da soleira e altura da fachada. [Aviso 12001/2024/2, arts. 72.º, 79.º e 88.º](https://diariodarepublica.pt/dr/detalhe/aviso/12001-2024-868101293) | Alinhamentos, afastamentos, [plantas municipais](https://www.cm-ovar.pt/pt/menu/2780/pdm---plano-diretor-municipal.aspx) e [riscos de inundação](https://diariodarepublica.pt/dr/detalhe/aviso/18698-2024-885605346). |
| [Vila Nova de Gaia](../examples/pdm-gaia.arq) · PT.VNG.2009 | Moradias em áreas consolidadas (MC) ou em transformação (MT). Cércea em pisos e relação entre as áreas do 3.º e do 2.º pisos. Comprimento do corpo contínuo apenas em MC. [Aviso 14327/2009](https://diariodarepublica.pt/dr/detalhe/aviso/14327-2009-1239835), [regulamento, arts. 57.º e 58.º](https://files.diariodarepublica.pt/2s/2009/08/155000000/3247332545.pdf#page=10) | Art. 41.º, n.º 3, alinhamentos e dominância da frente urbana. Ver [orla costeira](https://diariodarepublica.pt/dr/detalhe/aviso/15421-2023-219975937) e [salvaguardas de inundação](https://diariodarepublica.pt/dr/detalhe/declaracao/60-2024-885028376). |
| [Porto](../examples/pdm-porto.arq) · PT.PRT.2025 | Tipo moradia (M). Impermeabilização, pisos acima do solo e afastamento dos pisos superiores. Baixa densidade (BD) a partir de 1 000 m². Impermeabilização e edificação. [Aviso 14529/2025/2, arts. 30.º e 47.º](https://diariodarepublica.pt/dr/detalhe/aviso/14529-2025-920793088) | Parcelas pequenas, empenas, alinhamentos, colmatação, UOPG e regimes de exceção. Consultar [documentação municipal](https://pdm.cm-porto.pt/documentacao/), [discussão pública](https://diariodarepublica.pt/dr/detalhe/aviso/30014-2026-1202478393) e [procedimento da 3.ª alteração](https://diariodarepublica.pt/dr/detalhe/aviso/30103-2026-1202800844). O anúncio de um procedimento não basta para alterar os limites usados. |

## O que se mede

- O modelo fornece as envolventes ou projeções dos compartimentos e das paredes. O índice de ocupação usa a união das projeções a partir da cota zero. Reveja caves, vazios, anexos e projeções especiais. A área usada para utilização ou edificação parte da soma geométrica de todos os pisos e deduz as exclusões declaradas. Indique zero expressamente quando aplicável.
- A impermeabilização municipal é a área regulamentar declarada dividida pela área do terreno. A superfície ponderada do estudo pode obedecer a critérios diferentes. A altura da fachada em Ovar, o corpo contínuo em Gaia, a altura e o afastamento superior no Porto são medições do projetista. A maior fachada do perfil da Feira é um comprimento em planta.
- Em Gaia o exemplo mede 60 m² sobre 120 m². Estar no limite de 50% não resolve a admissibilidade do terceiro piso. No Porto a comparação de afastamento usa o maior valor entre 3 m e metade da altura declarada, em regime geral. Os artigos relevantes constam da tabela.
- Em código, `readMunicipal(source)` lê a ficha e `municipalEdit(source, evidence)` prepara uma edição. `planningReport(source, compile)` em `@areabranca/arqon/planning` inclui `municipal.findings`. A preparação do processo usa a mesma análise quando o âmbito e as datas o permitem. O pacote de prova cartográfica do levantamento continua específico da Feira.

## Ressalvas

- A simulação não comprova o zonamento. As regras tratam apenas as categorias indicadas. As verificações não abrangem todos os artigos, servidões, restrições ou direitos adquiridos. A equipa deve validar a redação aplicável à operação.
- Um resultado dentro do limite descreve só a comparação indicada. Campos em falta e pontos em revisão exigem confirmação. Os quatro exemplos são fictícios.

## Verificações sugeridas

- Confrontar as plantas com o levantamento, o alvará e os antecedentes. Arquivar as peças e a revisão usadas.
- Confirmar instrumentos em vigor, normas transitórias, parâmetros não medidos e critérios de cálculo com o técnico responsável antes de instruir o pedido.

**Fontes utilizadas**

- [Santa Maria da Feira](https://diariodarepublica.pt/dr/detalhe/aviso/30853-2026-1205178971), [Ovar](https://diariodarepublica.pt/dr/detalhe/aviso/12001-2024-868101293), [Vila Nova de Gaia](https://diariodarepublica.pt/dr/detalhe/aviso/14327-2009-1239835) e [Porto](https://diariodarepublica.pt/dr/detalhe/aviso/14529-2025-920793088). As fontes complementares estão associadas a cada perfil.
