# Licenciamento de arquitetura em Portugal

**Revisão nacional de 1 de janeiro de 2027** · Edificação, implantação e movimentos de terras. Sem município, prédio ou procedimento individual identificado.

## Preparar um processo no Studio

1. Abra [Licenciamento.arq](../examples/licensing.arq) ou um projeto compilável e escolha **PT → Preparar processo**. Também pode usar **Alt+K** e pesquisar por **memória descritiva**. Confirme a operação com o técnico responsável. Há cinco opções para este ensaio nacional, incluindo pedido de informação prévia de tipo 1 ou de tipo 2 para edificação, licença de edificação na fase de arquitetura, comunicação prévia de edificação e licença autónoma de remodelação de terrenos.
2. Indique o município, o início do procedimento e a data do ato a preparar. Nos processos anteriores à transição indique a fase documentada a 1 de outubro. Sem enquadramento temporal confirmado, a lista apresenta apenas os controlos internos. A consulta de datas e as marcações temporárias em **Licenciamento · Portugal** continuam separadas das evidências de acessibilidade.
3. Preencha identificação, programa, enquadramento local, superfícies e preços. Ao mudar de concelho, volte a indicar zonamento, regras, condicionantes e justificação. Reveja também morada, prédio e pressupostos de custo. Abra os avisos e as fontes em cada pré-visualização.
4. **Descarregar 4 documentos** gera um ZIP local com os dados da pré-visualização. **Aplicar ficha ao rascunho** insere ou substitui uma linha JSON `// @licensing` no texto. É uma ação independente. Os dados por aplicar são temporários e podem perder-se ao mudar de painel ou de fonte. A ficha pode conter dados pessoais. Reveja o texto antes de partilhar o projeto.
5. Confira o identificador da revisão candidata nos quatro ficheiros. Corrija a fonte ou a ficha e volte a gerar as peças quando os dados mudarem. Alterações feitas nos ficheiros Office ficam fora do modelo. A entrega depende da revisão, da preparação dos formatos finais e da assinatura dos intervenientes.

