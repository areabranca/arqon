# Importação e reconciliação de levantamentos · RC.18.72

## Experimentar em dois minutos

Abra [Terrain.arq](../examples/terrain.arq) no Arqon Studio. Em **Terreno → Terreno e redes enterradas → Importar levantamento**, escolha **Usar exemplo**. Este botão carrega dois levantamentos fictícios e preenche o alinhamento. O projeto só é alterado quando escolher **Aplicar levantamento**.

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

Sem um bloco terrain, selecione o piso, a cota absoluta do seu zero, as dimensões da grelha e o recuo ao retângulo envolvente dos pontos. Escolha também os objetivos de recobrimento e afastamento. A grelha é regular e as duas superfícies começam iguais. Modele a proposta depois da importação. Se o limite do levantamento for irregular, reveja os cantos e o recuo. Um recuo reduz a área modelada.

## Interpretar a pré-visualização

Os pontos pequenos representam observações locais. Verde indica uma coincidência direta com um vértice, laranja indica interpolação e uma cruz indica ausência de suporte. As etiquetas mostram Z relativo ao piso, em milímetros. Passe sobre os vértices para consultar coordenadas e variação.

O motor procura apoio dentro do raio indicado. Usa uma medição coincidente, interpolação linear entre pontos opostos ou um triângulo local que contém o vértice. Não extrapola para além do suporte dos pontos. Não reconhece automaticamente muros, quebras de declive ou vazios interiores. Um raio excessivo pode ligar margens de uma vala ou lados de um muro. Confirme os dados de campo.

Sem ficheiro anterior, a comparação usa as cotas existentes do projeto, se disponíveis. Com duas datas, compara apenas vértices com apoio em ambas. Os volumes comparam o modelo antes e depois de atualizar o levantamento atual, mantendo a proposta. O erro quadrático médio (RMS) compara as observações interiores com a superfície reconstruída. Um erro nulo nos próprios pontos não valida a precisão do levantamento.

Cada ficheiro admite até 1 MiB e 10 000 pontos. São necessários pelo menos três pontos não colineares. Cada eixo da grelha admite 2 a 64 vértices. O produto do número de vértices pelo total de pontos únicos das duas épocas não pode exceder 10 milhões.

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

O MCP aceita as mesmas observações em read_project com a opção terrainSurvey numa grelha existente. Envie o texto dos pontos, sem caminhos locais. O MCP devolve apenas o relatório. O relatório inclui identificadores de revisão, datas, parâmetros, cotas e métodos por vértice. Não é uma assinatura profissional. O SDK inclui sampleContourLines para amostrar polilinhas já descodificadas. A leitura direta de curvas DXF está prevista para a fase seguinte.

Consulte também [o guia do terreno e das redes enterradas](./terrain.md).
