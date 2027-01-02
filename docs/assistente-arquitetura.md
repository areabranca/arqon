# Alternativas de arquitetura com o Codex

O arquiteto descreve o objetivo, identifica os requisitos que podem ser medidos e escolhe os pressupostos de custo. O Codex propõe alterações à arquitetura. O compilador e os módulos do Arqon verificam cada proposta contra a mesma revisão. A equipa decide quais quer desenvolver.

## Critérios de projeto da Areabranca

Nos postos com a skill `areabranca-arqon`, o Codex consulta a lista da equipa antes de criar ou alterar um projeto. A lista fica em `31_IA/SKILLS/areabranca-arqon/references/criterios-de-projeto.md`, acessível no perfil do Codex através de `~/.agents/skills/areabranca-arqon/references/criterios-de-projeto.md`.

Ao deslocar um quarto, por exemplo, o Codex deve rever a proximidade aos tubos de queda. Uma alteração ao pavimento desse quarto mantém a rede existente. Os critérios orientam as propostas. O arquiteto revê os conflitos com decisões anteriores e as verificações em aberto. O compilador continua a validar o modelo independentemente destas preferências.

Para acrescentar um critério, indique ao Codex em que situações se aplica, o que prefere e como verificar o resultado. Diga explicitamente se deve passar a valer para todo o gabinete. Também pode editar a lista entre os marcadores `<!-- arqon:criterios -->` e `<!-- /arqon:criterios -->`. Use uma linha por critério, no formato `- **SIGLA-01** Texto`, com letras maiúsculas sem acentos e um número único por sigla. Conserve o código ao rever uma preferência. Guarde as exceções específicas na obra.

Em `npm run studio:codex`, cada geração direta e cada refinamento lê a lista local e envia ao Codex os critérios ativos juntamente com o pedido. Mantenha dados privados fora da lista. O servidor rejeita códigos repetidos e marcadores incompletos antes de iniciar o CLI. Sem o ficheiro, o Studio funciona sem as preferências do gabinete. O Studio alojado e a versão offline não leem a pasta local. Ao levar um pedido preparado para o Codex, a aplicação dos critérios depende da skill disponível nesse contexto.

## Poupar créditos de IA

Um dos objetivos principais do Arqon é reduzir o consumo de créditos de IA pelo arquiteto ao longo do projeto. Antes de pedir outra proposta, verifique se a resposta já existe ou se o Studio consegue calcular o que precisa.

| O que pretende saber | Como proceder |
| --- | --- |
| Quanto custa a cozinha que já estudámos? | Retome o estudo e consulte a estimativa global e a variação entre versões. Confirme se outras divisões também mudaram. |
| O que acontece se reduzir o escritório em 25 cm? | Se conhece a dimensão pretendida, altere uma cópia de trabalho no Studio e confira as áreas e quantidades localmente. |
| Já experimentei este pedido sobre B? | Selecione **B → Refinar B com Codex**. Com o campo vazio, veja os resultados existentes para B. Ao repetir o texto do pedido, pode abrir a resposta correspondente sem nova geração. |
| Como posso reorganizar a casa para recuperar espaço? | Escolha uma alternativa e peça ao Codex uma alteração concreta. Identifique as divisões, os limites e os elementos a preservar. |

O Studio consulta apenas o histórico do estudo aberto e verificado. Um pedido com texto diferente ou sobre outra versão é tratado separadamente. Se quiser explorar outra resposta ao mesmo pedido, **Pedir outra solução ao Codex** inicia uma nova geração no modo local.

Abrir, comparar, medir ou voltar a compilar um estudo no Studio não requer uma chamada ao modelo. Gerar uma proposta ou repetir uma tentativa pode consumir créditos. Para avaliar a poupança, registe os pedidos e as repetições necessários para concluir a mesma tarefa e consulte o consumo indicado pela conta quando estiver disponível. O tamanho do texto, por si só, não permite calcular os créditos gastos.

## Experimentar sem enviar dados

Abra **DesignHouse.arq** no Studio e escolha **IA → Codex · Alternativas de arquitetura**. A demonstração inclui a [moradia de ensaio](../examples/design-house.arq), um [programa fictício com três propostas](../examples/design-program.json), uma parcela em Ovar com zonamento simulado, um terreno inclinado, dois pilares e uma viga. As propostas de demonstração são locais e reproduzíveis.

