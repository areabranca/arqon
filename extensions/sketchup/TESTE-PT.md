# Arqon para SketchUp · RC.18.7

Esta versão experimental importa um ficheiro .arq completo. Não necessita de internet, Node.js ou credenciais. A extensão ainda não está assinada nem validada no SketchUp Desktop. Respeita a política de extensões da tua organização.

## Instalar

1. Extrai o ZIP do kit. Mantém o ficheiro .rbz intacto.
2. No SketchUp Desktop, abre Extensions → Extension Manager → Install Extension e seleciona o .rbz.
3. Cria um modelo vazio. Sai do modo de edição de grupos ou componentes.
4. Abre Extensions → Arqon → Import .arq… e escolhe examples/courtyard.arq.
5. Revê os pisos e eventuais omissões. O seletor de piso só muda a pré-visualização. Import model adiciona todos os pisos na origem do modelo.
6. Abre os grupos do edifício e do piso. Seleciona uma parede ou uma porta e usa Extensions → Arqon → Inspect selection para consultar o identificador e as propriedades originais. A geometria pode ser editada no SketchUp. Os metadados mantêm os valores de origem.
7. Testa Desfazer. A importação deve desaparecer numa só operação. Uma segunda importação cria outro grupo.

## O que confirmar

| Exemplo | Resultado esperado |
| --- | --- |
| courtyard | 13 paredes, quatro compartimentos. Ativa a etiqueta Arqon · Spaces e mede o contorno de Living, 6 × 5 m. A porta D4 tem 850 mm. |
| connections | 18 elementos. Oculta Arqon · Roofs para ver a parede curva, os vãos e a divisória. |
| materials | Três pisos, incluindo cave. Confirma as cotas e as cores das camadas. |
| house | Dois pisos, escada e abertura na laje. |
| coordination | Duas colunas e uma viga. O relatório deve indicar as duas instalações omitidas. |
| schependomlaan | 100 contornos em quatro pisos. O ficheiro contém apenas espaços. |

Guarda uma cópia em SKP, reabre e confirma os identificadores. Se encontrares um problema, regista o sistema operativo, a versão exata do SketchUp, o exemplo, a mensagem e o erro na Ruby Console. Não partilhes dados de clientes.

## Limites

- Até 256 KiB de texto UTF-8 e 16 MiB de geometria para transferência. Consolida os projetos com imports no Studio.
- Os materiais usam cores e transparência simples. Os caixilhos e painéis são esquemáticos. Texturas, configuração do Enscape, redes técnicas e alguns detalhes de interiores ficam de fora.
- O modelo não sincroniza alterações nem exporta para .arq. Guarda o original. Valida sempre as dimensões antes de usar a geometria.
