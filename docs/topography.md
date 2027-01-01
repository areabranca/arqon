# Importação e reconciliação de levantamentos · RC.18.74

## Levantamento DXF do ZWCAD

Abra [Terrain.arq](../examples/terrain.arq) no Studio e escolha **Terreno → Terreno e redes enterradas → Importar levantamento → Usar exemplo DXF**. A demonstração carrega um [DXF fictício](../examples/topography.dxf) de 10/12/2026 e um [CSV de controlo](../examples/topography-controls.csv) de 11/12/2026. A origem é (50000, 150000) m, com rotação e ajuste Z nulos, cotas absolutas, zero do piso Ground a 125 m e raio de 8 m.

| Layer | Seleção | Geometria do ensaio |
| --- | --- | --- |
| COTAS | Pontos cotados | Seis POINT com Z |
| CURVAS | Curvas de nível | LWPOLYLINE a 125,400 m e POLYLINE 2D a 124,600 m |
| TALUDE | Linhas de quebra | POLYLINE 3D com cota variável |
| LEGENDA | Ignorar | Texto de anotação |

O mapa mostra 15 vértices, 16 triângulos, curvas a verde, a quebra a laranja e controlos interiores a roxo. Mude TALUDE para **Curvas de nível** e volte a pré-visualizar para confirmar o bloqueio por cota variável. Reponha **Linhas de quebra**. O Studio seleciona **TIN nativa** ao carregar o DXF. Os seis pontos coincidentes e as três interpolações verificam a cobertura da grelha proposta. A superfície existente conserva os 16 triângulos. Compare o [resultado em .arq](../examples/terrain-tin.arq) com a [descrição da TIN](./terrain.md).

Para reproduzir o ensaio da versão anterior, escolha **Grelha amostrada** antes de aplicar e volte a pré-visualizar. Na grelha de 3 × 3 o desvio vertical máximo ao longo das linhas é 83,33 mm. Num modelo novo com a mesma origem, cota zero e recuo nulo, experimente 13 colunas e 3 linhas. Neste ensaio as linhas coincidem então com as colunas e o desvio nas linhas desaparece.

### Preparar a entrega do topógrafo

1. No ZWCAD, exporte em DXF de texto com coordenadas de modelo, em m, cm ou mm. Conserve o original. Use UTF-8 para nomes acentuados. Peça ao topógrafo o referencial planimétrico e altimétrico, a data e os pontos de controlo reservados. Um texto com uma cota pode estar deslocado da posição medida.
2. Escolha o DXF em **Levantamento atual**. Use **Cabeçalho** para ler $INSUNITS (4, 5 ou 6). Se estiver ausente ou for zero, selecione a unidade. Confirme a data, a origem em metros, rotação e ajuste em **Levantamento anterior e alinhamento**. Confirme se as alturas são absolutas ou relativas. A importação topográfica é independente da pré-visualização CAD e do limite cadastral.
3. Classifique apenas as layers pretendidas. Na mesma layer pode selecionar pontos e linhas separadamente. Separe curvas e quebras em layers distintas. Use POINT com Z explícito, LWPOLYLINE com elevação no grupo 38, POLYLINE 2D com elevação no grupo 30 do cabeçalho, POLYLINE 3D com Z por vértice ou LINE com Z nas duas extremidades. São aceites linhas abertas e fechadas. As curvas têm cota constante ao milímetro.
4. Para um talude ou muro selecione as linhas de topo e de pé com posições XY distintas. A superfície admite uma altura por XY. Corrija cotas contraditórias, segmentos degenerados e cruzamentos sem nó comum no desenho de origem. Nos encontros, a altura do vértice deve ser compatível com a interpolação do segmento. Para arcos ou entidades inclinadas fora do plano XY de referência, prepare segmentos retos em coordenadas mundiais. Não há leitura de DWG binário, cotas de blocos, textos, splines ou geometria em papel.
5. Em **Controlos independentes**, carregue um XYZ ou CSV separado com data e unidade próprias no mesmo referencial. Os controlos não entram na construção da rede triangular irregular (TIN). O importador rejeita coincidências com vértices do levantamento. Confirme a independência das medições em campo.
6. Pré-visualize e descarregue o relatório JSON. Reveja a cobertura, os desvios e as quantidades antes de aplicar. O relatório conserva as revisões, a seleção, os vértices locais em mm e as ligações por índices de base zero. Guarde-o com o DXF e os controlos. Em **TIN nativa**, o .arq recebe posições, cotas, faces e percursos por índices. Os nomes de layers, o alinhamento e os controlos ficam no relatório. Em **Grelha amostrada**, o .arq recebe as cotas interpoladas e pode haver perda de detalhe na representação, nos volumes e no IFC.
7. Após aplicar, abra **TIN · Curvas e linhas de quebra** ou **Curvas de nível da grelha existente**, conforme o modo escolhido. Passe o cursor sobre as curvas para consultar cotas absolutas. Para as ver em 3D escolha a equidistância mínima e mostre a superfície existente ou ambas. O intervalo aumenta automaticamente para limitar a vista a 40 níveis.

