# Gerador de Situação de Aprendizagem — EP-190

Aplicação web estática (HTML + Bootstrap via CDN + JavaScript) que transforma a **problemática** e o **desafio** escritos pelo instrutor em um **Plano da Situação de Aprendizagem (EP-190)** completo, preenchendo o modelo oficial da Firjan SENAI com IA (API da OpenAI).

O diferencial está no preenchimento: o app **não recria a planilha**. Ele edita apenas o XML das células de conteúdo dentro do `.xlsx` original, preservando logotipo, bordas, cores, mesclagens, alturas de linha e configuração de impressão.

---

## Como usar

1. Abra o arquivo `index.html` no navegador (duplo clique já funciona — o modelo está embutido em base64).
2. Preencha **Dados do plano** → **Problemática e desafio** → **Gerar com IA**.
3. Revise e edite o conteúdo gerado.
4. Clique em **Baixar planilha .xlsx**.

Requisitos:

- Navegador moderno (Chrome, Edge, Firefox ou Safari recentes).
- Internet para carregar Bootstrap/fontes (CDN) e para chamar a API da OpenAI.
- Uma chave de API da OpenAI com créditos: <https://platform.openai.com/api-keys> — **ou** a chave compartilhada configurada no servidor (veja a seção “Chave compartilhada via Netlify Function”).

> Dica: para testar sem gastar créditos, use **“Testar com exemplo”** na etapa 3. O exemplo é fictício e ocupa todos os campos preenchíveis.

Na etapa 3 você escolhe como gerar:

- **Chave do servidor** (padrão quando o site é servido por http/https): usa a chave compartilhada via Netlify Function. Você não digita chave nenhuma.
- **Minha própria chave**: a chave vai do seu navegador direto para `api.openai.com`.

### Se preferir servir localmente

```powershell
# na pasta do projeto
python -m http.server 8000
# abra http://localhost:8000
```

Não é obrigatório: `file://` funciona porque o modelo está embutido no JavaScript.

---

## O que é preenchido

### Aba `FL_1` — Plano

| Célula | Conteúdo |
|---|---|
| `F7` | Segmento |
| `F8` | Unidade(s) curricular(es) |
| `F9` | Curso(s) |
| `F10` | Instrutor(a) |
| `C14` | X se a estratégia **Situação-problema** for marcada |
| `E14` | X se **Estudo de Caso** |
| `G14` | X se **Projeto** |
| `I14` | X se **Pesquisa Aplicada** |
| `B19` | Contextualização |
| `B22` | Desafio |
| `B25` | Resultados/entregas esperados (numerados) |

### Aba `FL_2` — Capacidades e recursos

| Célula | Conteúdo |
|---|---|
| `B9:B16` | Capacidades (até 8) |
| `C9:C16` | Conhecimentos de cada capacidade |
| `D9:D16` | Critério de avaliação (qualitativo e quantitativo) |
| `E9:E16` | X quando o critério é classificado como **crítico** |
| `F9:F16` | X quando é **desejável** |
| `C47` | Material de consumo |
| `C48` | Ferramentas |
| `C49` | EPIs |
| `C50` | EPCs |
| `C51` | Equipamentos |
| `C52` | Instrumentos |
| `C53` | Bibliografia |
| `C56` / `C57` | Data e responsável pelo desenvolvimento |
| `C59` / `C60` | Data e responsável pela validação |

A aba **Anexos** e o campo **Nº** (`L12`) não são preenchidos — ficam para o instrutor.

As colunas **Crítico** e **Desejável** são estreitas no modelo oficial; por isso o app grava um **X** de classificação, e não texto longo. Os critérios descritivos vão na coluna **Qualitativo e Quantitativo**.

---

## Chave compartilhada via Netlify Function (proxy)

Quando o site está na Netlify, o modo **“chave do servidor”** chama a função em `/api/generate` (`netlify/functions/generate.js`). A chave fica **somente no servidor**, como variável de ambiente, e nunca chega ao navegador.

### Configuração

**Opção A — pelo painel da Netlify (recomendado, sem CLI):**

1. Na Netlify, abra o site: **Site configuration → Environment variables → Add a variable**.
2. Adicione:
   - `OPENAI_API_KEY` = `sk-...` (escopo **Functions**, contexto **Production**)
   - opcionais: `RATE_LIMIT_MAX` = `10`, `RATE_LIMIT_WINDOW_MS` = `300000`
3. Salve e faça um **novo deploy** (as variáveis só valem após um novo deploy).

**Opção B — pela CLI:**

```powershell
npm install -g netlify-cli
netlify login
netlify link            # escolhe o site
netlify env:set OPENAI_API_KEY          # sem valor → pede de forma segura
# opcionais:
netlify env:set RATE_LIMIT_MAX 10
netlify env:set RATE_LIMIT_WINDOW_MS 300000
```

### Proteções embutidas (não há senha de acesso)

Como a função é pública, ela impõe por conta própria:

1. **Rate limit por IP** — padrão 10 requisições a cada 5 minutos.
2. **Anti-CSRF** — aceita apenas chamadas da mesma origem (bloqueia outros sites de usarem a sua função).
3. **Saída fixa** — sempre gera no schema do EP-190, nunca texto arbitrário.
4. **Whitelist de modelos** e **limite de tamanho da entrada**.

> ⚠️ **Importante:** sem senha, qualquer pessoa com o link ainda pode gerar conteúdo usando a sua cota. O rate limit reduz o risco, mas não o elimina. Se o público for restrito, considere adicionar senha/autenticação.

### Ajuste de modelos permitidos

Edite a lista `ALLOWED_MODELS` em `netlify/functions/generate.js` para liberar/remover modelos.