| Ficheiro | Como rever |
| --- | --- |
| 01-Memoria.docx | Verifique identificação, programa, implantação, organização por piso e contexto territorial. Complete os campos entre parênteses retos. O PIP de tipo 1 usa o texto sucinto. |
| 02-Quadro.xlsx | Confira o prédio, as áreas por piso, implantação, alturas, fogos, estacionamento, superfícies por uso e índices. As áreas geométricas seguem a projeção e as envolventes do modelo a partir da cota zero. Distinguir a área impermeabilizada equivalente, ponderada pelos coeficientes em `@parcel`, da área física. Confirme as definições regulamentares e os desdobramentos por edifício e parcela do [anexo V, n.º 9, alínea h)](https://diariodarepublica.pt/dr/detalhe/portaria/320-2026-1153698591). |
| 03-Estimativa.xlsx | Reveja o subtotal dos artigos com preço. Os valores de origem são fixos e podem incluir preços por volume em camadas medidas por área. Preencha os preços em branco pela unidade da linha para recalcular o subtotal. A estimativa por área usa a área bruta geométrica, o preço de referência com fonte declarada e os adicionais. É independente do subtotal. Não somar os dois valores. Confirmar omissões, impostos, taxas e âmbito contratual. Para caves e remodelação de terrenos o cálculo por área fica suspenso. |
| 04-Instrucao.xlsx | Reveja peça, condição e fundamento com a equipa. Atualize responsável, ficheiro, versão e estado. O quadro e os custos do PIP de tipo 1 destinam-se ao estudo interno. A lista não verifica a existência dos anexos nem substitui impressos oficiais. |

No exemplo fictício, a parcela tem 324 m², a implantação mede 120 m² e a área bruta geométrica soma 240 m². O ensaio de 1 250 €/m² produz 300 000 € sem IVA nem encargos urbanísticos. A simulação BD assinala um índice de utilização acima da referência. Não há localização real, orçamento validado ou prova de zonamento.

### Perfis municipais

- **Santa Maria da Feira.** Conferir os [formulários](https://cm-feira.pt/web/guest/atendimento/formularios?inheritRedirect=true) e as [plantas municipais](https://cm-feira.pt/pt/web/guest/pdm). A comparação parcial com a [2.ª revisão do PDM](https://diariodarepublica.pt/dr/detalhe/aviso/30853-2026-1205178971) depende da data, do âmbito, da parcela e da evidência `@pdm`. Verifique a transição do plano. Uma simulação continua identificada como tal.
- **Porto.** A ficha orienta a revisão da [instrução municipal](https://www.cm-porto.pt/urbanismo/urbanizacao-e-edificacao), do [Código Regulamentar](https://diariodarepublica.pt/dr/detalhe/regulamento/1222-2025-944874377) e da [adaptação do PDM](https://diariodarepublica.pt/dr/detalhe/aviso/14529-2025-920793088). Confirme o regulamento consolidado, a cartografia e os riscos no local. O perfil é documental, sem cálculo automático de limites urbanísticos.
- **Outros municípios.** Registe em **Enquadramento local** os instrumentos vigentes, os artigos, o formulário, o canal e a data de consulta. O texto acompanha a memória e o controlo municipal da lista. Verifique sempre o fundamento de requisitos adicionais. Divergências com `@pt` ou `@pdm` suspendem as comparações locais automáticas.

### Integração no SDK

`readLicensing(source)` lê a ficha ou sugere o município declarado. `await prepareLicensing(source, compile, settings)` devolve medições, avisos, fontes, texto, lista, custos e as revisões da fonte e da proposta. `licensingEdit(source, settings)` devolve uma edição para revisão humana. A ficha do exemplo documenta os campos mínimos. Os procedimentos usam `licence`, `notice`, `pip1`, `pip2` ou `terrain`. As datas usam o formato AAAA-MM-DD e a fase pode ser `unknown`, `preliminary` ou `later`. Sem ficha o procedimento sugerido é a licença de edificação. Não se deduz a via legal a partir da geometria.

## Qual a redação a consultar?

1. **Procedimento.** A entrada em vigor geral da reforma do RJUE passou para 1 de outubro de 2026. A norma transitória abrange os procedimentos iniciados depois dessa data e os anteriores ainda em saneamento e apreciação liminar nessa data. Nestes últimos, verificar os atos indispensáveis à adaptação. Nos restantes, recuperar o regime anterior e conferir as exceções. O Studio remete um início no próprio dia da transição para confirmação. Nulidade e caducidade exigem análise separada. Ver [DL 108/2026, art. 12.º](https://diariodarepublica.pt/dr/detalhe/decreto-lei/108-2026-1128002421), [Retificação 29-A/2026/1](https://diariodarepublica.pt/dr/detalhe/declaracao-retificacao/29-a-2026-1152696606) e [DL 155-B/2026, art. 2.º](https://diariodarepublica.pt/dr/detalhe/decreto-lei/155-b-2026-1153967387).
2. **Ato e impressos.** Para os atos abrangidos pela reforma, a [Portaria 320/2026/1, arts. 4.º e 5.º](https://diariodarepublica.pt/dr/detalhe/portaria/320-2026-1153698591) substituiu as Portarias 71-A e 71-B de 2024. Desde **29 de dezembro de 2026**, ler a base com a [Portaria 588/2026/1, arts. 2.º a 4.º](https://diariodarepublica.pt/dr/detalhe/portaria/588-2026-1207374461). Conferir os anexos em conjunto. As reticências mantêm as disposições anteriores correspondentes. Para pendentes, distinguir a peça já entregue, a notificação recebida e a nova junção. Evitar aplicar retroativamente os novos impressos a todo o processo.
3. **Regulamentação técnica.** A revogação global do RGEU depende da entrada em vigor do diploma técnico sucessor. O calendário do Orçamento do Estado de 2027 prevê, até ao fim do primeiro trimestre, o piloto da plataforma eletrónica e a aprovação da estrutura do Código da Construção. Esse calendário, por si, não determina a cessação do RGEU nem impõe um portal único. Ver [DL 108/2026, arts. 8.º e 13.º, n.º 2](https://diariodarepublica.pt/dr/detalhe/decreto-lei/108-2026-1128002421) e [Lei 71-D/2026, arts. 203.º e 386.º](https://diariodarepublica.pt/dr/detalhe/lei/71-d-2026-1208661855).

## Aplicação a uma moradia

| Conferir | Ação da equipa |
| --- | --- |
| Antecedentes e responsabilidade | Identificar a operação anterior válida e eficaz ou a dispensa de título à data. Verificar no termo do autor a articulação com planos, loteamento ou informação prévia, quando aplicáveis. [RJUE, art. 2.º, al. r)](https://diariodarepublica.pt/dr/detalhe/decreto-lei/108-2026-1128002421) e [alteração dos modelos e anexo VII, I](https://diariodarepublica.pt/dr/detalhe/portaria/588-2026-1207374461). |
| Levantamento e implantação | Se mudar a topografia ou a implantação, conferir o levantamento georreferenciado, cotado e acompanhado de termo. Para edificação, verificar a escala 1:200 e a representação do espaço público envolvente. Preparar a implantação sobre o levantamento exigível, identificando materiais e superfícies permeáveis e impermeabilizadas. [Anexo V, n.os 7 e 8](https://diariodarepublica.pt/dr/detalhe/portaria/320-2026-1153698591). |
| Arquitetura | Para a licença de edificação, conferir plantas, alçados e cortes a 1:50 ou 1:100. Nos cortes, identificar os dois perfis do terreno, continuidade nos prédios vizinhos, níveis, soleira e acessos ao estacionamento. Verificar também pormenores e restantes peças. [Anexo V, n.º 25, al. b)](https://diariodarepublica.pt/dr/detalhe/portaria/320-2026-1153698591). |
| Custos e ruído | No n.º 25, atualizar a estimativa global da obra. Manter o estudo acústico com o cenário atual e o proposto. A alínea i) deixou de exigir o termo próprio desse estudo. A alteração tem âmbito específico. Conservar os demais termos aplicáveis. [Redação de dezembro, anexo V, n.º 25, als. f) e i)](https://diariodarepublica.pt/dr/detalhe/portaria/588-2026-1207374461). |
| Especialidades | Conferir com o engenheiro a integração da escavação e da contenção periférica na estabilidade, conforme a obra. Verificar a fase de apresentação. [Anexo V, n.º 26, al. a), i)](https://diariodarepublica.pt/dr/detalhe/portaria/320-2026-1153698591). |

### Terras e início dos trabalhos

Distinguir as escavações integradas na edificação de uma operação autónoma de remodelação de terrenos. **Quando o ato for uma licença para remodelação de terrenos**, incluir o projeto de execução e rever a estimativa global, além dos restantes elementos do [anexo V, n.º 32 da portaria de base](https://diariodarepublica.pt/dr/detalhe/portaria/320-2026-1153698591), com as [alíneas d) e f) atualizadas](https://diariodarepublica.pt/dr/detalhe/portaria/588-2026-1207374461). Uma vala desenhada em Arqon não determina o procedimento aplicável.

Na antecipação de trabalhos em obra sujeita a licença, verificar a via do [art. 81.º do RJUE, n.os 1, 3 e 5](https://diariodarepublica.pt/dr/legislacao-consolidada/decreto-lei/1999-34567875). Após aprovação da arquitetura, esta via requer pedido próprio, caução de reposição do terreno, projeto ou plano pertinente e deferimento. Confirmar o limite de profundidade pelo piso mais baixo e conservar no local a notificação do deferimento. Uma sapata pode ultrapassar essa profundidade. O mapa de volumes e a aprovação da arquitetura, por si, não autorizam o início.

### Ficheiros preparados no ZWCAD e no Arqon

Conferir o [anexo VI, n.os 1 e 8, atualizado](https://diariodarepublica.pt/dr/detalhe/portaria/588-2026-1207374461) com os [n.os 2 a 7 e a anterior alínea c), agora d)](https://diariodarepublica.pt/dr/detalhe/portaria/320-2026-1153698591).

- Preparar escritos A4 em PDF/A. Nos desenhos, usar PDF/A ou uma alternativa admitida, incluindo DWFx, DXF, DWG ou formato aberto equivalente nas condições legais.
- Exportar os desenhos diretamente da aplicação vetorial. Testar pesquisa de texto, camadas, unidades, escala e uma dimensão conhecida. Conferir índice, paginação, legendas, datas e assinaturas eletrónicas qualificadas dos autores.
- Juntar à implantação o DWG cotado e georreferenciado. Se exigível, incluir a folha dos índices e parâmetros em ODS, XLS ou XLSX. O IFC é facultativo e complementar.
- Na Areabranca, validar o PDF/A antes da assinatura e confirmar a integridade e validade dos ficheiros finais. O modelo local, a importação DXF, as capturas e o IFC4 de coordenação não demonstram por si estes requisitos.

## Ressalvas

- Apoio informativo, sem aconselhamento jurídico ou certificação de conformidade. A análise nacional não abrange o regulamento municipal, os planos locais, o loteamento, as servidões ou adaptações regionais de um imóvel concreto.
- A seleção de datas no Studio orienta a pesquisa. Não calcula prazos nem valida os documentos ou as assinaturas.

## Verificações sugeridas

- Confirmar operação, município, fase e datas pelos documentos do processo, incluindo o fundamento concreto de pedidos municipais adicionais. Consultar o [art. 2.º, n.os 3 a 7](https://diariodarepublica.pt/dr/detalhe/portaria/320-2026-1153698591).
- Antes de entregar, verificar alterações posteriores ao corte desta revisão, o diploma técnico sucessor, os impressos, o canal municipal e a versão final das peças.

**Fontes utilizadas**

- [RJUE consolidado](https://diariodarepublica.pt/dr/legislacao-consolidada/decreto-lei/1999-34567875), [DL 108/2026](https://diariodarepublica.pt/dr/detalhe/decreto-lei/108-2026-1128002421), [Retificação 29-A/2026/1](https://diariodarepublica.pt/dr/detalhe/declaracao-retificacao/29-a-2026-1152696606) e [DL 155-B/2026](https://diariodarepublica.pt/dr/detalhe/decreto-lei/155-b-2026-1153967387).
- [Portaria 320/2026/1](https://diariodarepublica.pt/dr/detalhe/portaria/320-2026-1153698591), [Portaria 588/2026/1](https://diariodarepublica.pt/dr/detalhe/portaria/588-2026-1207374461) e [Lei 71-D/2026](https://diariodarepublica.pt/dr/detalhe/lei/71-d-2026-1208661855).