### Conferir a superfície

A triangulação de Delaunay com restrições conserva as curvas e quebras como arestas, subdivididas quando há vértices intermédios. Em cada nó da grelha, o raio limita a distância aos vértices com peso na interpolação. A aplicação exige cobertura de todos os nós de uma grelha preexistente. Ao criar uma TIN sem grelha, usam-se diretamente os vértices do levantamento. O raio não recorta triângulos. A TIN importada ocupa o invólucro convexo dos dados e não recorta vazios, a parcela ou áreas sem levantamento no interior. Verifique os triângulos sobre valas e zonas pouco amostradas.

O controlo compara a TIN completa e, se optar pela amostragem, também a grelha existente reconstruída. Δ é a cota da superfície menos a observação, ao milímetro. O RMS exclui os pontos exteriores. O ajuste nos próprios vértices e o desvio nas linhas medem a perda de representação na grelha. Nenhum destes indicadores certifica a precisão do levantamento.

| Controlo | XY local (m) | Δ TIN | Δ grelha |
| --- | --- | ---: | ---: |
| A | 1,5 / 0 | −20 mm | −28 mm |
| B | 6 / 0 | 0 mm | +33 mm |
| C | 12 / 0 | Fora | Fora |
| RMS interior | 2 observações | 14,14 mm | 30,60 mm |

O DXF admite até 8 MiB, 400 000 pares de grupos e 25 000 registos de entidades, incluindo vértices clássicos. O limite é 10 000 vértices únicos selecionados. Em desenhos densos reduza a zona exportada se as verificações de interseção excederem 10 milhões de comparações. O orçamento de amostragem inclui os controlos.

## Comparar dois levantamentos XYZ e CSV

Abra [Terrain.arq](../examples/terrain.arq) no Arqon Studio. Em **Terreno → Terreno e redes enterradas → Importar levantamento**, escolha **Usar exemplo CSV**. Este botão carrega dois levantamentos fictícios e preenche o alinhamento. O projeto só é alterado quando escolher **Aplicar levantamento**.

Para reproduzir o ensaio manualmente, use os dois ficheiros seguintes.

| Data de observação | Ficheiro | Unidade |
| --- | --- | --- |
| 2026-09-10 | [topography-2026-09-10.xyz](../examples/topography-2026-09-10.xyz) | Selecionar m |
| 2026-12-10 | [topography-2026-12-10.csv](../examples/topography-2026-12-10.csv) | Cabeçalho |

1. Selecione o CSV como levantamento atual. Abra **Levantamento anterior e alinhamento** e escolha o XYZ anterior. Introduza as datas da tabela.
2. Use X = 50000 m e Y = 150000 m para a origem. Mantenha a rotação e o ajuste vertical a zero. Selecione cotas absolutas. Neste projeto o piso Ground está à cota 125 m.
3. Escolha um raio de 2 m. Clique em **Pré-visualizar**. O centro da grelha fica sem apoio e o botão para aplicar permanece desativado.
4. No exemplo, o terreno é um plano conhecido. Com 8 m de raio, há oito vértices medidos e um interpolado. A variação de altura é +100 mm nos nove vértices. A escavação passa de 21 para 30,24 m³ e o aterro de 21 para 13,44 m³.
5. Exporte o **Relatório JSON** antes de aplicar. Confirme a alteração e guarde o .arq. O Studio mantém a superfície proposta, a grelha e as redes. O relatório e os ficheiros originais ficam separados do modelo.

## Preparar dados do gabinete

Use texto UTF-8. Cada linha contém um ponto. As linhas vazias e as iniciadas por # ou // são ignoradas. Os exemplos seguintes mostram dois formatos aceites.

```text
Ponto;Norte (m);Este (m);Cota (m)
A;149993;49998;125,500
B;149993;50004;125,000
C;150007;50010;124,500
```

```text
49998 149993 125.400
50004 149993 124.900
50010 150007 124.400
```