---

## Chave de API e privacidade

- **Modo servidor:** a chave fica em `process.env.OPENAI_API_KEY` na Netlify (criptografada, escopo Functions) e nunca é enviada ao navegador.
- **Modo chave própria:** a chave vai **do navegador direto para `api.openai.com`** e, por padrão, fica só na memória da página. Se você marcar **“Lembrar neste navegador”**, ela é gravada em `localStorage` em texto puro.
- **Nunca publique a página em modo “chave própria” com uma chave compartilhada no código.** Para isso existe o modo servidor.
- Use uma chave de projeto com limite de gastos e revogue-a se necessário.
- Os textos digitados são enviados à OpenAI. Não cole dados pessoais, sensíveis ou confidenciais de alunos/empresas.

---

## Custos

Com `gpt-4o-mini` (padrão), uma geração típica consome cerca de 1,5–2 mil tokens de entrada e 2–3 mil de saída — algo próximo de **US$ 0,002 por situação** (menos de R$ 0,02), conforme a tabela vigente da OpenAI. Modelos maiores custam mais. A tela permite escolher o modelo e informar outro nome.

---

## Limitações e cuidados

- **Revise tudo.** A IA produz um rascunho estruturado; adequação pedagógica, dados da empresa, normas e bibliografia precisam de validação do instrutor.
- **Bibliografia:** o prompt proíbe inventar ISBN/URL, mas referências ainda devem ser conferidas.
- **Capacidades oficiais:** se a UC já as define, cole a lista na etapa 2. O prompt manda usar exatamente essa lista (até 8).
- **Máximo de 8 capacidades** e **2 estratégias**, limites do modelo.
- **Datas** são gravadas como texto (`dd/mm/aaaa`) para não depender da locale do Excel.
- **Alturas de linha** são recalculadas para o texto não ser cortado; isso pode mudar a quebra de páginas na impressão.
- **Texto muito longo** pode passar do espaço visual previsto no formulário (o EP-190 tem blocos fixos). O app aumenta a altura da linha, mas o limite prático é o layout institucional.
- O arquivo gerado foi validado com openpyxl e LibreOffice; **não foi aberto no Microsoft Excel** durante o desenvolvimento. Se o Excel pedir reparo, preserve o original e abra uma issue/relate o caso.

---

## Estrutura do projeto

```
index.html                     interface (Bootstrap 5 via CDN)
assets/
  css/app.css                  identidade visual e ajustes
  js/app.js                    estado, navegação, validação, revisão, download
  js/openai.js                 prompt, JSON Schema, chamada à API, validação
  js/filler.js                 edição cirúrgica do XML do .xlsx
  js/template-data.js          modelo EP-190 em base64 (gerado)
  js/demo-data.js              conteúdo fictício de demonstração
  vendor/jszip.min.js          JSZip 3.10.1 (MIT)
netlify/
  functions/generate.js        proxy da chave (Netlify Function)
template/EP-190-modelo.xlsx    cópia do modelo original
exemplo/EP-190-exemplo-preenchido.xlsx
tools/
  build_template_data.py       regenera o base64 do modelo
  verify_output.py             confere o exemplo gerado contra o original
netlify.toml                   config de deploy (publish, headers, redirect)
README.md
```

### Como o preenchimento funciona

1. O `.xlsx` é carregado como ZIP (JSZip).
2. `filler.js` localiza as abas `FL_1`/`FL_2` pelo `workbook.xml` + relacionamentos.
3. Apenas as células de conteúdo são reescritas como `inlineStr` (sem tocar em `sharedStrings.xml`).
4. Estilos com quebra de linha são clonados em `styles.xml` quando a linha original não os tinha (casos das linhas 11–44 e dos recursos).
5. Alturas de linha são recalculadas.
6. O ZIP é remontado com todas as demais partes intactas (imagens, desenhos, impressão, tema).

### Manutenção do modelo

Se o modelo oficial mudar:

```powershell
# 1. substitua template/EP-190-modelo.xlsx
# 2. gere novamente o base64 embutido
python tools/build_template_data.py
# 3. rode a verificação
python tools/verify_output.py
```

Se novas células forem necessárias, ajuste os mapeamentos em `assets/js/filler.js` (`buildFl1` / `buildFl2`).

---

## Solução de problemas

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| “Chave inválida” (401) | chave errada/revogada | gere outra em platform.openai.com |
| “Limite de uso” (429) | cota/créditos (ou rate limit do servidor) | confira o plano/saldo; se for o proxy, aguarde a janela de rate limit |
| “Modelo não encontrado” (404) | modelo indisponível na conta | escolha outro modelo ou informe o nome correto |
| “A chave do servidor não é válida” (502) | `OPENAI_API_KEY` errada/revogada | atualize `netlify env:set OPENAI_API_KEY` |
| “A chave do servidor não está configurada” (500) | variável não definida | rode `netlify env:set OPENAI_API_KEY` e faça novo deploy |
| “Falha de conexão” | rede, proxy, extensão bloqueando | teste em outra rede/aba anônima; confirme acesso a `api.openai.com` |
| Página sem estilo | CDN bloqueado | baixe Bootstrap e sirva localmente, ajustando os `<link>` |
| Planilha “corrompida” | modelo alterado/edição manual | restaure `template/EP-190-modelo.xlsx`, regenere o base64 e teste novamente |

---

## Aviso

Ferramenta de apoio à elaboração. O modelo EP-190 e a identidade Firjan SENAI pertencem à instituição; este projeto não é uma publicação oficial. O texto gerado é de responsabilidade do instrutor que o revisa e assina.
