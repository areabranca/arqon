# Desvãos sanitários ventilados · RC.18.68

Abra [Crawlspace.arq](../examples/crawlspace.arq) no Studio. Em **Construção → Desvãos sanitários**, selecione um respiro na planta. O corte esquemático mostra a posição vertical da abertura em relação ao terreno e à laje. O traçado horizontal do corte é ilustrativo.

## Ensaio em dois compartimentos

O piso tem uma laje de 200 mm. Entre o fundo a −1,00 m e a face inferior da laje a −0,20 m existem 800 mm livres. As duas zonas de 4 × 6 m têm 19,2 m³ cada. A passagem Link permite que as duas zonas comuniquem.

| Operação | West | East |
| --- | --- | --- |
| Abrir o exemplo | Grille, Stack e Inner | Grille, Stack e Inner |
| Obstruir Link | Só Grille | Stack e Inner |
| Obstruir também Grille | Sem saída | Stack e Inner |

No painel, use **Simular obstrução** e depois **Desobstruir**. A simulação altera o rascunho através da palavra blocked. Desfaça as alterações antes de guardar se quiser manter o estado inicial. No Explorador procure Stack para ver a subida exterior, Inner para inspecionar a conduta embutida e Link para localizar a passagem.

## Descrever o espaço

O bloco crawlspace surge após os pisos, dentro do edifício. Use uma declaração por linha para editar o bloqueio no painel.

- floor referencia o piso com laje. ground é a cota do fundo do desvão e grade é a cota do terreno exterior. Ambas são locais ao piso. Dentro da [grelha de terreno](./terrain.md) prevalece a superfície proposta. Fora dela ou sem grelha, cada respiro pode substituir grade depois de mount e antes de blocked. Veja [fundações e atravessamentos](./foundations.md) para dividir o espaço por um elemento físico.
- zone descreve um retângulo em planta. Represente explicitamente os compartimentos separados pelas fundações. O compilador recusa sobreposições no mesmo desvão. Os limites não geram muros estruturais.
- passage atravessa uma face comum entre zonas contíguas. vent comunica com o exterior. offset mede-se a partir do menor X nas faces norte e sul ou do menor Y nas faces nascente e poente. O eixo horizontal fica a meia altura do desvão.
- mount direct termina na fachada. mount external top prolonga a conduta no exterior. mount embedded Ground/Front top referencia a parede explícita e sobe pelo eixo da face. top indica a cota local do terminal. Verifique a posição real em relação à cobertura.
- Uma abertura bloqueada deixa de contar. Um terminal exterior cuja base fica à cota do terreno ou abaixo também fica excluído. Uma zona pode ter acesso a saídas através de várias passagens. Saídas em lados diferentes indicam apenas conectividade geométrica.

## Coordenação e quantidades

A função crawlspaces(model) e o campo crawlspaces de read_project no MCP devolvem os volumes brutos, percursos, verificações e saídas alcançáveis. As áreas de abertura são geométricas e não descontam as lâminas das grelhas. Os eixos de atravessamento usam uma extensão esquemática de pelo menos 200 mm para cada lado, ajustada à parede e ao raio. As medições e os IfcDuctSegment seguem estes eixos. As zonas são volumes de estudo no Studio.

Confirme as aberturas na estrutura, impermeabilização, drenagem e cobertura. O alerta de proximidade pluvial usa caixas envolventes de troços da rede no mesmo piso. Não são calculadas pressões, caudais de ventilação natural, condensações ou desempenho contra a humidade. A geometria das fundações, os furos, a correspondência exata com o perímetro da laje e o perfil real do terreno exigem revisão.
