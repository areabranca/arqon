# Coordenação entre arquitetura e estruturas

Use **IA → IFC · Coordenação estrutural** ou procure **coordenação estrutural** com **Alt+K**. O Studio mantém a arquitetura no ficheiro `.arq`. A estrutura recebida serve de referência local para preparar questões ao projetista de estabilidade.

## Ensaio de cinco minutos

1. Abra [Coordination.arq](../examples/coordination.arq) e importe [engineering.ifc](../examples/engineering.ifc) no painel de coordenação. O exemplo tem dois pilares, uma viga e uma plataforma. A [fonte da estrutura](../examples/engineering.arq) permite conferir as dimensões.
2. Confira o piso Ground, a origem comum, a rotação de 0° e os três deslocamentos de 0 mm. Use **Ver sobreposição 3D** e volte a **Rever estrutura IFC**. Para este exemplo, mantenha as camadas Estrutura e Instalações visíveis.
3. Abra [engineering.csv](../examples/engineering.csv). É uma simulação de correspondências com a revisão da fonte da estrutura. Os campos de esforços e deslocamentos estão propositadamente vazios.
4. Confirme a correspondência dos ficheiros e escolha **Verificar interferências**. Espere uma ocorrência entre a conduta `Ground.Supply` e a viga `Ground.B1`. O centro da sobreposição das caixas está em (5000, 3300, 3350) mm. A tubagem `Ground.Return` fica fora da lista.
5. Selecione **Localizar em 3D**. Regresse ao painel para rever as ligações e descarregar a **Minuta · TXT** e o **Relatório · JSON**. Não há envio automático. Repita sem tabela para ver os quatro pedidos de correspondência.

## Preparar a entrega com o engenheiro

Peça o [conjunto de documentos e medições](estruturas.md) da mesma revisão. A leitura aceita um ficheiro STEP IFC métrico até 64 MiB com representação física, identificadores únicos e pisos a cotas distintas. Se o projeto já tiver uma referência local disponível, escolha **Usar IFC ligado ao projeto**. A operação de coordenação é independente da conversão de paredes no [importador de arquitetura](cad.md).

Confirme a origem, os eixos, o sentido das cotas e pelo menos dois pontos de controlo. O Studio roda em torno da origem em múltiplos de 90° e depois soma X, Y e Z em mm. Para outras rotações ou referenciais, peça uma exportação alinhada. Os testes usam as coordenadas globais de todos os pisos. A visualização associa cada piso IFC ao nível mais próximo, preservando o desnível. Registe pisos inferidos ou sem correspondência exata. Não deduza a função resistente de uma parede pela classe IFC.

