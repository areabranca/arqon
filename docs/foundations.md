# Fundações e atravessamentos · RC.18.69

Abra [Foundations.arq](../examples/foundations.arq) no Studio. Em **Construção → Fundações e atravessamentos**, selecione **EastWall** e o furo **EastBore**. O Explorador também permite saltar para a declaração no ficheiro. A vista 3D mostra o furo e a manga. O desenho de pormenor compara a envolvente da instalação com a secção disponível.

## Porque é que a segunda saída desaparece?

O respiro Stack tem 160 mm de diâmetro. O furo também tem 160 mm, mas a manga ocupa 10 mm de cada lado. Sobram apenas 140 mm úteis. No exemplo, os eixos coincidem e a folga radial é (140 − 160) / 2 = −10 mm. A passagem Link mantém as duas zonas ligadas à saída Grille.

| Ensaio no muro nascente | Folga radial | Saídas alcançáveis em cada zona |
| --- | ---: | --- |
| Modelo original | −10 mm | Grille |
| Furo de 220 mm com a mesma manga | +20 mm | Grille e Stack |
| Centro deslocado de 4,00 m para 4,05 m após o aumento | −30 mm | Grille |

1. Experimente 900 mm. O editor rejeita o furo que ultrapassa o muro de 800 mm de altura e preserva o modelo.
2. Experimente 220 mm e aplique. Confira o novo diâmetro útil de 200 mm. Em **Desvãos sanitários**, verifique as duas saídas.
3. A selagem é uma decisão independente. No exercício, marque-a para simular a declaração abaixo. Num projeto real, confirme primeiro o pormenor. Guarde uma cópia para comparar as revisões.

```arq
opening EastBore host EastWall at (4 m,-600 mm) diameter 220 mm sleeve 10 mm sealed
```

## Modelar no ficheiro .arq

Declare foundation no edifício, depois dos pisos e antes de qualquer split que a referencie. Identifique o piso com floor e escreva todos os member antes dos opening. Use at para o canto mínimo e size para as dimensões X, Y, Z. As cotas Z são relativas ao piso. Os tipos são pad (sapata isolada), strip (sapata contínua), beam (viga de fundação), raft (ensoleiramento) e retaining (muro de contenção).

Cada elemento admite um único eixo de perfuração. Em axis x indique o centro em (Y,Z), em axis y use (X,Z) e em axis z use (X,Y). As coordenadas pertencem ao referencial do piso. O furo circular atravessa toda a espessura. Evite tangências, interseções com o contorno e furos sobrepostos. sleeve indica espessura radial. waterproof assinala a necessidade de rever a proteção contra a água e sealed regista a selagem declarada.

No [desvão](./crawlspace.md), split divide um retângulo pelo eixo de uma viga, muro ou sapata contínua que atravessa o vão em toda a altura e extensão. Mude o X de Divider de 3,85 para 3,65 m. A largura de West passa de 4,00 para 3,80 m. As áreas de estudo incluem as meias espessuras. Use grade no respiro para substituir a cota exterior geral nesse ponto.

## Ler o relatório

Use foundations(model) no SDK ou peça ao Codex o campo foundations de read_project. Compare members, holes, crossings e overlaps com crawlspaces. Teste o pedido «Identifica o atravessamento que impede Stack de comunicar com o exterior. Indica o diâmetro útil e as verificações ainda pendentes, sem alterar o projeto.»

| Estado | O que rever |
| --- | --- |
| missing | Não foi encontrado um furo compatível com o percurso. |
| partial | O troço interceta a peça sem atravessar ambas as faces no eixo previsto. |
| undersized | A instalação excede o diâmetro útil. |
| misaligned | A secção seria suficiente com os eixos alinhados. |
| fits | Há espaço geométrico. Reveja estrutura, manga, partilha entre redes e selagem. |

A verificação usa caixas conservadoras, o desvio nas duas faces e a inclinação do troço. Para condutas retangulares usa o círculo circunscrito. Confirme contactos de canto, curvas e troços divididos dentro da peça. O modelo não abre furos automaticamente.

O mapa de quantidades desconta cilindros analíticos por peça e mede mangas pelo comprimento atravessado. O IFC representa os furos por IfcOpeningElement e as mangas por IfcPipeSegment. A discretização circular pode introduzir pequenas diferenças de volume. Reveja as sobreposições entre peças antes de somar volumes. Não há união automática dos sólidos.

As dimensões são ilustrativas. A conectividade não determina o caudal. A verificação não dimensiona fundações ou armaduras, não representa o perfil completo do terreno e não comprova estanquidade ou segurança estrutural.
