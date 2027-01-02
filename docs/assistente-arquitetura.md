# Alternativas de arquitetura com o Codex

O arquiteto descreve o objetivo, identifica os requisitos que podem ser medidos e escolhe os pressupostos de custo. O Codex propõe alterações à arquitetura. O compilador e os módulos do Arqon verificam cada proposta contra a mesma revisão. A equipa decide quais quer desenvolver.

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
