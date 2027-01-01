# Arqon RC.18.66 · Redes pluviais e tubos de queda

## Experimentar no Studio

Abrir **Downpipes.arq → Construção → Rede de águas pluviais**. O ficheiro correspondente no repositório é [route-installation.arq](../examples/route-installation.arq). O exemplo é sintético. Mostra alternativas de instalação e inclui atravessamentos deliberadamente pendentes de revisão.

1. Escolher o nó **Head**. O tubo Drop desce 2,85 m e tem Ø 110 mm. Com 20 mm de folga radial, ocupa 150 mm numa parede de 300 mm. O corte horizontal mostra o diâmetro e o limite da folga. Mudar a folga para 120 mm e aplicar. A ocupação sobe para 350 mm e o Studio sinaliza falta de espaço.
2. Escolher **R7** para ver CoreDrop, com 3,50 m, na courette Core de 400 × 400 mm. A declaração access indica que o autor prevê um acesso. A respetiva dimensão e utilização precisam de confirmação.
3. Escolher **Edge** para ver Outside, um tubo de queda exterior de 3,51 m da rede de emergência. Em Projeção da rede, alternar entre a planta XY e os alçados XZ e YZ. Selecionar uma linha ou usar o seletor de nós. Alterar a instalação mantém o eixo original. Para deslocar o tubo, editar as coordenadas dos nós na fonte.
4. Selecionar **R6** e simular uma obstrução. Repetir em **Spill**. Desobstruir ambos no fim. O cenário fica na cópia local do modelo.

| Simulação | Principal | Emergência | Sem saída |
|---|---:|---:|---:|
| Livre | 72 m² | 0 m² | 0 m² |
| R6 obstruído | 54 m² | 18 m² | 0 m² |
| R6 e Spill obstruídos | 54 m² | 0 m² | 18 m² |

Os 72 m² incluem 48 m² de cobertura e 24 m² do pátio. A rede contém 14 troços, seis mudanças de modo ou suporte e 34,66 m de eixos medidos entre ligações. A medição inclui os percursos de emergência. Os resultados da tabela representam a área com percurso disponível. Não garantem capacidade hidráulica.

## Declarações nativas

O excerto seguinte pertence ao interior do bloco stormwater Twin. Head e Base são nós do mesmo piso. Os dois têm de existir antes do troço. O suporte Ground/Front identifica a parede e o piso.

```arq
node Head bend at (1500 mm, 0 mm, 2900 mm)
node Base bend at (1500 mm, 0 mm, 50 mm)
pipe Drop from Head to Base diameter 110 mm mount embedded Ground/Front clearance 20 mm
```

Declarar primeiro os pisos e elementos físicos, incluindo catchment. Em seguida, declarar as courettes antes das redes que as utilizam. Dentro de stormwater, colocar os nós, os tubos, os detalhes das caixas e, por fim, blocked e rain, se aplicáveis. Os ralos R6 e R7 são referências aos índices de saída da cobertura Twin. A descarga de emergência identifica o índice protegido através de protects. Os diâmetros e as folgas estão em unidades de comprimento. A chuva manual usa mm/h.

| Modo por troço | Interpretação |
|---|---|
| `mount embedded Ground/Front` | Embutido numa parede. Verifica largura total, posição do eixo, extensão vertical e interferências com vãos. |
| `mount shaft Core` | Dentro de um volume técnico declarado por serviceShaft. Verifica limites e sinaliza a falta de acesso declarado. |
| `mount external` | Exterior. Verifica interseções com limites dos compartimentos e elementos modelados. |
| `mount buried` | Enterrado. Compara o topo da envolvente com a cota zero do edifício. A confirmação do recobrimento exige o perfil do terreno. |
| `mount unspecified` | Localização construtiva pendente. Usado na migração quando o projeto anterior não define este dado. |

Cotas dos nós, entradas, saídas e caixas são locais ao piso da bacia. A posição de serviceShaft está no referencial do edifício. O volume parte do canto inferior mínimo e size define largura, profundidade e altura. O modelo conserva as coordenadas físicas e os identificadores em routingMm.

**Drenagem simples.** [native-drainage.arq](../examples/native-drainage.arq) usa roofSheet para a membrana reta independente e drainage para inclinação, ponto baixo, caleira, saída e tubo exterior gerado. As inclinações são percentagens. A escolha de modo por troço pertence a stormwater. A drenagem simples ainda não liga automaticamente a caleira à rede de caixas.

**Redes.** [native-gullies.arq](../examples/native-gullies.arq) inclui caixas de visita, retenção de sedimentos, sumidouro com grelha e cotas de soleira dos ramais. [native-rainfall.arq](../examples/native-rainfall.arq) conserva o cenário @rainfall separado. A edição detalhada do cenário continua no painel de chuva. A VMC, o abastecimento e a eletricidade ainda não consomem este novo modelo de troço.

## Migração

```sh
npm run build:ts
node tools/audit-directives.mjs examples/gullies.arq
node tools/migrate-routing.mjs examples/gullies.arq
node tools/migrate-routing.mjs examples/gullies.arq rede-nova.arq
node dist/sdk/language-cli.js "$PWD/rede-nova.arq"
```

Sem destino, o comando escreve uma pré-visualização na saída normal. Com destino, cria apenas um ficheiro novo. A migração chama o conversor de elementos físicos para os anfitriões, converte @stormwater e @drainage e inclui a membrana reta correspondente. As restantes membranas continuam a usar o formato anterior. Mantém os identificadores dos nós e cria identificadores Run_ seguidos do nome do nó de origem. Exige nomes compatíveis com a gramática, comprimentos em milímetros inteiros e uma fonte autónoma. Projetos com @fieldReview exigem uma cópia de trabalho sem a revisão profissional.

O conversor compara o IFC com data fixa, medições, percursos, malhas e resultados antes de escrever. A edição visual recompõe o bloco nativo afetado e pode substituir expressões por valores literais. Rever as diferenças antes de aceitar. Nenhuma operação publica ou atualiza o LegUp.

## Coordenação e limites

A deteção geométrica usa o raio mais a folga e caixas envolventes conservadoras. É uma primeira verificação para paredes ortogonais, compartimentos, lajes, coberturas planas, vigas, pilares e vãos. Limites retangulares podem assinalar falsos positivos em polígonos e vazios. Um conflito de instalação não invalida por si só o percurso hidráulico. Não são abertos rasgos ou furos automaticamente. A posição dentro da espessura bruta não demonstra que o tubo cabe na camada disponível, que o isolamento é contínuo ou que a intervenção estrutural é aceitável.

O IFC conserva os segmentos e acrescenta RouteId, Mount, RouteHost quando aplicável e Clearance em metros para troços com instalação definida. A courette é um volume de coordenação no Studio. Não é exportada como um espaço IFC autónomo. O MCP read_project devolve routingMm e routeReview. O relatório thermal contém os cálculos completos. Para reconstituir JSON de confiança usar restorePhysical e fornecer a fonte se existirem diretivas complementares.
