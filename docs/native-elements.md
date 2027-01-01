# Elementos físicos nativos · RC.18.65

Em **Construção** no Studio, abrir Skylights.arq, Catchments.arq ou SiteWalls.arq. Escolher Bacias pluviais e claraboias ou Muros e vedações. As edições mantêm o formato da declaração de origem. O editor recompõe o bloco alterado com valores em milímetros. Expressões paramétricas nesse bloco podem passar a valores literais. Rever o diff antes de aceitar.

## Declarações

Colocar os elementos dentro de building, depois do último piso. O limite do terreno, quando existe, deve vir primeiro. Declarar a cobertura antes das claraboias que a referenciam. A [gramática](../rfcs/edition-1.ebnf) define a ordem dos campos e aceita m, cm, mm e expressões de comprimento. Os índices começam em zero.

```arq
  skylight Studio {
    host Twin
    at (4.8 m, 500 mm)
    size (1.2 m, 80 cm)
    curb 220 mm insulation 60 mm flashing 100 mm
  }
```

O excerto requer a cobertura Twin do [exemplo de claraboia](../examples/native-skylights.arq). Para uma cobertura plana de compartimento usar `host Ground/Hall`. Omitir o modo ou usar `fixed` para vidro fixo. `open` cria um vão sem vidro. A geometria do remate precisa de caber numa única face, sem intercetar saídas de água.

O [exemplo de terreno](../examples/native-site-walls.arq) define quatro sistemas e três portões. Escolher uma aresta com `edge 0 inset 350 mm` ou dois pontos com `from (0 m, 0 m) to (8 m, 0 m)`. A opção por aresta exige siteBoundary. A posição dos vértices tem de coincidir com @parcel quando os dois são usados nos muros. Não remover @parcel se forem necessários cálculos urbanísticos. Os portões pertencem ao muro e ainda não têm ID independente.

## Migração sem alterar o original

```sh
npm run build:ts
node tools/audit-directives.mjs examples/skylights.arq
node tools/migrate-physical.mjs examples/skylights.arq
node tools/migrate-physical.mjs examples/skylights.arq nova.arq
node dist/sdk/language-cli.js "$PWD/nova.arq"
```

O primeiro comando de migração pré-visualiza a fonte. O segundo só cria um ficheiro novo depois de compilar as duas versões e comparar os parâmetros, malhas e quantidades dos elementos migrados. Não escreve por cima de ficheiros. Usar um modelo autónomo sem imports. IDs antigos fora da gramática, vértices com precisão inferior ao milímetro ou terreno inválido exigem revisão manual. A ferramenta recusa converter uma fonte com @fieldReview. Preservar revisões e aprovações históricas no LegUp.

A migração abrange @catchment, @skylight e @siteWall. Os formatos antigos continuam disponíveis no SDK. Um ID repetido no mesmo tipo falha, mesmo entre formatos. Só as declarações nativas entram diretamente no Rust e no WebAssembly. As diretivas de estudo e restantes sistemas ainda requerem a fonte. Ver a [auditoria completa](directives.md).

## Modelo e intercâmbio

O campo opcional `model.physicalMm` guarda parâmetros em milímetros inteiros e intervalos de linhas. O restante modelo mantém as unidades anteriores. O Rust valida sintaxe, limites e referências nativas. O SDK calcula as malhas, verifica interseções e compatibilidade com os elementos existentes, e alimenta as medições, Studio e IFC. Usar o SDK para a validação geométrica completa.

Para JSON de confiança, `restorePhysical(model, source)` devolve um Result com as malhas derivadas reconstruídas numa cópia. O argumento source é opcional para geometria inteiramente nativa e necessário para outras diretivas. Validar entradas externas com isModel e recompilar a fonte original antes de aprovar. O MCP read_project expõe physicalMm e o relatório thermal inclui os detalhes calculados.

Os testes comparam as três migrações, o modelo sem comentários, a serialização, os desenhos e o IFC. A correspondência de geometria IFC não demonstra uma sincronização bidirecional num PLN real.

## RC.18.66 · Percursos técnicos e tubos de queda

Cada troço tem identificação, início, fim, secção, cota, modo de instalação e referência ao anfitrião. Permitir troços embutidos na parede, em courette ou pelo exterior, com mudança de modo ao longo da prumada. Associar captação de cobertura, desvios, atravessamentos e descarga na caixa pluvial. Mostrar em corte e em 3D. Comparar a espessura disponível com o espaço ocupado, detetar conflitos com vigas, pilares, vãos e isolamento e verificar acessos de manutenção.

## RC.18.67 · Extração de WC e VMC

Distinguir extração local das instalações sanitárias e ventilação mecânica controlada de simples ou duplo fluxo. Modelar terminais de insuflação e extração, grelhas de transferência, ramais, ventiladores, unidade, admissão e rejeição. Registar caudais de projeto com proveniência. Testar ligações em falta, cruzamentos com tetos falsos e acessibilidade aos filtros. Manter as redes de ar e águas separadas.

## RC.18.68 · Desvão sanitário ventilado

Representar a caixa de ar sob a laje, compartimentação por fundações, cotas do terreno e aberturas de comunicação. Comparar respiros diretos na fachada com condutas embutidas ou exteriores prolongadas até à cobertura. Distinguir ventilação do desvão da ventilação dos espaços habitados. Identificar zonas sem ligação, interferências e terminais obstruídos. Documentar hipóteses sobre humidade e exigir avaliação técnica antes de concluir desempenho ou dimensionamento.
