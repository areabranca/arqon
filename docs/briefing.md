# Briefing, alternativas e aprovações · RC.18.63

## Experimentar

Abre Briefing.arq no Studio. No separador IA, escolhe **Briefing · Comparar alternativas** se o painel ainda estiver fechado. Cada cartão mostra uma versão importada. A vista 3D muda sem substituir a fonte em edição. Voltar repõe o modelo inicial. O caso demonstrativo está em examples/briefing.json.

A opção A foi aprovada em r7. B foi rejeitada em r8. C é a versão mais recente, r9. O objetivo é reduzir 20 m² na soma das áreas dos compartimentos. Em B, o escritório de 7,2 m² fica abaixo do mínimo de 10 m². C cumpre os mínimos e reduz exatamente 20 m². O escritório com 10,8 m² fica aquém da preferência de 12 m². A privacidade face aos vizinhos continua por avaliar. A análise não certifica condições de circulação, privacidade, implantação ou licenciamento.

## Usar versões existentes no LegUp

O LegUp continua a criar e identificar cada versão. Exporta o projeto no formato usado na RC.18.62, com project.code, project.currentRevision e versions, ou em arqon.legup.v1. Os identificadores de versão são tratados como texto. Cada versão inclui o ficheiro completo e SHA-256 dos bytes UTF-8 originais. A última versão é indicada explicitamente. A ordem das linhas é irrelevante.

Cria um briefing JSON para o mesmo código de projeto. Cada opção aponta para uma versão existente. Exemplo mínimo para o projeto de demonstração incluído no kit Archicad do repositório.

```json
{
  "format":"arqon.briefing.v1",
  "project":"DEMO",
  "base":"A",
  "goalM2":0,
  "options":[
    {"id":"A","label":"Original","version":"r1"},
    {"id":"B","label":"Vão alargado","version":"r2"}
  ],
  "requirements":[
    {"id":"V01","label":"Janela do escritório","priority":"required","metric":"openingWidth","target":"Ground.View","min":2.4}
  ]
}
```

Guarda o exemplo como pedido.json e executa na raiz do repositório.

```sh
npm run build:ts
node tools/briefing.mjs prepare pedido.json extensions/archicad/legup-export.example.json comparacao.json
node tools/briefing.mjs compare comparacao.json
node tools/briefing.mjs compare examples/briefing.json
```

O comando prepare fixa as opções aos conteúdos do LegUp e inicia um histórico local vazio. Não infere decisões do cliente. Para continuar um histórico, abre o JSON completo guardado no Studio. Não uses prepare para substituir um processo em curso. O caso contém textos integrais do projeto. Partilha apenas com pessoas autorizadas.

## Regras

Usa entre 2 e 12 opções distintas do mesmo edifício, até 100 versões, 100 requisitos e 256 registos. O caso deve caber em 4 MiB. Os modelos são ficheiros completos compiláveis. Usa identificadores consistentes entre as alternativas. Uma renomeação pode aparecer como remoção e criação.

| Métrica | Alvo | Critério |
|---|---|---|
| roomArea | Piso.Compartimento | Área em m² |
| openingWidth | Piso.Vão | Largura em metros |
| totalArea | Sem alvo | Soma dos compartimentos em m², excluindo terraços e piscinas |
| exists | Piso.Compartimento | Presença do compartimento |
| manual | Alvo opcional | Avaliação humana pendente |

Nas métricas numéricas define min, max ou ambos. Os limites são inclusivos. Um alvo numérico em falta permanece desconhecido. Um requisito required falhado ou desconhecido bloqueia a aprovação local. Um requisito preference é apresentado como compromisso. Uma condição manual obrigatória mantém a opção bloqueada nesta versão. O objetivo de redução filtra as candidatas, sem substituir os requisitos de aprovação. A base de cálculo mantém-se fixa, mesmo com nova aprovação.

As quantidades de parede e os subtotais provêm das linhas do modelo. Confirma que as tabelas de preços e a cobertura são comparáveis antes de interpretar as diferenças. O subtotal não representa o custo total da obra.

## Registar uma decisão

Seleciona a opção apresentada, abre Apresentações e decisões e indica o responsável e a referência da reunião. Regista a apresentação. Para responder, indica a referência da decisão e escolhe aprovação ou rejeição. O Studio descarrega um novo ficheiro a cada evento. Conserva o mais recente antes de sair. Exportar comparação produz apenas o relatório, sem os modelos necessários para retomar o processo.

Em linha de comandos usa `node tools/briefing.mjs record comparacao.json acao.json novo.json`. A ação inclui type (present, approve ou reject), option, actor, reference, at em UTC, previous igual ao head do relatório e subject igual ao da opção. Uma resposta exige ainda presentation igual ao identificador aberto dessa opção em presentations. O comando recusa substituir ficheiros. Um novo briefing exige nova avaliação. A cadeia deteta alterações acidentais e ações desatualizadas. Não autentica pessoas, nem substitui a decisão formal no LegUp.

## Codex

Usa compare_alternatives com caseJson, o texto integral do JSON de comparação. O MCP do projeto exige que o .arq ligado corresponda a uma das opções. O plugin recebe o caso explicitamente. Ambos são de leitura. As respostas incluem a base, a aprovação em vigor, o histórico, os valores medidos, as diferenças por compartimento e as candidatas. Nenhum destes comandos cria versões ou aprovações remotas.
