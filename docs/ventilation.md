# Arqon RC.18.67 · Extração de WC e VMC

Abra **Construção → Extração de WC e VMC** no Studio. A insuflação aparece a verde e a extração a laranja. A unidade é azul-escura. Em Arquitetura, a rede acompanha a visibilidade de AVAC. Os valores dos exemplos são fictícios e destinam-se a testar o modelo.

| Studio | Fonte | Ensaio |
| --- | --- | --- |
| WC.arq | [wc-extraction.arq](../examples/wc-extraction.arq) | Ventilador local, 35 m³/h, saída em fachada e entrada passiva |
| SingleFlow.arq | [single-flow.arq](../examples/single-flow.arq) | Fluxo simples, dois ramais de 30 e 45 m³/h ligados a um ventilador e descarga acima do piso |
| Ventilation.arq | [ventilation.arq](../examples/ventilation.arq) | Duplo fluxo, 60 m³/h por circuito, transferência da sala para o WC e rejeição pela courette |

## Experiência de revisão

1. Em Ventilation.arq selecione Branch. A conduta de 200 × 100 mm tem 2,83 m de eixo e velocidade média calculada de 0,83 m/s. Os três atravessamentos de parede da rede ficam para coordenação.
2. Altere o caudal para 90 m³/h. A sala apresenta +30 m³/h, a unidade recebe 60 e fornece 90 no circuito de insuflação. Os restantes valores mantêm-se. Rever o conjunto antes de aceitar a alteração.
3. Reponha 60 e remova a linha transfer. Os totais mecânicos coincidem mas a sala fica com +60 e o WC com −60. A declaração de transferência representa a intenção de passagem de ar. Verifique a abertura física e a perda de carga.
4. Em SingleFlow.arq reduza o caudal de Main para 65. Compare a soma dos ramais com o coletor e o ventilador. Remova access para verificar o aviso de manutenção.

## Sintaxe

Declarar a rede após os pisos e as courettes referenciadas. Cada rede pertence a um piso. As coordenadas dos nós são locais, em relação à cota do piso. As courettes usam a cota global do edifício. Exemplo para um piso Ground com um WC de 3 × 2 m na origem e altura de 3 m.

```arq
ventilation Fan {
  floor Ground type local
  node Grille extract WC at (1 m, 1 m, 2.6 m)
  node Motor unit at (2 m, 1 m, 2.6 m) access
  node Facade discharge at (3.4 m, 1 m, 2.6 m)
  duct In extract from Grille to Motor diameter 100 mm flow 35 m3/h mount exposed
  duct Out extract from Motor to Facade diameter 100 mm flow 35 m3/h mount exposed
  transfer outside to WC flow 35 m3/h
}
```

- local exige uma boca de extração. single admite vários ramais. double acrescenta a admissão exterior intake e as bocas de insuflação supply. Uma unidade por rede. Usar junction em mudanças de direção ou derivações. Separar circuitos na unidade.
- Cada troço tem sentido, secção circular ou retangular, caudal positivo em m3/h e instalação. Usar mount exposed, external, ceiling Plenum, shaft Core ou embedded Ground/Front com o identificador de uma parede explícita. A folga opcional clearance aplica-se por lado.
- A transferência pode partir do exterior ou de outro compartimento. O balanço local soma insuflação e entradas e subtrai extração e saídas. As contas usam os valores declarados mesmo com percursos interrompidos. Conferir os avisos de topologia antes de interpretar os totais.
- Usar uma declaração duct por linha para editar o caudal no painel. Para expressões ou declarações repartidas editar a fonte. Não repetir a mesma conduta como membro genérico do piso, pois seria medida duas vezes.

## Integração e limites

A função ventilation(model) e o campo ventilation de read_project no MCP expõem redes, saldos, troços e avisos. Os caudais vêm da fonte .arq. O mapa de quantidades mede os eixos entre nós, sem descontos de acessórios. O IFC4 inclui IfcDuctSegment e representações esquemáticas de terminais, ligações e equipamento. As propriedades From e To conservam referências lógicas. Não são exportadas portas IFC nem grelhas físicas de transferência.

A verificação de espaço é preliminar. Usa envolventes, a maior dimensão para secções retangulares em paredes e courettes e os limites retangulares do teto falso. Os terminais exteriores são verificados contra os compartimentos do piso, sem ligação automática a uma face ou penetração. O acesso é declarado pelo autor. Confirmar no projeto os espaços de manutenção, ligações entre pisos, colisões entre condutas, atravessamentos, perdas de carga, ruído, recuperação térmica e seleção da unidade. Os exemplos não estabelecem caudais regulamentares.
