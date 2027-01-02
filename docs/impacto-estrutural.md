# Impacto das alterações de arquitetura na estrutura

Quando o cliente pede uma janela maior, que posições permitem manter os pilares existentes? O Studio compara cada alternativa com a arquitetura que serviu de base ao engenheiro. O resultado identifica as diferenças geométricas e as ligações a rever. A decisão sobre a estrutura cabe ao engenheiro.

## Experimentar no Studio

1. Abra **SupportImpact.arq** no seletor de projetos e escolha **IA → Estruturas · Impacto das alterações**. Também pode procurar **apoios** com **Alt+K**.
2. O exemplo abre com a [revisão de referência](../examples/support-base.arq) selecionada. Na [proposta](../examples/support-impact.arq), a janela da sala passou de 2,40 m para 3,60 m. Começa a 2,00 m da origem da parede de 10 m e cruza o pilar `Ground.EastPost`, entre 5,00 e 5,30 m.
3. Selecione cada linha e compare a posição do vão a azul com a estrutura a laranja. Abra **Elementos e ligações a rever** e confirme a ligação do pilar à viga `Ground.Transfer` e à sapata de estudo `EastPad`.
4. Altere a folga lateral. Os 100 mm são uma hipótese editável do exemplo. Na abertura de um projeto próprio, o valor inicial é zero. Combine os critérios de estudo com o projetista.

| Opção | Início e fim na parede | Largura | Observação |
| --- | --- | --- | --- |
| Referência | 2,00 a 4,40 m | 2,40 m | Vão original |
| Projeto aberto | 2,00 a 5,60 m | 3,60 m | Interfere com o pilar |
| Deslocar 0,70 m para a esquerda | 1,30 a 4,90 m | 3,60 m | Mantém os contactos modelados |
| Deslocar 3,40 m para a direita | 5,40 a 9,00 m | 3,60 m | Mantém os contactos modelados |

A primeira deslocação é menor. Para escolher entre as duas, compare também a utilização da sala, a fachada, o mobiliário e o [programa do cliente](briefing.md). As duas hipóteses podem exigir revisão de outros elementos, incluindo a zona por cima do vão.

## Comparar um projeto próprio

Abra a proposta atual e escolha **Revisão de referência**. Carregue até 11 alternativas adicionais. Use ficheiros completos, reunidos em UTF-8, com até 256 KiB cada. Confirme a obra, os eixos, os níveis e as unidades. Preserve os identificadores entre revisões. O Studio rejeita edifícios com nomes diferentes e ligações `@legup` divergentes. A identidade do nome por si só é insuficiente.

Para incluir uma estrutura externa, comece em **IA → IFC · Coordenação estrutural**. Carregue o IFC e a eventual tabela de cálculo, confirme o alinhamento e execute a [coordenação](coordination-ifc.md). Escolha **Comparar alternativas com este IFC**. O Studio mantém a mesma referência, transformação e tabela em todas as opções. O relatório identifica a revisão do IFC e as associações aos elementos de cálculo quando disponíveis.

### Ler o resultado

- **Apoios alterados** indica que mudou ou desapareceu um pilar, viga ou sapata de estudo existente, ou que se perdeu uma parte da zona de contacto. O cálculo cruza os polígonos à mesma cota e conserva a identidade de cada elemento, face, apoio e laje intermédia. Por exemplo, ao deslocar um pilar quadrado de 300 mm em 100 mm numa direção, sobre uma sapata suficientemente larga, podem manter-se 0,09 m² de contacto total e apenas 0,06 m² na posição original.
- **Rever interferências** assinala encontros de vãos ou volumes de instalações com a estrutura e divergências da referência IFC. Distinga situações novas, anteriores, alteradas e resolvidas. Quando há várias situações, consulte a lista completa mesmo que o quadro dê prioridade a uma alteração de apoio.
- **Dados parciais** identifica lacunas como a falta de apoios em `.arq`, faces sem contacto direto ou geometrias excluídas do estudo. Um pilar apenas no IFC pode bloquear uma janela sem existir informação para comparar as suas áreas de apoio.
- **Apoios mantidos** indica que a geometria dos apoios existentes e as suas zonas de contacto foram preservadas no âmbito observado, sem interferências pendentes detetadas. É necessário confirmar as cargas, ligações, fundações e estabilidade com o engenheiro.

O relatório inclui os elementos alterados e os ligados por um contacto direto ou projetado nas duas revisões. Esta relação indica onde rever o projeto. Não calcula a transmissão de esforços. Consulte as [hipóteses dos contactos](bearings.md). As formas livres, paredes oblíquas ou com meia-esquadria, escadas, plataformas e fundações nativas têm limitações na comparação de contactos. Os volumes de instalações e limites das caixas IFC podem exigir confirmação visual.

### Sugestões e revisão

Quando há um único vão alterado em novo conflito ou com interferência alterada, o Studio procura até duas posições na mesma parede ortogonal do projeto aberto. Mantém largura, altura e peitoril. Considera os intervalos dos outros vãos e da estrutura identificada à altura do vão. A folga serve para gerar sugestões. Não é um limite regulamentar nem uma verificação de afastamentos de todo o projeto.

A posição tem de ser editável como valor literal no piso. O Studio recompila cada hipótese, volta a verificar o vão e exclui perdas de contacto e alterações aos apoios existentes. Outras interferências podem subsistir. A ausência de sugestões deixa em aberto alternativas desenhadas manualmente.

Descarregue o **Relatório completo · JSON** para conservar as revisões e o detalhe das alternativas. Escolha **Pré-visualizar em IA** para fechar a comparação e alternar entre a geometria original e a proposta no Studio. Também pode descarregar a **Proposta de edição · JSON** vinculada à revisão aberta. Se a fonte mudar, refaça a comparação. O Studio não aplica a proposta nem envia o relatório. Junte a documentação pertinente ao [pedido de revisão ao engenheiro](estruturas.md).

## SDK e Codex

```js
import { compile, structuralImpact } from '@areabranca/arqon'
import { readFileSync } from 'node:fs'

const read = name => readFileSync('examples/support-' + name + '.arq', 'utf8')
const result = await structuralImpact(
  read('base'),
  [{ id: 'window', label: 'Janela da sala', source: read('impact') }],
  compile,
  { suggestOffsets: true, gapMm: 100 },
)
console.table(result.options.map(o => ({ option: o.label, status: o.status, ...o.summary })))
```

O SDK compara de uma a doze opções com a mesma base. As sugestões, quando pedidas, referem-se à primeira opção. Para o mesmo estudo com IFC, forneça também `ifc: { reference, options }` com os dados usados em `coordinateStructure`.

No [MCP](codex.md), use `compare_alternatives` com `caseJson` e `structuralImpact: true` para incluir as diferenças estruturais entre a base e as restantes alternativas do programa. O resumo limita a 40 registos cada lista de elementos afetados, contactos e interferências por opção. Consulte `omitted` e as exclusões em `coverage`. Para o detalhe completo, use o SDK ou o Studio.