Selecione uma planta para ver as verificações. Escolha **Ver no Studio** para alternar entre a base e as propostas em planta ou em 3D. **Voltar à comparação** recupera a revisão aberta. Descarregue o relatório JSON e, se necessário, o rascunho `.arq` de cada hipótese. O projeto original mantém-se intacto.

Para retomar a comparação, escolha **Descarregar estudo**. Este JSON contém o programa, os pressupostos de custo e as alterações propostas. Guarde em separado a fonte original e as referências utilizadas. Na mesma revisão, volte a associar o IFC e a tabela de cálculo se os tiver usado. Em **Editar programa → Importar briefing ou retomar estudo**, abra o ficheiro `Estudo-….json`. O Studio recalcula as medições sem chamar o Codex. O **Relatório JSON** serve para consultar os resultados.

| Opção | Área bruta de estudo | Estimativa | Resultado a rever |
| --- | ---: | ---: | --- |
| Base | 83,64 m² | 122 096 € | Janela de 2,40 m, inferior à largura pedida |
| A · Casa compacta | 79,54 m² | 116 356 € | Cumpre os três requisitos obrigatórios. O escritório tem 7 m², abaixo da preferência de 9 m² |
| B · Escritório a norte | 83,74 m² | 122 236 € | Escritório de 10 m², janela entre pilares e margem indicativa de 2 764 € |
| C · Sala ampliada | 117,44 m² | 169 416 € | Dois afastamentos, ocupação, custo e interferência da janela com o pilar P2 |

A e B conservam os contactos modelados. Em ambas faltam a altura da fachada e a impermeabilização usadas no cenário municipal. A decisão de avançar exige revisão profissional. Os valores de ensaio não são preços de mercado.

## Refinar uma alternativa

1. Selecione uma proposta na comparação. Em **Refinar B com Codex**, por exemplo, o ponto de partida é a fonte de B. Confira a revisão e os critérios no painel da direita.
2. Escreva o que pretende mudar, o que deve manter e as prioridades a respeitar. A instrução orienta uma única proposta. Os limites do orçamento e os critérios de medição continuam a ser os do programa inicial. Para mudar esses pressupostos, descarregue o estudo e escolha **Editar programa**.
3. Use **Gerar refinamento com Codex** no Studio local ou **Preparar pedido para o Codex** para rever o conteúdo e levar o pedido ao Codex. Na segunda via, importe o JSON recebido ou cole-o e escolha **Validar e comparar**. O pedido inclui o texto da alternativa, os pedidos anteriores do mesmo percurso e dados do projeto. Confirme se os pode partilhar.
4. Selecione a nova planta para ler o impacto face à sua antecessora. A grelha compara as propostas com a mesma fonte original. Um contacto perdido numa etapa anterior pode continuar assinalado mesmo quando o último pedido manteve os apoios dessa etapa.
5. Repita o processo a partir do resultado ou use **Histórico** para voltar atrás e seguir outro caminho. A comparação mostra a base, a alternativa inicial desse percurso, a antecessora e a proposta atual, omitindo colunas repetidas. **Ver no Studio** permite alternar entre as versões apresentadas.

### Experimentar a sequência sem rede

Abra **DesignHouse.arq → IA → Codex · Alternativas de arquitetura**. Selecione **B → Refinar B com Codex → Experimentar exemplo local**. O primeiro [pedido de exemplo](../examples/design-refinements.json) já está preenchido. Depois escolha **Refinar R1 com Codex** e experimente o segundo pedido.

> Recupera 2 m² para a cozinha, mantendo o escritório com 10 m² e a janela da sala entre os pilares. Mostra o efeito no orçamento.

> Volta a ficar abaixo de 125 000 €. Reduz o escritório para 9 m², sem perder a nova cozinha nem alterar a estrutura.

| Versão | Cozinha | Escritório | Área bruta | Estimativa | Margem | Ocupação simulada |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| B | 14 m² | 10 m² | 83,74 m² | 122 236 € | 2 764 € | 37,38 % |
| R1 | 16 m² | 10 m² | 85,74 m² | 125 036 € | −36 € | 38,28 % |
| R2 | 16 m² | 9 m² | 84,69 m² | 123 566 € | 1 434 € | 37,81 % |

