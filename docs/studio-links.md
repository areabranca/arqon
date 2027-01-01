# Abrir o Studio a partir de outra aplicação

Use uma ligação quando quiser abrir uma demonstração ou uma cópia pública para estudo. Para informação confidencial da Areabranca, prefira **Abrir .arq / IFC** com um ficheiro local. Uma ligação não é um mecanismo de controlo de acessos.

| Parâmetro na abertura da página | Exemplo | Âmbito |
| --- | --- | --- |
| Nome de exemplo | `?project=PDM-Gaia.arq` | Nome do seletor do Studio, incluindo a extensão. Funciona também no HTML offline. |
| Ficheiro público | `?project=/models/casa-01.arq` | Em HTTP ou HTTPS, ficheiro servido na raiz do mesmo domínio, protocolo e porta do Studio. O administrador disponibiliza esse ficheiro. |
| Texto no fragmento | `#arq=` seguido de `encodeURIComponent(source)` | Pequenos ensaios, sem dados pessoais. O fragmento pode ficar no histórico, no navegador ou em cópias da ligação. O Studio tenta removê-lo após a abertura. |

## Integração

```js
const studio = new URL('https://arqon-studio.areabranca.pt/')
studio.searchParams.set('project', 'PDM-Ovar.arq')
window.open(studio.href, '_blank', 'noopener,noreferrer')
```

Para testar esta versão antes da publicação, substitua a origem pela indicada por `npm run studio`. Para um exemplo curto em memória, use um URL novo e atribua `studio.hash = 'arq=' + encodeURIComponent(source)`. Abra uma nova página. A leitura ocorre no arranque.

O nome de ficheiro em `/models/` começa por uma letra ou algarismo, admite até 96 caracteres ASCII antes de `.arq` e aceita letras, números, hífen e sublinhado. O pedido omite credenciais e recusa redirecionamentos. Não há leitura de caminhos locais, subpastas ou outros servidores. Uma instalação com o mesmo nome de domínio mas outra porta é outra origem. O site de documentação e o Studio da Areabranca têm origens diferentes.

## O que acontece ao rascunho

O Studio aceita um projeto completo de cada vez, valida UTF-8 no ficheiro servido, limita a fonte a 256 KiB e compila antes de a mostrar. Os navegadores e servidores podem limitar ainda mais os URL. Para projetos com `import`, abra os ficheiros em conjunto ou forneça uma cópia previamente reunida.

A sessão iniciada com sucesso por ligação é temporária. **Guarde o .arq antes de sair, recarregar ou mudar de idioma.** O rascunho local habitual mantém-se disponível quando voltar a abrir o Studio sem parâmetros. Uma ligação inválida abre o rascunho habitual com um aviso. Não há escrita de volta no servidor.

Para futura integração com o LegUp, preferir uma transferência autenticada e associada a uma revisão específica. Evitar credenciais, dados do dono da obra, moradas e orçamentos nos URL. Esta versão não implementa essa ligação autenticada.

[Guia do Studio](studio.md) · [Exemplos](examples.md)
