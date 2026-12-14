# Animated Markups para Zotero

Plugin para o Zotero 10 que adiciona seis marcações animadas aos destaques dos PDFs.

[Read in English](README.md)

![As seis marcações no leitor de PDF do Zotero](screenshots/zotero-claro.png)

| Marcação | O que acontece no PDF |
|---|---|
| 🌈 Arco-íris | o trecho ganha um fundo de arco-íris que corre devagar |
| ❌ Wrong | cada linha do trecho é riscada e o ❌ balança de vez em quando |
| ✅ Right | o ✅ dá um pulinho de vez em quando |
| ❓ I didn't understand | um sublinhado ondulado corre sob o texto e o ❓ inclina, soltando pontos de interrogação |
| ❤️ I love this | o ❤️ bate como um coração e solta coraçõezinhos |
| ‼️ This is super duper important | o trecho ganha um brilho laranja que pulsa, com ‼️ e faíscas ✨ |

## Como usar

- Selecione um trecho do PDF. Na janelinha que aparece há uma fileira com os seis emojis: clique em um e o trecho vira um destaque com aquela marcação.
- Para trocar ou tirar a marcação, clique com o botão direito no destaque: as seis marcações aparecem no menu, a atual com ✓, e logo abaixo vem **Remover marcação**.
- O botão ✨ na barra de ferramentas do leitor pausa todas as animações e vira 💤. Clique de novo para retomar.
- Se as animações do sistema estiverem desligadas (no Windows: Configurações › Acessibilidade › Efeitos visuais › Efeitos de animação), as marcações aparecem paradas.

## Como a marcação fica guardada

Cada marcação é um destaque comum do Zotero com uma tag e uma cor fixas. Por isso ela sincroniza, aparece no filtro de tags e sai nas exportações como qualquer destaque. A animação só aparece no Zotero do computador com este plugin instalado; no celular ou no site do Zotero aparece o destaque colorido com a tag.

| Marcação | Tag | Cor |
|---|---|---|
| Arco-íris | `arco-íris 🌈` | roxo `#a28ae5` |
| Wrong | `wrong ❌` | vermelho `#ff6666` |
| Right | `right ✅` | verde `#5fb236` |
| I didn't understand | `I didn't understand ❓` | azul `#2ea8e5` |
| I love this | `I love this ❤️` | magenta `#e56eee` |
| This is super duper important | `super duper important ‼️` | laranja `#f19837` |

Também dá para marcar pelo painel lateral: acrescente a um destaque a tag da marcação, ou só o emoji dela (por exemplo ❤️), e o efeito aparece. Maiúsculas e espaços a mais não importam.

Com o Zotero em inglês, o arco-íris se chama Rainbow e as marcações novas recebem a tag `rainbow 🌈`. As duas tags funcionam em qualquer idioma.

## Instalar

1. Baixe o arquivo `animated-markups-1.0.1.xpi` da [versão mais recente](https://github.com/tavmata/zotero-animated-markups/releases/latest).
2. No Zotero, abra **Ferramentas › Extensões**.
3. Arraste o arquivo `.xpi` para a janela de extensões. Ou clique na engrenagem no alto da janela, escolha **Install Plugin From File…** (essa parte do Zotero aparece em inglês) e escolha o arquivo.

O Zotero procura versões novas do plugin sozinho.

## Desinstalar

Em **Ferramentas › Extensões**, desative ou remova o Animated Markups. Os destaques continuam no Zotero com as cores e tags; só a animação some.

## Por que é leve

- Sem dependências: três arquivos de código e uma folha de estilo, cerca de 13 KB compactados.
- As animações só mexem em posição, escala e transparência, que a placa de vídeo faz sem redesenhar a página.
- Nada roda em intervalo: o plugin só trabalha quando o Zotero desenha uma página ou quando um destaque muda.
- Os efeitos só existem nas páginas já desenhadas na tela.

## Limites

- Funciona só no leitor de PDF, não em EPUB nem em páginas da web salvas.
- Testado no Windows com o Zotero 10.0.10.
- O plugin usa partes internas do leitor de PDF do Zotero, então uma versão futura do Zotero pode exigir uma atualização do plugin.

## Para desenvolver

- Testes da lógica: `node --test test/`
- Gerar o `.xpi` em `dist/` e atualizar o `updates.json`: `python scripts/build.py`

## Licença

[MIT](LICENSE)