O custo estimado de R2 desce 1 470 € face a R1. A preferência de 9 m² ainda é satisfeita. O ensaio usa 1 400 €/m² e 5 000 € fixos, sem IVA, exteriores ou terraplenagens. A margem é indicativa. Continuam por confirmar a impermeabilização, a altura da fachada e a implantação real.

Em **Histórico → Alternativas iniciais**, escolha **C**. No exemplo de refinamento de C, a janela desloca-se 75 cm para poente. A interferência geométrica com o pilar P2 deixa de ser detetada. Os dois afastamentos, a ocupação e o excesso de custo mantêm-se. Reveja as folgas do caixilho e consulte o engenheiro. Os pedidos de exemplo usam respostas locais predefinidas. A alteração livre do texto requer uma resposta nova do Codex.

### Guardar e conferir o percurso

**Descarregar estudo** inclui os pedidos, as respostas e a seleção atual. Guarde este ficheiro com a fonte original. O relatório e os rascunhos servem para consulta e revisão. Trate o estudo como informação do cliente, pois as substituições podem conter excertos do projeto. Ao retomar um estudo, o Studio recompila cada proposta. Uma resposta de outro pedido, versão, programa ou contexto IFC é recusada. Os estudos da versão 18.85 podem ser retomados.

O limite de um estudo é de 12 refinamentos no conjunto dos percursos e 4 MiB por ficheiro. Cada pedido admite 2 000 caracteres e a resposta contém uma proposta com até 64 substituições. Para continuar a partir de um rascunho num novo estudo, conserve o histórico anterior e confirme com a equipa qual a fonte de referência. Os pedidos em linguagem natural podem ser ambíguos. Verifique na planta as condições que não tenham uma medição explícita.

## Gerar novas propostas

1. Abra um `.arq` completo com até 256 KiB. Reúna antes as partes de projetos de equipa. Confira a revisão, os nomes, os eixos e as cotas.
2. Em **IA → Codex · Alternativas de arquitetura**, escolha **Editar programa** se abriu o exemplo. Indique o pedido do cliente e escolha duas a quatro hipóteses.
3. Defina requisitos obrigatórios e preferências. Pode medir a área das divisões, a área de uma divisão, a presença de um espaço e a largura de um vão. Use nomes como `Piso0.Sala` e `Piso0.Vista`. Para um objetivo qualitativo, use verificação manual. O texto livre orienta o Codex. Só os critérios estruturados têm uma medição explícita.
4. Pode importar os requisitos e o estudo de qualidade de um [briefing](briefing.md) em formato `arqon.briefing.v1`. Confirme os identificadores. As aprovações e as versões desse ficheiro ficam fora do novo estudo.
5. Preencha o orçamento, preço indicativo por metro quadrado de área bruta, outros custos, fonte e âmbito. Deixe os campos desconhecidos em branco.
6. Escolha uma das vias abaixo. Confirme se pode partilhar a fonte completa, incluindo os comentários, o programa e os dados de coordenação. Retire previamente os dados confidenciais que não são necessários.

### Studio local com Codex CLI

Use o Codex CLI instalado e autenticado no mesmo computador. Na raiz do repositório, após a configuração inicial, execute o comando seguinte.

```sh
npm run studio:codex
```

