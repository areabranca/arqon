# RC.18.62 · Impacto de decisões e LegUp

O LegUp mantém o histórico oficial. Ao atualizar o modelo pelo fluxo habitual, o LegUp cria a versão. O Arqon lê exportações locais, compara versões existentes e prepara decisões e tarefas. Não faz pedidos HTTP, não cria versões, não atribui tarefas remotas e não altera o ficheiro de origem através do MCP.

## Experiência no Studio

Abre **DecisionImpact.arq → IA → Vão da sala + tomada**. Compara o original e a proposta. Desmarca Ground.Far para conservar a cota da tomada distante. A seleção é recompilada antes de ficar disponível para aprovação. Uma seleção que não compila não substitui a proposta anterior. Usa Rejeitar para descartar tudo.

Indica o responsável e escolhe **Exportar seleção · LegUp JSON** para registar a decisão localmente. O botão Aprovar aplica ao editor apenas as operações selecionadas. O JSON é um registo de trabalho sem autenticação. Cabe ao LegUp confirmar a identidade, permissões e aprovação formal.

O exemplo é sintético. A janela cresce de 2,40 m para 3,60 m, mantendo 1,50 m de altura. A área do vão aumenta 1,80 m². A área líquida da parede diminui 2,136 m² com os descontos do peitoril e da caixa de estore. A camada de bloco perde 0,4272 m³. Ao preço de demonstração de 100 €/m³, a diferença é −42,72 €. O orçamento total continua por apurar. Faltam cotações de caixilharia, vidro, estore e outros trabalhos.

## Comparar o que o LegUp já guardou

Na raiz do repositório, após npm run build:ts, usa uma exportação local no formato de extensions/archicad/legup-export.example.json ou no formato normalizado arqon.legup.v1. A exportação deve identificar o projeto, versão atual, IDs únicos, textos completos e SHA-256 dos bytes UTF-8. O limite é de 100 versões e 4 MiB. A identificação da versão atual vem do LegUp. A ordem no vetor não tem significado.

```sh
node tools/impact.mjs compare extensions/archicad/legup-export.example.json DEMO r1
```

O último argumento é a versão de referência, por exemplo a última apresentada ao cliente. Sem um segundo ID, o destino é a versão atual. Para comparar duas versões históricas indica ambos os IDs. Não se presume que a anterior tenha sido aprovada.

## Reproduzir o ensaio

Extrai o exemplo LegUp para uma pasta case62 na raiz. Os nomes r6 e r7 representam versões fictícias de uma exportação, não versões a criar.

```sh
node tools/impact.mjs preview case62/Base.arq case62/Request.json
node tools/impact.mjs decide case62/Base.arq case62/Request.json case62/Selection.json
node tools/impact.mjs link case62/Before.json DEMO62 r6 case62/Decision.json
node tools/impact.mjs compare case62/After.json DEMO62 r6 r7
node tools/impact.mjs verify case62/After.json DEMO62 r6 case62/Decision.json
```

- **preview** valida uma proposta de operações sobre a revisão original. O MCP propose_changes devolve a mesma análise no campo impact.
- **decide** verifica o autor declarado, a revisão da proposta completa e a decisão explícita sobre cada operação. Recalcula o subconjunto aceite. Uma rejeição total não gera tarefas.
- **link** recalcula o pacote a partir da versão original, verifica o projeto e exige que a versão atual ainda seja a base. Guarda o resultado junto do pedido de alteração. Uma integração futura terá de confirmar novamente a versão no momento da gravação.
- **compare** lê os modelos. A comparação cobre as entidades do fluxo de revisão do SDK. Não comprova igualdade integral de dois projetos BIM. Alterações apenas a comentários podem mudar a revisão sem alterar geometria.
- **verify** exige uma versão atual diferente da base. Compara o texto aceite com o modelo atual pela revisão Arqon, normalizando fins de linha. Uma divergência exige nova revisão, mesmo quando a geometria parece equivalente.

## Contrato de troca v1

A anotação opcional `// @legup {"project":"DEMO62"}` associa o projeto. Para link e verify é obrigatória na fonte da proposta. Não escrever o número da versão automática na fonte. O ID do LegUp identifica o evento guardado. A revisão Arqon identifica o conteúdo. Duas versões podem ter o mesmo texto.

Em `arqon.legup.decision.v1`, request.revision é a base, decision.proposal é a proposta completa e result.proposal identifica o texto efetivamente selecionado. result.tasks contém rascunhos com chave determinística por projeto, revisão base, revisão selecionada, alvo e responsabilidade. Usar essa chave para evitar duplicados. O alvo identifica Piso.Elemento ou drawing:ID. Os nomes de responsáveis vêm de @study.responsible, por prioridade alvo_função, função e alvo. Um responsável omisso permanece por atribuir.

Cada comentário `// @deliverable {"id":"A101","kind":"plan","dependsOn":["Ground.View"]}` declara dependências de uma planta, corte, alçado, mapa ou apresentação. Os valores de kind são plan, section, elevation, schedule e presentation. stale indica uma dependência afetada, unknown indica referências incertas e unaffected aplica-se apenas às dependências declaradas. O Arqon não abriu desenhos externos nem regenerou ficheiros. Sem registo, a cobertura documental é desconhecida.

A análise detalhada incide em vãos identificáveis nos dois modelos. O grafo relaciona o vão com a parede, compartimentos, estore, peitoril e pontos elétricos próximos. A triagem de proximidade usa uma margem de 0,30 m em planta e altura sobre os dois estados. Proximidade não comprova interferência. Estrutura, uso, conforto, térmica, orçamento e apresentação exigem revisão humana.

O último argumento opcional de verify é um ficheiro JSON com uma lista de evidências. Cada entrada requer key da tarefa, project, version do LegUp, revision atual do Arqon, reviewer e reference. Uma referência é uma declaração do revisor. Não é uma validação automática do documento. O estado evidence-recorded regista a referência sem encerrar a tarefa. Referências duplicadas, de outra versão ou de tarefas desconhecidas são recusadas.
