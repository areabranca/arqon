# Alterar uma moradia com projeto de estruturas

A equipa de arquitetura pode estudar alternativas, localizar interferências e preparar perguntas para o engenheiro. O projetista de estabilidade determina o que pode ser alterado, revê o modelo de cálculo e emite a solução revista. Consulte o [regime de qualificação e responsabilidade dos técnicos](https://diariodarepublica.pt/dr/detalhe/lei/40-2015-67356985).

Para sobrepor a estrutura à arquitetura, use [Coordenação estrutural IFC](coordination-ifc.md). O Studio lê as relações analíticas explícitas, pode associar uma tabela de cálculo por GlobalId e prepara uma minuta para o projetista.

## O que pedir ao engenheiro

Para uma primeira reunião, pedir **IFC4 físico, desenhos de execução em PDF, memória de cálculo e uma lista das restrições por elemento**, todos da mesma revisão. Pedir a correspondência entre estas peças e a revisão de arquitetura usada. Com o ZWCAD, juntar as plantas e cortes em DWG ou DXF para coordenação gráfica. Os formatos são uma proposta de trabalho para a Areabranca.

| Entrega | Conteúdo útil para estudar uma alteração |
| --- | --- |
| Identificação e implantação | Obra, autor, data, estado da revisão, eixos, origem, norte, unidades, níveis, cota de soleira, dois pontos de controlo e correspondência entre pisos. |
| IFC4 de coordenação | Pilares, vigas, paredes resistentes, núcleos, lajes, escadas, aberturas, fundações e contenções. Solicitar GlobalId estáveis e uma tabela que ligue cada objeto ao desenho, ao elemento de cálculo e ao identificador do Arqon. |
| Desenhos, cortes e pormenores | Cofragens, secções, cotas de apoio, armaduras, pré-esforço, ancoragens, ligações, juntas, reservas e zonas onde não se pode cortar ou perfurar. Para obra existente, documentação do executado, inspeção e levantamentos a definir pelo engenheiro. |
| Memória e modelo de cálculo | Aplicação e versão, normas e anexos nacionais, materiais, hipóteses de rigidez, apoios e libertações, excentricidades, diafragmas, ações permanentes e variáveis, vento, sismo, combinações, fases de construção e critérios de aceitação. Pedir o ficheiro nativo quando contratualmente disponível. |
| Resultados rastreáveis | Relatório assinado e tabelas CSV ou XLSX por elemento, secção e combinação. Incluir esforços, reações, deformações, deslocamentos, verificações de resistência e utilização, punçoamento, fissuração e deriva quando aplicáveis. Identificar eixos locais, sinais, unidades e combinação condicionante. |
| Terreno e fundações | Relatório geotécnico, água, parâmetros adotados, assentamentos, reações por apoio, cotas e dimensões das fundações, escavação, contenção, edifícios vizinhos e fases provisórias. |
| Restrições da especialidade | Elementos a preservar, alternativas a estudar, alterações sujeitas a novo cálculo e decisões pendentes. Uma taxa de utilização isolada não define a distância admissível para deslocar um pilar. |

Para interoperabilidade analítica, confirmar com o engenheiro se os dois programas trocam um [modelo de análise estrutural IFC](https://standards.buildingsmart.org/IFC/RELEASE/IFC4_3/HTML/lexical/IfcStructuralAnalysisModel.htm). Ensaiar uma pequena estrutura e confrontar nós, vínculos e casos de carga antes de confiar numa conversão. Um IFC de coordenação pode conter apenas sólidos. O Arqon lê uma tabela CSV com campos definidos. O modelo de cálculo continua no programa do engenheiro, que avalia os resultados.

Como referência de organização de entregas, ver a [Portaria 255/2023, anexo I, arts. 17.º a 19.º](https://diariodarepublica.pt/dr/detalhe/portaria/255-2023-216770690), relativa a projetos de obras públicas. Para uma moradia privada, confirmar o contrato e as obrigações específicas do procedimento.

## Comparar duas revisões no Studio

O [exercício da janela da sala](impacto-estrutural.md) mostra como comparar várias posições do vão com os mesmos apoios e com a mesma referência IFC opcional.

1. Confirme qual foi a revisão de arquitetura que serviu de base ao engenheiro. Conserve o respetivo ficheiro completo. Se só recebeu o IFC, use [o fluxo de referência](cad.md) e peça a correspondência ao autor. A comparação requer dois modelos Arqon.
2. Abra a proposta no Studio e escolha **IA → Estruturas · Impacto das alterações** ou procure **estruturas** com **Alt+K**. Selecione o ficheiro `.arq` anterior. Confirme o edifício, o referencial e os nomes estáveis. Coincidência do nome não prova identidade.
3. Selecione a alternativa e abra **Diferenças geométricas**. Expanda cada diferença e compare **Base** e **Alternativa**. O JSON local inclui as duas revisões, os valores geométricos, os apoios detetados, as áreas de contacto direto e projetado, desvios dos centroides e omissões. Os comprimentos estão em metros, as áreas em m² e os desvios identificados em mm.
4. Num pedido ao engenheiro, associe a cada diferença o elemento, desenho, motivo, alternativa de arquitetura e decisão solicitada. Compare a resposta do engenheiro com a mesma revisão antes de atualizar o modelo. Uma mudança posterior reabre a revisão.

### Exemplo de decisão

Em [Portico.arq](../examples/portico.arq), a viga `Ground.Transfer` tem um apoio junto de `Ground.EastPost`. Se o novo vão da sala ocupar esse espaço, a primeira hipótese a comparar é manter o apoio e ajustar a posição ou a largura do vão. Para estudar outra posição do pilar, peça ao engenheiro que reveja o caminho das cargas, viga, nós, lajes, fundação e condições de execução. Registe a resposta, o desenho e a revisão de cálculo que a suporta.

## Limites e entrega à obra

A comparação inclui pisos, lajes, cobertura plana, paredes, vãos, pilares, vigas e sapatas de estudo `@footing`. Os [contactos](supports.md) e as [áreas de apoio](bearings.md) são geométricos. As paredes não são classificadas automaticamente como resistentes. Formas e paredes fora do motor de contactos aparecem em `skipped`. O relatório não deteta todas as alterações de material, uso, carregamento, solo, ligações ou armaduras. Um elemento renomeado pode surgir como removido e adicionado.

A ausência de diferenças não demonstra estabilidade. Antes de intervir numa estrutura existente, obter do técnico responsável a avaliação do executado, a solução revista e as instruções de faseamento e escoramento aplicáveis. O relatório do Studio não autoriza demolições, cortes, furos ou deslocações de apoios.

[Voltar à documentação](README.md)
