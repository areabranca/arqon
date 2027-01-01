# Terreno e redes enterradas · RC.18.71

Abra [Terrain.arq](../examples/terrain.arq) no Studio. O exemplo usa cotas fictícias e objetivos de coordenação escolhidos para o ensaio. Há uma colisão entre o abastecimento Supply e o dreno Ring, dois conflitos independentes na rede pluvial e um respiro abaixo do terreno proposto.

## Comparar duas revisões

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

## Definir as superfícies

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