A leitura aproveita associações explícitas a membros analíticos lineares e de superfície por `IfcRelAssignsToProduct` ou `IfcRelConnectsStructuralElement`. Os modelos agrupados por `IfcRelAssignsToGroup` ficam identificados pelo GlobalId. Ver as definições buildingSMART de [membro estrutural](https://standards.buildingsmart.org/IFC/RELEASE/IFC4_3/HTML/lexical/IfcStructuralMember.htm) e [modelo de análise estrutural](https://standards.buildingsmart.org/IFC/RELEASE/IFC4_3/HTML/lexical/IfcStructuralAnalysisModel.htm). Não se atribuem ligações pela proximidade ou pelo nome.

## Tabela de correspondências

Escolha **Descarregar modelo CSV** para obter uma linha por produto. O engenheiro preenche a tabela e devolve-a em UTF-8, com ponto e vírgula como separador, sem quebras dentro dos campos. Importe identificadores como texto na folha de cálculo. Máximo de 4 MiB e 50 000 linhas de dados.

| Colunas | Como preencher |
| --- | --- |
| `ifcSHA256`, `globalId`, `ifcType` | Manter os valores da tabela descarregada. A impressão digital corresponde aos bytes exatos do IFC. Uma nova exportação exige nova tabela. |
| `model`, `revision`, `analysisId` | Identificar modelo, revisão e elemento no programa de cálculo. Usar um modelo e uma revisão por tabela. Repetir a linha para mais elementos ou combinações. |
| `arqId` | Opcional. Identificador estável `Piso.Elemento` de pilar, viga ou plataforma. Sem esta coluna preenchida, a pesquisa de interferências continua disponível. |
| `combination` | Caso ou combinação do resultado. Obrigatório quando houver números. Indicar também a secção ou estação de leitura se houver várias. |
| `N_kN`, `My_kNm`, `Mz_kNm`, `uz_mm` | Valores opcionais declarados pelo engenheiro. Força axial, momentos e deslocamento em Z. Usar ponto ou vírgula decimal. Deixar em branco o que não foi fornecido. Confirmar sinais, eixos e convenções na memória de cálculo. |

Pode deixar os campos de uma linha por preencher depois de `ifcType`. Uma tabela importada deve conter pelo menos uma ligação. Linhas contraditórias, repetidas ou relativas a outra revisão do IFC impedem a análise com essa tabela. O Studio apresenta as relações IFC e CSV em separado. A equipa deve reconciliar divergências, confirmar que recebeu a revisão correta do modelo de cálculo e verificar a proveniência dos resultados.

## Interpretar o relatório

- A seleção inclui `IfcBeam`, `IfcColumn`, `IfcSlab`, `IfcWall`, `IfcFooting`, `IfcPile`, `IfcPlate` e `IfcMember`. Confirme classificações e exclusões. Os contadores referem-se aos produtos lidos pelo importador. Classes não lidas podem não constar dos totais.
- O motor compara os triângulos em mm com os volumes dos vãos em paredes e com as envolventes de tubagens, condutas, caixas e pontos. Usa rotação local do vão, espessura da parede e isolamento declarado. O contacto entre faces fica excluído. A contenção usa o ângulo sólido e pressupõe malhas fechadas e orientadas. Malhas abertas ou inconsistentes podem provocar omissões ou falsos positivos.
- A sobreposição XYZ é uma medição das caixas envolventes. Tubos redondos ou inclinados podem precisar de verificação adicional. Vãos em formas livres, folgas de manutenção, varrimento das portas, armaduras, esforços resistentes e todas as restantes colisões entre especialidades ficam fora deste ensaio.
- Quando existe `arqId`, o desvio indica a maior diferença entre os seis limites das caixas. Caixas iguais podem encerrar secções diferentes. Uma associação em falta deve ser esclarecida antes de concluir que o elemento foi removido.
- A minuta identifica revisões, transformação, elementos, ocorrências e pedidos de informação. O JSON inclui as correspondências, os valores declarados e o âmbito. Os identificadores de revisão da arquitetura e do CSV normalizam finais de linha. Os ficheiros e a sobreposição são temporários. Arquive as entradas com o relatório e repita a verificação após alterações.
- O Arqon não executa o programa de cálculo nem dimensiona, autoriza ou certifica intervenções. A decisão técnica e as peças revistas cabem ao projetista. Não enviar informação do projeto sem rever destinatários, conteúdo e permissões.

## SDK

`analysisTemplate(reference)`, `coordinateStructure(source, compile, reference, { alignment, csv })` e `engineeringRequest(report)` estão disponíveis em `@areabranca/arqon`. A referência é a estrutura de dados produzida pelo leitor local do Studio. O SDK usa a malha já lida. Consulte os [ensaios com IFC físico e analítico](../tests/engineering.mjs).

## Rever alternativas com a mesma referência

Depois de calcular a coordenação, escolha **Comparar alternativas com este IFC**. Selecione a arquitetura de base e as variantes no [estudo de impacto estrutural](impacto-estrutural.md). O Studio reutiliza o IFC, o alinhamento confirmado e a eventual tabela de cálculo durante esta comparação. Se receber outra revisão do engenheiro, volte a carregar e confirmar os ficheiros.
