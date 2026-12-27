# Arqon para SketchUp · RC.18.8.1

Esta versão experimental importa um ficheiro .arq completo. Não necessita de internet, Node.js ou credenciais. A extensão ainda não está assinada nem validada no SketchUp Desktop. Respeita a política de extensões da tua organização.

## Instalar

1. Extrai o ZIP do kit. Mantém o ficheiro .rbz intacto.
2. No SketchUp Desktop, abre Extensions → Extension Manager → Install Extension e seleciona o .rbz.
3. Cria um modelo vazio. Sai do modo de edição de grupos ou componentes.
4. Abre Extensions → Arqon → Import .arq… e escolhe examples/courtyard.arq.
5. Revê os pisos e eventuais omissões. O seletor de piso só muda a pré-visualização. Import model adiciona todos os pisos na origem do modelo.
6. Abre os grupos do edifício e do piso. Seleciona uma parede ou uma porta e usa Extensions → Arqon → Inspect selection para consultar o identificador e as propriedades originais. A geometria pode ser editada no SketchUp. Os metadados mantêm os valores de origem.
7. Testa Desfazer. A importação deve desaparecer numa só operação. Uma segunda importação cria outro grupo.

## Testar a exportação

1. Num modelo vazio e fora do modo de edição, escolhe **Extensions → Arqon → Create export example…** e confirma. O exemplo cria oito grupos classificados.
2. Escolhe **Export classified .arq…** e usa Demo como identificador. Confirma a planta e o código. Grava com um nome novo.
3. Importa o resultado noutro modelo vazio. Verifica a parede de 6 m, a porta de 900 mm, a janela de 1,20 m e o compartimento de 22,8 m². Os IDs externos reais variam de modelo para modelo.
4. Para experimentar num projeto próprio, seleciona um grupo ou componente na raiz do modelo e usa **Classify selection…**. Define o tipo, ID, piso, cota e altura em milímetros. Mantém os dados do piso iguais em todos os elementos. Usa nomes iniciados por uma letra, sem acentos nem espaços. As cópias precisam de IDs diferentes.
5. O comando de exportação inclui todos os elementos classificados, mesmo ocultos. **Remove classification** retira a classificação sem apagar a geometria. Se alterares o projeto durante a revisão, volta a exportar.

### Geometria suportada

- room — uma única face retangular horizontal agrupada à cota do piso.
- slab — laje com a face superior à cota do piso.
- wall — caixa sem vãos recortados, alinhada com X ou Y. Espessura em milímetros pares.
- door e window — caixas independentes que intersectam a parede. Indica o ID da parede sem o prefixo do piso. As portas começam na base da parede.
- column, beam e deck — caixas retangulares para pilares, vigas e plataformas.

As caixas devem ter seis faces retangulares e doze arestas, sem elementos aninhados. As medidas são arredondadas ao milímetro. Cada piso deve incluir pelo menos uma parede, laje ou compartimento. Materiais, texturas e geometria arbitrária ficam fora da exportação.

### Recuperar o original

A opção **Keep original source** guarda o texto completo, incluindo comentários, no SKP. Está desligada por predefinição. Se a ativares, seleciona o grupo do edifício e usa **Recover original .arq…**. A cópia recuperada contém apenas o original. Alterações posteriores ao edifício importado não são exportadas.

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
- A sincronização automática ainda não está disponível. Guarda o original. Valida sempre as dimensões antes de usar a geometria.