- Sem cabeçalho, respeite a ordem X Y Z e selecione m, cm ou mm em cada ficheiro. Com cabeçalho, use X/Y/Z, Este/Norte/Cota, M/P/Altitude ou Easting/Northing/Elevation. Colunas extra exigem um cabeçalho inequívoco.
- Use ponto decimal quando a vírgula separa colunas. Para a vírgula decimal prefira ponto e vírgula ou tabulação. Não use separadores de milhares.
- A origem representa a posição do zero do projeto nas coordenadas do levantamento, em metros. A rotação indica o ângulo do eixo X local no referencial de entrada, positivo no sentido anti-horário. Para obter coordenadas locais, o importador subtrai a origem e aplica a rotação inversa.
- O ajuste vertical, em metros, soma-se a Z. Em modo absoluto é também descontada a cota do piso de referência. Os dois ficheiros devem partilhar o mesmo referencial, alinhamento e modo vertical. Não há deteção automática do sistema geodésico nem reprojeção de latitude e longitude.
- Depois do arredondamento ao milímetro, pontos XY coincidentes com a mesma altura contam uma vez. Cotas divergentes na mesma posição bloqueiam a importação. Confirme os pontos de controlo antes de interpretar diferenças entre épocas.

## Criar um terreno

Sem um bloco terrain, escolha **TIN nativa** para iniciar ambas as fases com a mesma triangulação. Para uma grelha, selecione o piso, a cota absoluta do seu zero, as dimensões da grelha e o recuo ao retângulo envolvente dos pontos. Escolha também os objetivos de recobrimento e afastamento. A grelha é regular e as duas superfícies começam iguais. Modele a proposta depois da importação. Se o limite do levantamento for irregular, reveja os cantos e o recuo. Um recuo reduz a área modelada.

## Interpretar a pré-visualização

Os pontos pequenos representam observações locais. Verde indica uma coincidência direta com um vértice, laranja indica interpolação e uma cruz indica ausência de suporte. As etiquetas mostram Z relativo ao piso, em milímetros. Passe sobre os vértices para consultar coordenadas e variação.

Para XYZ e CSV, o motor procura apoio dentro do raio indicado. Usa uma medição coincidente, interpolação linear entre pontos opostos ou um triângulo local que contém o vértice. Não extrapola para além do suporte dos pontos. Não reconhece automaticamente muros, quebras de declive ou vazios interiores. Um raio excessivo pode ligar margens de uma vala ou lados de um muro. Confirme os dados de campo.

Sem ficheiro anterior, a comparação usa as cotas existentes do projeto, se disponíveis. Com duas datas, compara apenas vértices com apoio em ambas. Os volumes comparam o modelo antes e depois de atualizar o levantamento atual, mantendo a proposta. O erro quadrático médio (RMS) compara as observações interiores com a superfície reconstruída. Um erro nulo nos próprios pontos não valida a precisão do levantamento.

Cada ficheiro XYZ ou CSV admite até 1 MiB e 10 000 pontos. São necessários pelo menos três pontos não colineares. Cada eixo da grelha admite 2 a 64 vértices. O produto do número de vértices pelo total de pontos únicos das duas épocas não pode exceder 10 milhões.

## SDK e Codex

```ts
import { previewTerrainSurvey } from '@areabranca/arqon'

const preview = await previewTerrainSurvey(source, {
  text: csv,
  date: '2026-12-10',
  previous: { text: xyz, date: '2026-09-10', unit: 'm' },
  origin: [50000, 150000],
  vertical: 'absolute',
  radiusM: 8
})
console.log(preview.report)
// Depois da revisão, passe o texto atual para detetar edições concorrentes.
const nextSource = preview.apply(currentSource)
```

O MCP aceita as mesmas observações em read_project com a opção terrainSurvey numa grelha existente. Envie o texto dos pontos, sem caminhos locais. O MCP devolve apenas o relatório. O relatório inclui identificadores de revisão, datas, parâmetros, cotas e métodos por vértice. Não é uma assinatura profissional. Para DXF, consulte as layers no SDK antes de enviar a seleção em terrainSurvey.

```ts
import { surveyDxfLayers, previewTerrainSurvey } from '@areabranca/arqon'

console.table(surveyDxfLayers(dxf).layers)
const { report } = await previewTerrainSurvey(source, {
  storage: 'tin', text: dxf, date: '2026-12-10', origin: [50000, 150000],
  vertical: 'absolute', radiusM: 8,
  dxfLayers: [
    { layer: 'COTAS', role: 'points' },
    { layer: 'CURVAS', role: 'contour' },
    { layer: 'TALUDE', role: 'breakline' }
  ],
  controls: { text: csvControls, date: '2026-12-11' }
})
console.log(report.tin?.faces, report.after, report.controls)
```

No SDK e no MCP, indique storage igual a tin para importar a triangulação nativa. Por compatibilidade, a ausência da opção mantém o modo de grelha nos projetos anteriores. Uma TIN existente não se converte implicitamente em grelha. Para uma nova TIN no SDK, create recebe floor, datumM, coverMm e separationMm. O MCP analisa apenas terrenos já declarados.

Consulte também [o guia do terreno e das redes enterradas](./terrain.md).
