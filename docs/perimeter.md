# Impermeabilização de fundações e drenagem periférica · RC.18.70

Abra [Perimeter.arq](../examples/perimeter.arq) no Arqon Studio. Este exemplo de coordenação representa duas frentes do edifício. As dimensões são fictícias. O nome Ring identifica o dreno, sem pressupor que este contorna todo o edifício.

## Rever uma junta no Studio

1. No **Explorador**, procure **Return**. Abra **Construção → Impermeabilização e drenagem periférica**.
2. O aviso identifica uma sobreposição de 0 mm entre Screen, no muro, e Return, na sapata. As faces partilham uma aresta de 6 m.
3. No exercício, introduza 100 mm em **Sobreposição** e escolha **Aplicar**. A área aumenta 6 × 0,10 = 0,60 m². Guarde outra cópia do modelo para comparar.
4. Selecione **Ring**. Confira o corte da vala, o perfil longitudinal e a entrada norte da caixa J. As cotas no perfil referem-se ao eixo. A escala vertical está ampliada.

| Medição no exemplo | Original | Após edição |
| --- | ---: | ---: |
| Membrana com sobreposições | 55,76 m² | 56,36 m² |
| Tubo drenante | 11,35 m | 11,35 m |
| Brita | 0,932 m³ | 0,932 m³ |
| Geotêxtil | 13,62 m² | 13,62 m² |

## Descrever a proteção de uma face

Dentro de foundation, escreva as membranas depois das [aberturas técnicas](./foundations.md) e antes dos drenos. Cada membrana cobre uma face inteira da peça indicada em host. Escolha west, east, south, north, bottom ou top. Declare previamente o material.

```arq
membrane Screen host Wall face west material EPDM thickness 4 mm
membrane Return host Foot face west material EPDM thickness 4 mm join Screen lap 100 mm
```

O modelo calcula o comprimento comum das faces de suporte. Uma ligação join aponta para uma membrana anterior. Dois cantos coincidentes sem comprimento comum não formam uma junta. A área líquida desconta os furos normais à face. A quantidade inclui as sobreposições declaradas sobre arestas comuns. A geometria mostra as faces sem duplicar a espessura na junta.

| Aviso | O que verificar |
| --- | --- |
| uncovered | Peça com waterproof sem qualquer membrana declarada |
| gap ou unjoined | Faces ligadas sem aresta comum ou faces contíguas sem ligação explícita |
| noLap ou lapRange | Sobreposição nula ou área de sobreposição superior à de uma das faces |
| seal ou sleeve | Furo sem selagem declarada ou sem manga |
| port | Piso, alinhamento, face ocupada, diâmetro ou cota de entrada na caixa |
| fall | Troço horizontal ou ascendente, numerado a partir de 1 |
| blocked ou outfall | Obstrução declarada ou percurso sem descarga identificada |

## Ligar o dreno à rede pluvial

```arq
perimeterDrain Ring diameter 100 mm gravel 100 mm geotextile
  path [(-1200 mm,6 m,-240 mm),(-1200 mm,-450 mm,-310 mm),
        (3500 mm,-450 mm,-380 mm),(3500 mm,-650 mm,-390 mm)] to Twin/J
```

O percurso usa coordenadas do piso, em ordem de escoamento. A referência Twin/J identifica a rede e uma caixa de visita com geometria box. O último troço chega perpendicularmente, em planta, ao centro de uma face livre. No exemplo, J está em Y = −1000 mm e tem 700 mm de lado. A face norte fica em Y = −650 mm. O eixo termina em Z = −390 mm e a geratriz inferior nominal fica a −440 mm.

Experimente alterar −650 para −651 mm. A entrada deixa de coincidir com a face. Reponha o valor e acrescente `blocked [Silt]` depois da última caixa, antes de fechar stormwater. O percurso nominal J → Silt → Main continua identificável, mas a obstrução exige revisão. A existência de um destino não confirma a passagem de água.

## Quantidades e troca

A secção de estudo é quadrada. O lado soma o diâmetro exterior e duas vezes a espessura radial de brita. O volume de brita desconta o cilindro do tubo. O geotêxtil envolve quatro lados. Os cálculos seguem o comprimento inclinado de cada troço, sem correções nas curvas, desperdícios ou sobreposições do tecido.

O SDK expõe perimeterReview(model). No MCP, peça ao Codex «Lê perimeter em read_project e lista as juntas pendentes, a cota de entrada de Ring e quaisquer bloqueios até à descarga». Consulte também foundations para a revisão estrutural dos furos. O IFC4 representa as membranas por IfcCovering e os tubos por IfcPipeSegment. A brita e o geotêxtil seguem como propriedades dos troços.

A análise cobre apenas as faces e ligações declaradas. Não verifica o fecho integral da envolvente, a adequação da sobreposição ao produto, a permeabilidade do terreno, a admissibilidade da descarga, o caudal adicional na rede, a capacidade hidráulica ou a estanquidade. Registe a revisão técnica separadamente.
