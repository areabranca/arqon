# Terreno e redes enterradas · RC.18.75

Abra [Terrain.arq](../examples/terrain.arq) no Studio. O exemplo usa cotas fictícias e objetivos de coordenação escolhidos para o ensaio. Há uma colisão entre o abastecimento Supply e o dreno Ring, dois conflitos independentes na rede pluvial e um respiro abaixo do terreno proposto.

## Plataformas de implantação e taludes

Abra [Terrain-Grading.arq](../examples/terrain-grading.arq) no Studio e escolha **Plataformas** na vista 3D. Pode também premir **Alt+K** e pesquisar por **aterro**, **taludes** ou **muros de suporte**. Para começar com um levantamento, pesquise **Importar levantamento**, selecione a [TIN nativa](./topography.md) e reveja as cotas, as unidades e os controlos independentes.

1. Escolha **House** ou **+ Nova plataforma**. Defina o canto sudoeste, largura segundo X, profundidade segundo Y e cota relativa ao piso, em metros. Confirme a cota absoluta apresentada. A plataforma é horizontal e retangular.
2. Em **Escavação** e **Aterro** indique quantos metros avança na horizontal por metro de desnível. Por exemplo, 2 corresponde a 2H para 1V. O intervalo admitido é de 0,01 a 100. Os valores iniciais do formulário servem para explorar uma hipótese.
3. Para substituir um talude por um muro, indique a espessura em milímetros no lado respetivo. Deixe os restantes lados em branco. O contorno laranja identifica a plataforma na vista **Proposto**.
4. Escolha **Pré-visualizar**. Compare os volumes totais antes e depois e observe a planta das alterações. Castanho assinala escavação e verde assinala aterro face à proposta de base. A vista 3D mantém a versão atual até escolher **Aplicar plataforma**. Editar o formulário ou a fonte invalida a pré-visualização.
5. Para suprimir uma plataforma, escolha **Rever remoção**, confirme o efeito nos volumes e aplique apenas se pretender alterar o rascunho. Antes de guardar, verifique a concordância dos taludes, a drenagem, os respiros e o recobrimento das redes.

### Ensaio com uma moradia

O exemplo usa uma TIN fictícia com 168 m², uma plataforma de 8 × 6 m e um muro de 250 mm a poente. A cota do piso é 125,000 m. Os valores da tabela são volumes geométricos em relação ao levantamento.

| Alternativa | Cota absoluta | Escavação | Aterro | Altura máxima exposta do muro |
| --- | ---: | ---: | ---: | ---: |
| Proposta de base igual ao levantamento | — | 0 m³ | 0 m³ | — |
| Plataforma a −0,100 m | 124,900 m | 11,784 m³ | 3,416 m³ | 0,500 m |
| Plataforma a −0,200 m | 124,800 m | 16,015 m³ | 1,512 m³ | 0,600 m |

Na última alternativa a modelação atinge o limite do levantamento. O volume termina nesse limite. Confirme as cotas para além da área estudada antes de escolher uma solução.

### Declaração no .arq

Dentro de `terrain`, escreva cada `pad` após `proposed` e antes de `buried`. Para editar no formulário, deixe cada declaração isolada, sem comentários entre os seus campos. Pode repetir `retain` uma vez por lado.

```arq
pad House at (0 m,0 m) size (8 m,6 m) level -100 mm cut 2 fill 2 retain west thickness 250 mm
```

O levantamento em `existing` conserva os pontos, triângulos, curvas e linhas de quebra. A lista `proposed` mantém a proposta de base. Ao criar uma TIN nova a partir do levantamento, as duas listas começam iguais. Se já existir uma proposta em grelha, confirme as suas cotas antes de introduzir plataformas. A grelha tem de ficar toda dentro da TIN para modelar plataformas sobre as duas superfícies.

### Como interpretar os cálculos

- O programa recorta as faces onde mudam o plano da plataforma, os planos dos taludes ou a superfície de base. Em cada ponto limita a cota de base ao intervalo entre os taludes de aterro e escavação. Nos cantos usa a maior distância perpendicular aos lados, o que dá arestas diagonais. Este método pode afetar áreas afastadas em relevo muito irregular. Reveja a mancha na planta.
- Cada muro interrompe o talude nesse lado e acompanha a diferença entre as duas cotas, incluindo os retornos nos extremos. A espessura desenvolve-se para o exterior. Um troço sem desnível não gera sólido. O perfil das redes considera a cota mais baixa na descontinuidade.
- São admitidas até 16 plataformas com nomes distintos, alinhadas pelos eixos locais, dentro da superfície. O SDK e o Studio rejeitam a interseção de áreas modeladas e a invasão de plataformas vizinhas. Uma proposta com mais de 100 000 faces requer simplificação.
- Os totais do projeto resultam da integração da diferença entre a superfície final e a existente. Cada triângulo é separado pela linha onde a diferença muda de sinal. O relatório `terrain.pads` em `read_project` mede a intervenção de cada plataforma sobre a proposta de base. Se já havia movimentos de terra, estes valores não se somam diretamente aos totais. `edge` identifica uma intervenção que chega ao limite com desnível.
- O mapa de quantidades separa escavação, aterro e volume exposto dos muros. O IFC4 inclui a superfície proposta triangulada e cada lado com muro como IfcWall. Os volumes de terras não descontam o sólido dos muros nem incluem fundações, decapagem, empolamento ou compactação. As alturas são geométricas. A solução exige revisão geotécnica, estrutural e de drenagem.

