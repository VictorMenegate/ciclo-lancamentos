# Ciclo de Lançamentos

Do rascunho à venda: checklists com dependências para lançar produtos, com os prazos contados para trás a partir da data de lançamento.

**[Abrir no navegador](https://victormenegate.github.io/projetos/ciclo-lancamentos/)**, sem instalar nada. Feito com React, TypeScript, API REST em Node.js, SQL, testes automatizados, Docker e integração contínua.

![Contagem regressiva em palhetas, o lançamento desenhado como um foguete na torre e, embaixo, a linha do tempo com o caminho crítico](docs/inicio.png)

A loja, os produtos, as pessoas e os canais são fictícios. Não há integração com nenhum sistema externo.

## O que faz

- **Contagem**: os dias úteis que faltam, em palhetas, e um foguete que mostra o andamento: cada fase é um estágio que se enche, cada portão é um braço da torre que recolhe quando alguém libera. Ao lado, o quadro de partidas com todos os lançamentos ativos. Nas outras telas ele encolhe para uma linha, com o mais apertado.
- **Linha do tempo**: o que foi feito, o que está previsto, o prazo de cada item e o caminho crítico. O trecho depois do prazo aparece hachurado.
- **Portões**: cada fase termina num portão, que alguém libera. O último é o próprio lançamento.
- **Ficha que conclui itens**: um item pode ter uma regra, como “GTIN preenchido” ou “margem de ao menos 40%”, e se conclui sozinho quando a ficha a cumpre.
- **Setores**: o que está atrasado, vai atrasar ou ficou sem folga, separando o que depende do setor do que espera por outro.
- **Modelos** para produto próprio, revenda e escala (ampliar um produto que já vende), com editor e histórico de versões.
- **Lançamentos** em andamento, lançados e cancelados na mesma régua de tempo, com a data marcada, a real e a rota de cada um.
- **Calendário** com feriados nacionais e folgas da loja, que entram na conta dos prazos.

![Setores lado a lado, como hangares: o que cada um precisa fazer e quem está segurando a fila](docs/setores.png)

![Rotas de todos os lançamentos, do dia em que começaram à data marcada](docs/lancamentos.png)

![Modelos como foguetes deitados, com um estágio por fase e o comprimento pelo prazo](docs/modelos.png)

## Como rodar

Precisa de Node 22.18 ou mais novo e pnpm.

```sh
pnpm install
pnpm build
pnpm start      # http://localhost:3000
```

Para desenvolver, `pnpm dev` abre a interface em http://localhost:5173 com a API na porta 3000. O banco é um arquivo SQLite (`app.db`), criado com dados de exemplo na primeira vez.

### Demo no navegador

`pnpm build:demo` gera `dist-demo/`, uma página estática em que a mesma API roda dentro da página, sobre SQLite em WebAssembly. Recarregar volta aos dados de exemplo.

## Decisões técnicas

**Duas passadas, uma de hoje e outra do lançamento.** `src/core/plano.ts` usa o método do caminho crítico em dias úteis. A ida parte de hoje, com o que resta de cada item, e dá a previsão. A volta parte da data de lançamento e dá o prazo. A folga é a diferença, e fica negativa quando o atraso já chega ao lançamento. O caminho crítico são os itens com a menor folga, mesmo quando ela é positiva. Um teste compara folga e caminho com uma busca exaustiva em 200 grafos sorteados.

**O portão é um nó do grafo.** Ele espera todos os itens da fase e segura os da fase seguinte. Com isso, prazo, folga, caminho crítico e detecção de ciclo valem para portões sem código à parte. A consequência é que um item não pode depender de outro de fase posterior, e o editor diz isso pelo nome dos dois.

**A regra conclui, mas não atropela.** A ficha pode ficar pronta antes da vez do item; ele só se conclui quando as dependências terminam, e a conclusão pode destravar outras em cascata. Se a ficha piora, o item reabre. Se alguém já trabalhou em cima, ele não reabre: fica marcado para conferir e trava o próximo portão.

**Dispensar não corta a corrente.** Se B é dispensado, quem esperava B passa a esperar o que B esperava. Sem isso, dispensar um item no meio liberaria trabalho cedo demais.

**Lançamento guarda uma cópia do modelo.** Publicar cria uma versão nova, e gatilhos no banco impedem alterar ou apagar as antigas. O lançamento copia itens e dependências ao nascer, então a mudança só vale para os próximos. O preço é que uma melhoria no modelo não chega aos que já começaram.

### O que ele não resolve

- A conta supõe que cada setor faz quantos itens quiser ao mesmo tempo. Não há nivelamento de recursos.
- As dependências de um lançamento em andamento não são editáveis; dá para mudar a duração, dispensar o item ou mudar a data.
- Os feriados são os nacionais. Carnaval, Corpus Christi e feriados locais entram como folga da loja.
- As fotos são uma quantidade informada na ficha, sem envio de imagem.
- Os alertas aparecem na tela; nada é enviado por e-mail ou mensagem.
- Não há login: quem assina a ação é escolhido no quadro.

## Estrutura

```
src/core/     regras puras: calendário, grafo, plano, fluxo, regras da ficha e alertas
src/server/   esquema, dados de exemplo, repositório e rotas (Hono + SQLite)
src/web/      telas em React e ilustrações em SVG (`Arte.tsx`); a linha do tempo e as simulações usam o mesmo core da API
src/demo/     adaptador de banco para o navegador
tests/        regras e API
```

## Testes

`pnpm check` roda tipos, testes e build. `CHROMIUM=/caminho/do/chromium pnpm captura` refaz as imagens de `docs/` e falha se houver erro no console ou rolagem lateral.

## Licença

MIT
