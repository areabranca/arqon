# Arqon na Areabranca · decisões de projeto

A primeira prova de adoção é um arquiteto conseguir alterar o mesmo vão várias vezes no Archicad e no Arqon sem perder trabalho. A primeira prova de valor é conseguir explicar ao cliente o que muda, quem precisa de rever a proposta e quais os documentos a atualizar.

## 1 · Sincronização fiável e impacto de alterações

O piloto de vãos já compara uma porta ou janela com a parede anfitriã. Há simulação de conflitos e de Undo. Falta evidência em ambiente de trabalho. A integração LegUp usada nos ensaios é local.

### RC.18.61 · Critério de passagem no Archicad

Usar uma cópia autorizada de um PLN Windows com o add-on compilado para a versão do posto. Gravar versão, unidades, identidade do projeto, GUID do vão e da parede, parâmetros originais, revisão de origem e leitura nativa. Antes de escrever, reler os três estados (última base comum, proposta e estado atual). Bloquear escrita com documento trocado, identidade ambígua, revisão desatualizada ou parâmetros não suportados.

1. Repetir dez ciclos com uma janela e depois uma porta. Alternar a origem da edição, fechar e reabrir o projeto e repetir o mesmo pedido. O segundo pedido deve produzir zero escritas.
2. Alterar manualmente um parâmetro alheio à proposta e confirmar a sua preservação. Alterar a mesma largura dos dois lados e exigir uma decisão. Eliminar, recriar ou trocar o anfitrião e confirmar o bloqueio.
3. Interromper a ligação após a escrita. Reler antes de repetir. Verificar Undo e reabertura. Atualizar a base comum só após confirmar o resultado nos dois lados.
4. Registar tempos, propostas, confirmações, erros e diferenças por ciclo. Exigir zero duplicados, perdas silenciosas e alterações fora do âmbito. O arquiteto valida o resultado. Só depois alargar a lotes e a outras classes.

### Caso executável na RC.18.60

Após compilar o SDK, executar na raiz do repositório

```sh
node tools/opening-impact.mjs examples/garden-study.arq Ground.View 3.6
```

O exemplo mantém a ombreira inicial e a altura de 1,50 m. A largura passa de 2,40 para 3,60 m. A abertura aumenta 1,80 m² e a área líquida da parede diminui na mesma medida. A área da sala mantém-se. Área envidraçada, custo e capacidade da verga continuam desconhecidos. O JSON inclui as duas revisões, o texto candidato, os elementos alterados e nove pedidos de verificação. É uma proposta local para um vão. Nenhuma decisão é registada automaticamente no LegUp.

### RC.18.62 · Da proposta à revisão aprovada

Construir dependências por elemento e versão. Distinguir alteração medida, dependência demonstrada, hipótese a rever e informação ausente. Ligar a janela à sala, à parede, à verga, à caixa de estore e aos pormenores térmicos. Procurar mobiliário e pontos elétricos na faixa alterada. Sem geometria ou evidência suficiente, pedir verificação. Invalidar apenas vistas, plantas, cortes, alçados, mapas e apresentações que dependam da alteração. Regenerar derivados e comparar com um documento de controlo que deve permanecer válido.

Cada tarefa LegUp deve incluir projeto, revisão base e proposta, elemento, localização, responsável nominal, ação sugerida, evidência, prazo e verificação de fecho numa revisão posterior. Uma chave por proposta, elemento e motivo evita tarefas duplicadas. Rever item a item, recalcular o conjunto aceite e pedir nova aprovação se a revisão mudou. Guardar o autor, a data e o conteúdo apresentado ao cliente.

### RC.18.63 · Briefing, alternativas e decisões

Manter uma base aprovada imutável. Criar três alternativas com a mesma origem. Relacionar cada requisito com espaços, elementos, prioridade, critério verificável e decisão. Comparar primeiro requisitos obrigatórios, depois preferências. Uma alternativa sem dados suficientes fica por avaliar. A apresentação fixa as revisões do modelo, documentos e preços que o cliente viu.

## 2 · Qualidade arquitetónica

Ver o [estudo comparativo](quality.md) e a [proposta de elementos físicos e redes](native-elements.md).

Comparar três plantas com os mesmos pressupostos. Começar pelo percurso entrada–cozinha, separação social, privada e de serviço, acessibilidade, folgas do mobiliário e ligação sala–jardim. Mostrar percursos, distâncias e pontos de conflito em planta. Avaliar privacidade, orientação, luz natural, implantação e terreno quando houver informação sobre vizinhos, cotas e obstruções. Distinguir exposição solar de uma simulação de iluminação natural.

Para estudar menos 20 m², quantificar reduções por espaço, citar a exigência que cada alternativa preserva ou compromete e voltar a testar circulação e mobiliário. Comparar quantidades e preços datados. Se nenhuma opção cumprir o briefing, explicar o impedimento.

## 4 · Reabilitação

Reservar já identidade persistente, fase, proveniência e confiança da medição. Preservar a versão anterior dos elementos modificados. Distinguir existente a manter, demolir, alterar, novo e por confirmar. Associar levantamento, fotografia e nuvem de pontos. Testar plantas de existente, demolição e construção e reconciliar quantidades sem contar duas vezes um elemento alterado.

## 5 · Licenciamento em Portugal

Partir do piloto de Santa Maria da Feira. Cada conclusão deve ter município, fonte oficial, artigo, data de vigência, pressupostos, cálculo, questões em aberto e revisor. Verificar áreas, implantação, afastamentos, envolvente permitida, perfis, alçados de rua e acessibilidade. Gerar peças com convenções portuguesas e uma memória descritiva só com dados verificados. Uma regra sem fonte atual fica pendente.

## 6 · Coordenação técnica

Usar o conflito fundação–coletor como primeiro ensaio de tarefa com localização e nova verificação. Aplicar o mesmo ciclo a eletricidade, iluminação, águas, AVAC, tetos falsos, estrutura, pormenores, manutenção e comparação IFC. Uma tarefa fechada no LegUp continua a exigir evidência de resolução no modelo.

## Perguntas para a reunião de projeto

Comparar com a última apresentação, listar requisitos por satisfazer, materiais sem aprovação, desenhos desatualizados e decisões que bloqueiam a fase. Identificar poupanças com base em preços verificáveis. Cada resposta deve abrir a evidência correspondente e indicar o que falta para o arquiteto decidir.