## Terreno TIN nativo

Abra [Terrain-TIN.arq](../examples/terrain-tin.arq) no Studio. É o resultado do [exemplo DXF](./topography.md) com a opção **TIN nativa**. Em **Terreno → Terreno e redes enterradas** selecione **Existente** e abra **TIN · Curvas e linhas de quebra**. As duas curvas a verde e a linha de quebra a laranja estão na fonte. A vista 3D mostra-as mesmo sem o DXF. O seletor de equidistância acrescenta curvas calculadas a partir dos triângulos. Estas linhas auxiliares não alteram a malha.

### Escrever uma superfície

Este fragmento usa quatro vértices e uma aresta de cumeada entre os vértices 1 e 3. As posições e cotas são locais ao piso. A curva está à cota absoluta de 126 m.

```arq
terrain Site {
  floor Ground datum 125 m cover 200 mm separation 100 mm
  tin {
    points [(0 m,0 m),(1 m,0 m),(1 m,1 m),(0 m,1 m)]
    faces [(0,1,3),(1,2,3)]
    contour [1,3]
    breakline [0,1,2]
  }
  existing [0 m,1 m,0 m,1 m]
  proposed [0 m,0 m,0 m,0 m]
}
```

- **points** guarda XY. **existing** guarda uma cota Z por vértice, na mesma ordem. **faces** usa índices a partir de zero. O compilador orienta as faces para cima. Ao reabrir o projeto, o Arqon usa os triângulos declarados sem voltar a triangular.
- Cada **contour** ou **breakline** liga dois ou mais índices por arestas da malha. A curva exige uma cota existente constante. A linha de quebra admite variações. Para fechar um percurso repita o primeiro índice no fim.
- A TIN tem um único contorno simples, que pode ser côncavo, sem ilhas nem vazios. Cada XY da TIN de base tem uma única altura por fase. Para um muro existente represente o topo e o pé em posições distintas. São admitidos até 10 000 vértices e 20 000 faces, sujeitos ao limite global de 256 KiB do projeto expandido.
- Sem eixos **x** e **y**, **proposed** segue as mesmas posições e faces. Pode alterar as alturas propostas sem perder as curvas do levantamento. O exemplo acima tem 1 m² em planta, 2/3 m³ de escavação e nenhum aterro. Uma reimportação com posições, ordem dos vértices ou triangulação incompatíveis fica bloqueada para proteger a proposta.
- Quando há uma grelha proposta anterior, **x** e **y** ficam antes de **tin**. Apenas **proposed** usa os eixos e a diagonal da grelha. A TIN conserva todas as posições e alturas do levantamento. O modo de grelha original, sem **tin**, continua disponível.

### Comparar as fases

Com topologia comum, o cálculo integra a diferença de cotas em cada triângulo e separa as parcelas positivas e negativas. Com uma proposta em grelha, recorta cada triângulo da TIN pelas células e diagonais da proposta antes de integrar. Os volumes cobrem apenas a interseção das duas superfícies. Confira as áreas existente, proposta e comparada em terrainReview. Uma área sem cobertura não contribui para os volumes. Os perfis de redes também são subdivididos nas arestas da TIN.

No exemplo DXF, a cota existente no ponto local (3 m, 0 m) é 125,350 m. A proposta mantém a cota de 124,900 m. Em 168 m² comuns, a TIN dá 41,055 m³ de escavação e 16,380 m³ de aterro. O modo de grelha amostrada de 3 × 3 dá 40,361 m³ e 15,161 m³, respetivamente. A diferença resulta da representação da superfície existente. As medições usam os mesmos volumes da análise do terreno.

### IFC4

Cada fase segue como IfcGeographicElement com IfcTriangulatedFaceSet aberto. As curvas e quebras declaradas seguem também em dois conjuntos de IfcAnnotation, quando presentes, com IfcPolyline 3D em metros e colocação relativa ao piso. A cota absoluta do zero fica na propriedade FloorDatum. PlanArea refere-se a cada fase e ComparisonArea à área comum. Verifique a visibilidade das anotações no recetor. Mesmo que o programa as oculte, as arestas mantêm-se nos triângulos da superfície existente.

## Comparar duas revisões em grelha

1. No Explorador, procure **Supply** e abra **Construção → Terreno e redes enterradas**. Também pode abrir esta vista no separador **Terreno** quando o modelo tem uma grelha.
2. Alterne entre terreno existente, proposto e ambos. O castanho representa o existente e o verde o proposto. O perfil compara sempre os dois. As alturas estão ampliadas.
3. No campo **Cota do eixo (mm)**, altere −330 para −800 e aplique. O editor altera o Z dos pontos da rede horizontal. Para traçados inclinados ou declarações em várias linhas, edite o código.
4. No respiro Grille, substitua `mount direct` por `mount external top 400 mm`. Confira a saída em **Desvãos sanitários** e guarde uma cópia.