Abra o endereço local apresentado no terminal. Em **Gerar com Codex**, o Studio envia o pedido ao CLI, que utiliza o serviço de IA configurado para a sessão. A geração pode consumir a quota da conta. O conector usa [Codex em modo não interativo](https://developers.openai.com/codex/noninteractive/) com resposta JSON estruturada, pasta temporária, sessão efémera e sandbox de leitura. O limite é de três minutos por tentativa. Se uma proposta falhar a compilação, reveja o diagnóstico antes de pedir nova tentativa.

A rota de geração só existe no servidor de desenvolvimento iniciado neste modo e ligado a 127.0.0.1. O Studio alojado e a distribuição offline permitem preparar o pedido e importar a resposta. Abrir o painel e carregar o exemplo não iniciam uma chamada ao Codex.

### Studio offline ou alojado

Escolha **Preparar pedido para o Codex**, reveja o conteúdo e copie o texto ou descarregue o ficheiro. Entregue o pedido ao Codex. Cole a resposta JSON e escolha **Validar e comparar**, ou carregue o ficheiro JSON recebido. Um identificador liga a resposta ao pedido. Se alterar um parâmetro, volte a preparar o pedido.

## O que se mede

- **Programa** · As medições usam os nomes e os valores do modelo compilado. Uma preferência por cumprir é identificada no detalhe. Uma leitura em falta fica pendente. Confirme a circulação e o mobiliário na planta.
- **Parcela e PDM** · O estudo reutiliza `@parcel`, `@pdm` e o contexto de Portugal. Distingue [objetivos da parcela e regras municipais](pdm.md). A fonte das declarações é mantida. Verifique novamente os dados que dependem da solução, como a impermeabilização, as exclusões e a altura da fachada. Um cenário simulado não comprova o zonamento do terreno.
- **Terreno** · O Arqon intersecta a projeção do piso de referência com a grelha ou a TIN existente. Calcula separadamente as partes acima e abaixo de uma plataforma horizontal à cota do piso. A cobertura incompleta impede um total. Estes valores comparam implantações e excluem taludes, folgas, sapatas e valas. Consulte [modelação do terreno](terrain.md) para estudar a terraplenagem executiva.
- **Orçamento** · A estimativa multiplica a área bruta geométrica acima da cota zero pelo preço unitário e soma os outros custos. A margem é o teto menos a estimativa. O subtotal dos artigos com preço e o número de artigos por orçamentar aparecem à parte. Evite contar duas vezes os trabalhos já incluídos no preço de referência.
- **Estrutura** · Compare os contactos, as interferências e os elementos relacionados no [estudo de impacto](impacto-estrutural.md). Para usar um IFC, comece pela [coordenação estrutural](coordination-ifc.md), confirme o alinhamento e escolha **Estudar alternativas com Codex e este IFC**. O pedido inclui os limites de até 150 produtos, os identificadores e a contagem de omissões. O Studio usa a referência completa na verificação. A decisão sobre estabilidade cabe ao engenheiro.

A contagem de conflitos ajuda a localizar problemas. Compare a natureza de cada conflito e as verificações pendentes antes de escolher uma alternativa. Guarde o relatório com os rascunhos para a equipa rever.

## SDK e MCP

O SDK expõe `designRequest(source, program, compile, ifc?)`, `designPrompt(request)` e `compareDesign(source, program, reply, compile, ifc?)`. O último devolve `entries` com as fontes e modelos e `report` com as medições e revisões. O programa do exemplo está em [design-program.json](../examples/design-program.json).

No [MCP](codex.md), envie a `compare_alternatives` o argumento `caseJson` com a serialização de `{format:"arqon.design.v1",source,program}`. Use o `requestId` obtido e acrescente `reply` com esse identificador e uma lista `options`. Cada opção contém `label`, `intent` e até 64 substituições `{before,after}` sobre a fonte original. O texto original tem de ocorrer uma só vez e os intervalos não se podem sobrepor. A segunda chamada devolve o relatório. A referência IFC local fica no Studio. O MCP não carrega ficheiros externos nem aprova alterações.

Para refinar um estudo, o SDK aceita a fonte original e o objeto `arqon.design-study.v1` descarregado no Studio. O exemplo pressupõe que `source`, `study` e a função `compile` já estão disponíveis.

```js
import { reviewDesign, designPrompt } from '@areabranca/arqon'

const review = await reviewDesign(source, study, compile)
const goal = { parentId: 'B', instruction: 'Aumenta a cozinha para 16 m².' }
const request = await review.prepareRefinement(goal)
const prompt = designPrompt(request)

// Após receber a resposta JSON ao pedido, validar sem substituir o estudo anterior.
async function compareReply(reply) {
  const updated = {
    ...study,
    selectedId: request.id,
    refinements: [...(study.refinements ?? []), { ...goal, reply }],
  }
  const result = await reviewDesign(source, updated, compile)
  return result.report.refinements.at(-1).change
}
```

Passe o mesmo quarto argumento `ifc` nas duas chamadas quando existirem referências externas. No MCP sem IFC, envie `{format:"arqon.refine.v1",source,study,goal}` em `caseJson`. Prepare uma opção sobre a fonte devolvida e repita o pedido inicial com `reply` ao nível de `goal`. O campo `report.refinements` do SDK e `refinements` do relatório MCP contêm as diferenças de cada etapa. A lista `options` mantém a avaliação face ao original.
