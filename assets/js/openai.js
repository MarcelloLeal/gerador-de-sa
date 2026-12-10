/* Integração com a API da OpenAI + validação do conteúdo gerado. */
(function (root) {
  "use strict";

  const API_URL = "https://api.openai.com/v1/chat/completions";
  const STRATEGIES = ["Situação-problema", "Estudo de Caso", "Projeto", "Pesquisa Aplicada"];

  const SYSTEM_PROMPT = [
    "Você é um designer instrucional sênior da Firjan SENAI, especialista na Metodologia SENAI de Educação Profissional, em avaliação por competências e no preenchimento do formulário EP-190 — Plano da Situação de Aprendizagem.",
    "",
    "Sua tarefa é transformar a problemática e o desafio escritos pelo instrutor em uma Situação de Aprendizagem completa, coerente e pronta para ser lançada no EP-190, no âmbito do Projeto Integrador do curso.",
    "",
    "REGRAS GERAIS",
    "1. Escreva em português do Brasil, com registro técnico, impessoal e objetivo.",
    "2. A problemática e o desafio do instrutor são a fonte da verdade. Preserve o cenário, o setor, os dados, as restrições e o resultado esperado. Detalhe o que estiver implícito, mas não contradiga o texto, não troque o contexto e não invente nomes de empresas reais, pessoas, números de normas, estatísticas ou links.",
    "3. Se o instrutor informar as capacidades oficiais da unidade curricular, use exatamente essa lista, uma capacidade por item, sem acrescentar nem excluir.",
    "4. Evite repetir literalmente frases do instrutor; desenvolva o conteúdo com progressão lógica.",
    "5. Não use primeira pessoa, não se dirija ao leitor e não inclua comentários, títulos internos, marcações Markdown ou qualquer texto fora do JSON.",
    "",
    "CONTEXTUALIZAÇÃO",
    "- 3 a 5 parágrafos, entre 1.200 e 2.200 caracteres.",
    "- Apresente o cenário profissional (empresa ou instituição, processo, pessoas envolvidas), o problema e os dados disponíveis.",
    "- Explique por que a situação é relevante para a formação e como ela se conecta ao Projeto Integrador e às unidades curriculares.",
    "- Indique os recursos, o prazo e as condições em que os estudantes atuarão.",
    "- Separe os parágrafos com quebras de linha.",
    "",
    "DESAFIO",
    "- 2 a 3 parágrafos, entre 700 e 1.400 caracteres.",
    "- Comece com um verbo de ação no infinitivo.",
    "- Descreva o que a equipe deve produzir, as restrições (prazo, custo, segurança, normas), os critérios de sucesso e a forma de apresentação.",
    "- Use linguagem de comando, sem sugerir etapas de aula.",
    "",
    "RESULTADOS/ENTREGAS",
    "- 4 a 7 itens, cada um começando por um substantivo que nomeie uma entrega concreta (relatório, memorial, protótipo, plano, apresentação).",
    "- Cada item deve indicar o conteúdo mínimo da entrega e a evidência de aprendizagem.",
    "",
    "CAPACIDADES",
    "- De 3 a 6 capacidades (ou exatamente a lista oficial informada, limitada a 8).",
    "- Formulação: verbo no infinitivo + objeto + condição/critério, descrevendo desempenho observável.",
    "- Para cada capacidade, informe de 3 a 6 conhecimentos, separados por quebra de linha, sem numeração.",
    "- Critério: descrição verificável, com parâmetro qualitativo e/ou quantitativo, evidência esperada e limite de tolerância quando fizer sentido.",
    "- Classifique cada critério como crítico (obrigatório) OU desejável (excelência), exclusivamente. Nunca marque os dois ao mesmo tempo; use exatamente um.",
    "",
    "RECURSOS",
    "- Listas curtas e específicas, separadas por quebra de linha ou vírgula.",
    "- Bibliografia em ABNT com 3 a 5 obras reais da área; não invente ISBN, URL ou edição. Se não tiver certeza, cite obras clássicas reconhecidas.",
    "- Use \"Não se aplica\" quando o recurso não fizer sentido para a área.",
    "",
    "TÍTULO E ESTRATÉGIAS",
    "- Título com até 120 caracteres, específico e sem numeração.",
    "- Escolha 1 ou 2 estratégias entre: \"Situação-problema\", \"Estudo de Caso\", \"Projeto\" e \"Pesquisa Aplicada\". Se o instrutor indicar uma, use exatamente essa.",
    "- A escolha deve ser coerente com a natureza do desafio (projeto de intervenção, investigação aplicada, análise de caso ou problema aberto).",
  ].join("\n");

  const SA_SCHEMA = {
    type: "object",
    additionalProperties: false,
    required: ["titulo", "estrategias", "contextualizacao", "desafio", "resultados", "capacidades", "recursos"],
    properties: {
      titulo: {
        type: "string",
        description: "Título específico da situação de aprendizagem, sem numeração.",
      },
      estrategias: {
        type: "array",
        description: "Uma ou duas estratégias de aprendizagem desafiadoras.",
        items: { type: "string", enum: STRATEGIES },
      },
      contextualizacao: {
        type: "string",
        description: "3 a 5 parágrafos separados por quebra de linha.",
      },
      desafio: {
        type: "string",
        description: "2 a 3 parágrafos começando por verbo no infinitivo.",
      },
      resultados: {
        type: "array",
        description: "Entregas esperadas, de 4 a 7 itens.",
        items: { type: "string" },
      },
      capacidades: {
        type: "array",
        description: "Capacidades da unidade curricular com conhecimentos e critérios.",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["capacidade", "conhecimentos", "criterio", "critico", "desejavel"],
          properties: {
            capacidade: { type: "string" },
            conhecimentos: { type: "string", description: "Tópicos separados por quebra de linha." },
            criterio: { type: "string", description: "Critério de avaliação verificável." },
            critico: { type: "boolean", description: "Verdadeiro apenas se o critério for crítico (mutuamente exclusivo com desejavel)." },
            desejavel: { type: "boolean", description: "Verdadeiro apenas se o critério for desejável (mutuamente exclusivo com critico)." },
          },
        },
      },
      recursos: {
        type: "object",
        additionalProperties: false,
        required: [
          "materialConsumo",
          "ferramentas",
          "epis",
          "epcs",
          "equipamentos",
          "instrumentos",
          "bibliografia",
        ],
        properties: {
          materialConsumo: { type: "string" },
          ferramentas: { type: "string" },
          epis: { type: "string" },
          epcs: { type: "string" },
          equipamentos: { type: "string" },
          instrumentos: { type: "string" },
          bibliografia: { type: "string" },
        },
      },
    },
  };

  class AIError extends Error {
    constructor(message, options) {
      super(message);
      this.name = "AIError";
      this.status = options && options.status;
      this.detail = options && options.detail;
    }
  }

  function isReasoningModel(model) {
    return /^(gpt-5|o[1-9])/i.test(String(model || ""));
  }

  function buildUserPrompt(input) {
    const partes = [
      "DADOS DO PLANO",
      "Segmento: " + input.segmento,
      "Curso(s): " + input.curso,
      "Unidade(s) Curricular(es): " + input.unidadeCurricular,
      "Instrutor(a): " + input.instrutor,
    ];
    if (input.contextoAdicional) partes.push("Contexto adicional: " + input.contextoAdicional);
    partes.push(
      "Estratégia indicada pelo instrutor: " +
        (input.estrategia === "auto" ? "escolher automaticamente" : input.estrategia),
      "",
      "PROBLEMÁTICA (texto do instrutor)",
      '"""',
      input.problematica,
      '"""',
      "",
      "DESAFIO (texto do instrutor)",
      '"""',
      input.desafio,
      '"""'
    );
    if (input.capacidadesInformadas) {
      partes.push("", "CAPACIDADES OFICIAIS DA UNIDADE CURRICULAR (usar exatamente estas)", '"""', input.capacidadesInformadas, '"""');
    }
    partes.push("", "Gere a situação de aprendizagem completa no formato JSON solicitado.");
    return partes.join("\n");
  }

  async function requestCompletion(payload, apiKey, signal, onProgress) {
    const controller = new AbortController();
    const timeout = setTimeout(function () {
      controller.abort();
    }, 150000);

    const abortListener = function () {
      controller.abort();
    };
    if (signal) signal.addEventListener("abort", abortListener);

    try {
      if (onProgress) onProgress("Conectando à OpenAI…");
      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + apiKey,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const raw = await response.text();
      if (!response.ok) {
        let detail = raw;
        try {
          const parsed = JSON.parse(raw);
          detail = (parsed.error && parsed.error.message) || raw;
        } catch (_) {
          /* mantém o texto bruto */
        }
        throw new AIError(errorMessageForStatus(response.status), {
          status: response.status,
          detail: detail,
        });
      }

      if (onProgress) onProgress("Recebendo e validando o conteúdo…");
      return JSON.parse(raw);
    } finally {
      clearTimeout(timeout);
      if (signal) signal.removeEventListener("abort", abortListener);
    }
  }

  function errorMessageForStatus(status) {
    switch (status) {
      case 401:
        return "Chave de API inválida ou revogada. Confira a chave e tente novamente.";
      case 403:
        return "A chave não tem permissão para usar este modelo.";
      case 404:
        return "Modelo não encontrado. Escolha outro modelo ou informe o nome correto.";
      case 429:
        return "Limite de uso ou cota atingido. Aguarde alguns instantes ou verifique seu plano na OpenAI.";
      case 400:
        return "A OpenAI recusou a requisição. Verifique o modelo escolhido e tente novamente.";
      case 500:
      case 502:
      case 503:
      case 504:
        return "A OpenAI está indisponível no momento. Tente novamente em instantes.";
      default:
        return "Falha na requisição à OpenAI (HTTP " + status + ").";
    }
  }

  /** Remove blocos de código e recorta o primeiro objeto JSON válido. */
  function parseContent(content) {
    let text = String(content || "").trim();
    text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start === -1 || end === -1 || end <= start) {
      throw new AIError("A resposta da IA não contém um JSON válido.");
    }
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch (error) {
      throw new AIError("Não foi possível interpretar o JSON retornado pela IA.", {
        detail: String(error.message),
      });
    }
  }

  function cleanString(value) {
    return typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "";
  }

  /** Garante que o objeto tenha o formato esperado pelo preenchedor. */
  function normalizeSa(raw, input) {
    const warnings = [];
    if (!raw || typeof raw !== "object") throw new AIError("A IA não retornou um objeto válido.");

    const sa = {
      titulo: cleanString(raw.titulo) || "Situação de Aprendizagem",
      estrategias: [],
      contextualizacao: cleanString(raw.contextualizacao),
      desafio: cleanString(raw.desafio),
      resultados: [],
      capacidades: [],
      recursos: {
        materialConsumo: "",
        ferramentas: "",
        epis: "",
        epcs: "",
        equipamentos: "",
        instrumentos: "",
        bibliografia: "",
      },
    };

    if (Array.isArray(raw.estrategias)) {
      raw.estrategias.forEach(function (strategy) {
        if (STRATEGIES.indexOf(strategy) !== -1 && sa.estrategias.indexOf(strategy) === -1) {
          sa.estrategias.push(strategy);
        }
      });
    }
    if (input && input.estrategia && input.estrategia !== "auto" && sa.estrategias.indexOf(input.estrategia) === -1) {
      sa.estrategias = [input.estrategia];
    }
    if (sa.estrategias.length === 0) {
      sa.estrategias = ["Projeto"];
      warnings.push("A IA não indicou uma estratégia válida; foi marcado “Projeto”.");
    }

    if (Array.isArray(raw.resultados)) {
      sa.resultados = raw.resultados.map(cleanString).filter(Boolean);
    }
    if (sa.resultados.length === 0) {
      throw new AIError("A IA não retornou os resultados/entregas esperados.");
    }

    if (Array.isArray(raw.capacidades)) {
      const rawCapacidades = raw.capacidades;
      sa.capacidades = rawCapacidades
        .map(function (item) {
          return {
            capacidade: cleanString(item && item.capacidade),
            conhecimentos: cleanString(item && item.conhecimentos),
            criterio: cleanString(item && item.criterio),
            critico: Boolean(item && item.critico),
            desejavel: Boolean(item && item.desejavel),
          };
        })
        .filter(function (item) {
          return item.capacidade.length > 0;
        })
        .slice(0, 8);
      if (rawCapacidades.length > 8) {
        warnings.push("Foram mantidas apenas as oito primeiras capacidades (limite do modelo).");
      }
    }
    // Crítico e Desejável são mutuamente exclusivos; se a IA marcar os dois,
    // mantém apenas o crítico.
    var exclusivoConflito = false;
    sa.capacidades.forEach(function (capability) {
      if (capability.critico && capability.desejavel) {
        capability.desejavel = false;
        exclusivoConflito = true;
      }
    });
    if (exclusivoConflito) {
      warnings.push('Havia critérios marcados como críticos e desejáveis ao mesmo tempo; foi mantida apenas a classificação "crítico".');
    }
    if (sa.capacidades.length === 0) {
      throw new AIError("A IA não retornou capacidades. Gere novamente ou ajuste a problemática.");
    }
    if (sa.capacidades.length < 3) {
      warnings.push("Foram geradas menos de três capacidades; complemente na etapa de revisão.");
    }

    const recursos = raw.recursos || {};
    Object.keys(sa.recursos).forEach(function (key) {
      sa.recursos[key] = cleanString(recursos[key]);
    });

    if (sa.contextualizacao.length < 400) {
      throw new AIError("A contextualização retornada ficou curta demais. Tente novamente com mais detalhes na problemática.");
    }
    if (sa.desafio.length < 200) {
      throw new AIError("O desafio retornado ficou curto demais. Tente novamente com mais detalhes.");
    }

    return { sa: sa, warnings: warnings };
  }

  async function generate(options) {
    const apiKey = String(options.apiKey || "").trim();
    if (!apiKey) throw new AIError("Informe sua chave de API da OpenAI.");
    const model = String(options.model || "gpt-4o-mini").trim();
    const input = options.input;
    const reasoning = isReasoningModel(model);

    const payload = {
      model: model,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: buildUserPrompt(input) },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "situacao_aprendizagem_ep190",
          strict: true,
          schema: SA_SCHEMA,
        },
      },
    };

    if (reasoning) {
      payload.max_completion_tokens = 12000;
    } else {
      payload.max_tokens = 5000;
      payload.temperature = typeof options.temperature === "number" ? options.temperature : 0.4;
    }

    let data;
    try {
      data = await requestCompletion(payload, apiKey, options.signal, options.onProgress);
    } catch (error) {
      const unsupportedFormat =
        error instanceof AIError &&
        error.status === 400 &&
        /response_format|json_schema|schema/i.test(String(error.detail || ""));
      if (!unsupportedFormat) throw error;

      // Modelos/proxies sem Structured Outputs: tenta o modo JSON genérico.
      payload.response_format = { type: "json_object" };
      if (options.onProgress) options.onProgress("Modelo sem schema estrito — usando modo JSON compatível…");
      data = await requestCompletion(payload, apiKey, options.signal, options.onProgress);
    }

    if (data && data.error) {
      throw new AIError(data.error.message || "A OpenAI retornou um erro.", { detail: data.error.message });
    }

    const choice = (data.choices && data.choices[0]) || null;
    if (!choice) throw new AIError("A OpenAI não retornou conteúdo.");
    if (choice.finish_reason === "length") {
      throw new AIError("O conteúdo gerado excedeu o limite de tokens. Tente reduzir o texto ou usar outro modelo.");
    }

    const parsed = parseContent(choice.message && choice.message.content);
    return normalizeSa(parsed, input);
  }

  /* ------------------------------------------------------------------ */
  /* Modo proxy (Netlify Function)                                      */
  /* ------------------------------------------------------------------ */

  const PROXY_PATH = "/api/generate";

  function isProxyAvailable() {
    if (typeof window === "undefined" || !window.location) return false;
    // Só tenta o proxy quando servido por http(s) (Netlify ou `netlify dev`),
    // nunca ao abrir o index.html via file://.
    return /^https?:$/.test(window.location.protocol);
  }

  async function generateViaProxy(options) {
    const input = options.input;
    const controller = new AbortController();
    const timeout = setTimeout(function () {
      controller.abort();
    }, 150000);

    const abortListener = function () {
      controller.abort();
    };
    if (options.signal) options.signal.addEventListener("abort", abortListener);

    try {
      if (options.onProgress) options.onProgress("Enviando ao servidor…");
      const response = await fetch(PROXY_PATH, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: String(options.model || "gpt-4o-mini").trim(),
          temperature: typeof options.temperature === "number" ? options.temperature : 0.4,
          input: input,
        }),
        signal: controller.signal,
      });

      const raw = await response.text();
      let data = null;
      try {
        data = JSON.parse(raw);
      } catch (_) {
        data = null;
      }

      if (!response.ok || !data || data.error) {
        const serverError = (data && data.error) || {};
        throw new AIError(
          serverError.message || "Falha no servidor (HTTP " + response.status + ").",
          { status: response.status, detail: serverError.detail }
        );
      }

      return { sa: data.sa, warnings: data.warnings || [] };
    } finally {
      clearTimeout(timeout);
      if (options.signal) options.signal.removeEventListener("abort", abortListener);
    }
  }

  root.EP190AI = {
    generate: generate,
    generateViaProxy: generateViaProxy,
    isProxyAvailable: isProxyAvailable,
    STRATEGIES: STRATEGIES,
    AIError: AIError,
    _schema: SA_SCHEMA,
    _prompt: SYSTEM_PROMPT,
  };
})(typeof window !== "undefined" ? window : globalThis);