| Verificação | Modelo original | Após as duas alterações |
| --- | ---: | ---: |
| Recobrimento mínimo de Supply | 185 mm | 655 mm |
| Afastamento entre Supply e Ring | −79,47 mm | Acima do objetivo de 100 mm |
| Base do respiro em relação ao terreno | −580 mm | +420 mm |
| Avisos entre troços | 3 | 2 |

Os dois avisos restantes envolvem Ring. Há interseção com Run_West e apenas 7,66 mm livres até Run_Foot. Consulte também o recobrimento mínimo de cada troço. O número de avisos entre troços não inclui os avisos de recobrimento ou os respiros. A revisão ilustra duas alterações locais e continua pendente de coordenação.

## Definir as superfícies em grelha

Declare um único bloco terrain no edifício, depois dos pisos. O exemplo usa o canto inferior esquerdo da grelha em (−2 m, −7 m). Não precisa de coincidir com a origem do edifício.

```arq
terrain Site {
  floor Ground datum 125 m cover 200 mm separation 100 mm
  x [-2 m,4 m,10 m]
  y [-7 m,0 m,7 m]
  existing [400 mm,-100 mm,-600 mm,
            400 mm,-100 mm,-600 mm,
            400 mm,-100 mm,-600 mm]
  proposed [-100 mm,-100 mm,-100 mm,
            -100 mm,-100 mm,-100 mm,
            -100 mm,-100 mm,-100 mm]
  buried Supply water diameter 90 mm path [(-900 mm,-2.5 m,-330 mm),(-900 mm,-200 mm,-330 mm)]
}
```

- **floor** identifica o piso de referência. **datum** indica a cota absoluta do seu zero. Aqui, −100 mm corresponde a 124,90 m. Confirme a referência altimétrica do levantamento. O valor não atribui um sistema de coordenadas geográficas.
- **x** e **y** têm entre 2 e 64 coordenadas estritamente crescentes por eixo. O espaçamento pode variar. Para cada Y, preencha os Z por ordem crescente de X. As duas listas têm exatamente X × Y alturas relativas ao piso.
- **buried** recebe o identificador, o tipo water, sewer, power, data, gas ou other, o diâmetro exterior e até 64 pontos do eixo em coordenadas locais. São admitidos até 64 traçados. **cover** e **separation** são objetivos definidos pelo autor.
- O perfil acompanha a distância acumulada ao longo do eixo 3D. A verificação usa a superfície proposta menos a cota do eixo e metade do diâmetro. Um valor negativo indica que o topo nominal do tubo ultrapassa a superfície.

## Interpretar os cálculos

Cada célula divide-se pela diagonal do menor X e Y para o maior X e Y. O motor interpola as cotas nos triângulos e verifica os extremos dos troços e as interseções com a grelha e as diagonais. Fora da grelha, os valores ficam por determinar. Se o percurso sair da grelha, o mínimo apresentado refere-se apenas à parte conhecida.

No exemplo, a superfície existente desce 1 m ao longo de 12 m. A proposta horizontal corta a existente a meio. Cada cunha mede 6 × 14 × 0,50 / 2 = 21 m³. A integração separa os dois sentidos mesmo dentro do mesmo triângulo. O saldo zero não elimina a movimentação de terras. O cálculo cobre a grelha inteira, sem descontar edifícios, escavações locais ou valas, e sem fatores de empolamento ou compactação.

A profundidade da fundação mede-se verticalmente até à base da peça. O painel indica o intervalo sob a sua planta e a cota absoluta da base. A grelha proposta prevalece sobre grade na saída dos respiros. Fora dela mantém-se a cota manual com aviso no [desvão](./crawlspace.md).

As verificações incluem redes buried, [drenos periféricos](./perimeter.md) e coletores pluviais cuja extremidade está à cota do piso de referência ou abaixo, ou que encontram o terreno proposto. Excluem tubos de queda verticais. A distância mínima 3D entre eixos menos os dois raios indica o espaço livre. A verificação ignora troços consecutivos do mesmo traçado e contactos em nós comuns da mesma rede pluvial. O relatório limita-se aos primeiros 500 conflitos e assinala a truncagem. Não calcula a distância à vala ou à brita. Confirme os [atravessamentos de fundações](./foundations.md) separadamente.

## Entregar ao projetista

Use terrainReview(model) no SDK ou peça ao Codex «Consulta terrain em read_project e indica os troços com recobrimento insuficiente, colisões, áreas sem levantamento e respiros enterrados. Distingue os problemas corrigidos dos que exigem revisão». O relatório usa milímetros nas coordenadas e explicita os volumes em m³. O IFC4 inclui duas superfícies abertas IfcGeographicElement e troços de tubo ou conduta. Confirme a visibilidade das duas fases no programa de destino.

A grelha pode ser introduzida no ficheiro ou criada com [a importação DXF, XYZ e CSV](./topography.md). A análise não inclui validação cadastral ou dimensionamento hidráulico e geotécnico.
