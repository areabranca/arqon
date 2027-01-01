# Elementos físicos nativos e redes · proposta

Na RC.18.64, o compilador Rust trata linhas iniciadas por // como comentários. O SDK lê diretivas como `// @skylight` e `// @siteWall` numa segunda passagem em sdk/returns.ts. Os editores de Studio também escrevem estas linhas. Removê-las pode eliminar elementos do 3D. Conservar as diretivas até estar disponível uma migração validada.

## RC.18.65 · Claraboias, muros e vedações

1. Definir declarações tipadas na gramática e no modelo serializado. Dar a cada elemento identidade estável, unidades explícitas, localização no código e referências validadas. Incluir os anfitriões necessários, desde o plano de cobertura até ao limite da parcela. Separar as notas livres do conteúdo que altera geometria, quantidades ou ligações.
2. Ler projetos antigos e novos para a mesma representação. Rejeitar IDs duplicados entre as duas sintaxes. Oferecer pré-visualização da migração, preservar notas e IDs e gravar numa cópia apenas após confirmação. Conservar as versões históricas do LegUp.
3. Reproduzir examples/skylights.arq e examples/site-walls.arq. Comparar área descontada da cobertura, aro, remates, cotas, portões, fundações, quantidades e desenhos antes e depois. Testar serialização JSON, remoção de comentários livres após migração, edição no Studio, CLI e MCP. Verificar os contratos públicos e indicar perdas de intercâmbio explicitamente.

## RC.18.66 · Percursos técnicos e tubos de queda

Cada troço tem identificação, início, fim, secção, cota, modo de instalação e referência ao anfitrião. Permitir troços embutidos na parede, em courette ou pelo exterior, com mudança de modo ao longo da prumada. Associar captação de cobertura, desvios, atravessamentos e descarga na caixa pluvial. Mostrar em corte e em 3D. Comparar a espessura disponível com o espaço ocupado, detetar conflitos com vigas, pilares, vãos e isolamento e verificar acessos de manutenção.

## RC.18.67 · Extração de WC e VMC

Distinguir extração local das instalações sanitárias e ventilação mecânica controlada de simples ou duplo fluxo. Modelar terminais de insuflação e extração, grelhas de transferência, ramais, ventiladores, unidade, admissão e rejeição. Registar caudais de projeto com proveniência. Testar ligações em falta, cruzamentos com tetos falsos e acessibilidade aos filtros. Manter as redes de ar e águas separadas.

## RC.18.68 · Desvão sanitário ventilado

Representar a caixa de ar sob a laje, compartimentação por fundações, cotas do terreno e aberturas de comunicação. Comparar respiros diretos na fachada com condutas embutidas ou exteriores prolongadas até à cobertura. Distinguir ventilação do desvão da ventilação dos espaços habitados. Identificar zonas sem ligação, interferências e terminais obstruídos. Documentar hipóteses sobre humidade e exigir avaliação técnica antes de concluir desempenho ou dimensionamento.
