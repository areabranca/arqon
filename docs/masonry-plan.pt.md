# RC.18.53 · Estrutura porticada e alvenaria de preenchimento

Especificação inicial do piloto. Consultar a [implementação e os limites da RC.18.53](masonry.md).

## Decisões de modelação

Separar a estrutura resistente, a função da parede e a composição das camadas. O arquiteto pode trocar o tipo de tijolo ou o isolamento sem deslocar os pilares. O projetista de estruturas pode alterar uma viga e rever as paredes afetadas antes de aplicar a alteração.

| Objeto | Dados e comportamento previstos |
|---|---|
| Pórtico | Pilares e vigas com ID próprio, piso, eixos, secção, cotas, material e responsável. Reutilizar os elementos estruturais existentes. |
| Preenchimento | Pano associado a um vão do pórtico. Definir os limites laterais, a base, a face inferior da viga ou laje e as folgas declaradas. |
| Parede resistente | Função explícita e independente. Nunca deduzir a função resistente pela espessura ou pela escolha do tijolo. |
| Unidade de alvenaria | Tipo de tijolo, fabricante ou referência opcional, comprimento, altura, espessura, juntas e aparelho. Distinguir tijolo cerâmico convencional e bloco térmico. |
| Camada | Espessura, posição, material e regra de continuidade junto à estrutura. Permitir que o revestimento ou isolamento passe pela frente dos pilares e das vigas. |
| Caixa de ar | Espaço vazio com espessura própria e estado de ventilação declarado. Mantém a geometria sem gerar volume de material adquirido. |
| Isolamento | Separar EPS (esferovite) e XPS. Permitir posições e espessuras distintas. Documentar propriedades e origem de cada produto. |

## Composições para o primeiro piloto

Ordem do exterior para o interior. Cada solução é configurável. A lista serve para testar a representação e não prescreve soluções para obra.

- Parede simples com reboco exterior, tijolo cerâmico e estuque.
- Parede simples com bloco térmico e acabamentos.
- Parede simples com isolamento exterior em EPS ou XPS e continuidade definida na face do pórtico.
- Parede dupla com dois panos independentes e caixa de ar.
- Parede dupla com isolamento intermédio e caixa de ar residual explícita, incluindo a variante sem vazio residual.

## Geometria e quantidades

1. Preservar os eixos e IDs do pórtico. Definir a referência da parede pelo eixo ou por uma das faces.
2. Intersetar cada camada com o volume real dos elementos que a interrompem. Deduzir a união das interseções, incluindo portas, janelas e vergas, apenas uma vez.
3. Separar a modulação de cada pano, as peças cortadas e as juntas. Manter as quantidades teóricas separadas dos desperdícios definidos pelo autor.
4. Assinalar interseções de vãos com elementos resistentes. Nunca cortar automaticamente a estrutura para acomodar uma janela.
5. Mostrar no Studio a sequência estrutura → panos → isolamento → acabamentos, com cortes, vista explodida e seleção individual. Exportar pilares e vigas separados das paredes em IFC.

## Teste de aceitação

Usar uma fachada de ensaio de 6,00 × 3,00 m. Dois pilares de bordo com 0,25 m de largura e uma viga superior de 0,40 m ocupam o plano do preenchimento. Uma janela de 1,20 × 1,50 m fica integralmente dentro do vão livre. Ignorar folgas e vergas adicionais nesta conta.

| Medição | Resultado esperado |
|---|---:|
| Área bruta | 18,00 m² |
| Vão entre pilares e sob a viga | 5,50 × 2,60 = 14,30 m² |
| Pano de preenchimento após descontar a janela | 12,50 m² |
| Isolamento exterior contínuo sobre o pórtico, descontando só a janela | 16,20 m² |

Se a viga aumentar para 0,50 m, o preenchimento passa para 11,95 m². O isolamento contínuo mantém os 16,20 m². Repetir com dois panos, conferir as quantidades por camada e verificar a estabilidade dos IDs no Studio, no IFC e no relatório MCP.

O modelo atual de alvenaria mantém a compatibilidade. A migração para uma parede associada ao pórtico deve ser explícita e apresentar as diferenças antes da confirmação.
