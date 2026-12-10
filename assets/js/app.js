/* Gerador EP-190 — lógica da interface. */
(function () {
  "use strict";

  var STORAGE_DRAFT = "ep190.draft.v2";
  var STORAGE_KEY = "ep190.apiKey";
  var STORAGE_REMEMBER = "ep190.rememberKey";
  var MAX_CAPACIDADES = 8;

  var state = {
    step: 1,
    maxStep: 1,
    sa: null,
    demo: false,
    warnings: [],
    header: null,
    generating: false,
    controller: null,
    progressTimer: null,
  };

  var els = {};
  var draftTimer = null;

  var PROGRESS_STAGES = [
    "Analisando a problemática…",
    "Estruturando a contextualização…",
    "Redigindo o desafio…",
    "Definindo capacidades e critérios…",
    "Selecionando recursos e bibliografia…",
    "Revisando a coerência do plano…",
  ];

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    [
      "segmento", "curso", "unidadeCurricular", "instrutor", "dataPlano",
      "responsavelValidacao", "dataValidacao", "problematica", "desafio",
      "contextoAdicional", "capacidadesInformadas", "estrategia", "apiKey",
      "rememberKey", "toggleKey", "modelo", "modeloCustom", "temperatura",
      "temperaturaValue", "temperaturaHint", "btnGenerate", "btnDemo",
      "btnCancel", "generationStatus", "generationStatusText", "generationProgress",
      "generationError", "generationErrorTitle", "generationErrorMessage",
      "generationErrorDetail", "reviewNotice", "reviewSummary", "rvEstrategias",
      "rvContextualizacao", "rvDesafio", "rvResultados", "rvContextualizacaoCount",
      "rvDesafioCount", "rvCapacidadesBody", "rvCapacidadesCount", "btnAddCapacidade",
      "rvMaterial", "rvFerramentas", "rvEpis", "rvEpcs", "rvEquipamentos",
      "rvInstrumentos", "rvBibliografia", "btnDownload", "btnRegenerate",
      "summarySegmento", "summaryCurso", "summaryUnidade", "summaryInstrutor",
      "summaryGenerated", "problematicaCount", "desafioCount",
      "keyModeServer", "keyModeOwn", "ownKeySection", "serverModeNote",
      "securityNoteText",
    ].forEach(function (id) {
      els[id] = document.getElementById(id);
    });

    if (!window.EP190_TEMPLATE_BASE64 || !window.EP190Filler || !window.JSZip || !window.EP190AI) {
      showFatal("Não foi possível carregar os componentes da página. Verifique se a pasta assets está completa.");
      return;
    }

    els.dataPlano.value = todayIso();
    restoreDraft();
    restoreKey();
    initKeyMode();
    bindEvents();
    updateModelUI();
    updateKeyModeUI();
    updateCounters();
    updateSummary();
    growAll();
    goTo(1);
  }

  /* ------------------------------------------------------------------ */
  /* Navegação                                                          */
  /* ------------------------------------------------------------------ */

  function goTo(step) {
    if (step < 1 || step > state.maxStep) return;
    state.step = step;

    document.querySelectorAll("[data-step-panel]").forEach(function (panel) {
      panel.hidden = Number(panel.getAttribute("data-step-panel")) !== step;
    });

    document.querySelectorAll(".wizard-step").forEach(function (button) {
      var number = Number(button.getAttribute("data-step"));
      button.classList.toggle("is-active", number === step);
      button.classList.toggle("is-done", number < step && number <= state.maxStep);
      button.disabled = number > state.maxStep;
      if (number === step) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    });

    if (step === 4) {
      renderReviewSummary();
      growAll();
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function advance(step) {
    if (!validateStep(state.step)) {
      var firstInvalid = document.querySelector(".is-invalid");
      if (firstInvalid && typeof firstInvalid.focus === "function") firstInvalid.focus();
      return;
    }
    state.maxStep = Math.max(state.maxStep, step);
    goTo(step);
  }

  /* ------------------------------------------------------------------ */
  /* Validação                                                          */
  /* ------------------------------------------------------------------ */

  function validateStep(step) {
    if (step === 1) {
      var ok = true;
      ok = requireField("segmento", "Informe o segmento.") && ok;
      ok = requireField("curso", "Informe o curso.") && ok;
      ok = requireField("unidadeCurricular", "Informe a(s) unidade(s) curricular(es).") && ok;
      ok = requireField("instrutor", "Informe o nome do instrutor.") && ok;
      if (!els.dataPlano.value) els.dataPlano.value = todayIso();
      return ok;
    }

    if (step === 2) {
      var ok2 = true;
      var problematica = els.problematica.value.trim();
      var desafio = els.desafio.value.trim();
      if (problematica.length < 80) {
        setInvalid("problematica", "Descreva a problemática com pelo menos 80 caracteres (há " + problematica.length + ").");
        ok2 = false;
      } else clearInvalid("problematica");
      if (desafio.length < 40) {
        setInvalid("desafio", "Descreva o desafio com pelo menos 40 caracteres (há " + desafio.length + ").");
        ok2 = false;
      } else clearInvalid("desafio");

      var linhas = els.capacidadesInformadas.value.split("\n").map(function (line) {
        return line.trim();
      }).filter(Boolean);
      if (linhas.length > MAX_CAPACIDADES) {
        setInvalid("capacidadesInformadas", "Informe no máximo " + MAX_CAPACIDADES + " capacidades (há " + linhas.length + ").");
        ok2 = false;
      } else clearInvalid("capacidadesInformadas");
      return ok2;
    }

    if (step === 3) {
      if (getKeyMode() === "own") {
        var key = els.apiKey.value.trim();
        if (!key) {
          setInvalid("apiKey", "Informe sua chave de API da OpenAI.");
          return false;
        }
        if (!/^sk-[A-Za-z0-9_\-]+$/.test(key) || key.length < 20) {
          setInvalid("apiKey", "A chave parece inválida. Ela começa com “sk-” e tem mais de 20 caracteres.");
          return false;
        }
        clearInvalid("apiKey");
      }
      if (els.modelo.value === "custom" && !els.modeloCustom.value.trim()) {
        setInvalid("modeloCustom", "Informe o nome do modelo.");
        return false;
      }
      clearInvalid("modeloCustom");
      return true;
    }

    return true;
  }

  function requireField(id, message) {
    var element = els[id];
    if (String(element.value || "").trim() === "") {
      setInvalid(id, message);
      return false;
    }
    clearInvalid(id);
    return true;
  }

  function feedbackFor(id) {
    return document.querySelector('[data-error-for="' + id + '"]');
  }

  function setInvalid(id, message) {
    var element = els[id];
    if (!element) return;
    element.classList.add("is-invalid");
    var feedback = feedbackFor(id);
    if (feedback) {
      feedback.textContent = message;
      feedback.classList.add("d-block");
    }
  }

  function clearInvalid(id) {
    var element = els[id];
    if (!element) return;
    element.classList.remove("is-invalid");
    var feedback = feedbackFor(id);
    if (feedback) {
      feedback.classList.remove("d-block");
      feedback.textContent = "";
    }
  }

  /* ------------------------------------------------------------------ */
  /* Eventos                                                            */
  /* ------------------------------------------------------------------ */

  function bindEvents() {
    document.querySelectorAll("[data-next]").forEach(function (button) {
      button.addEventListener("click", function () {
        advance(Number(button.getAttribute("data-next")));
      });
    });
    document.querySelectorAll("[data-prev]").forEach(function (button) {
      button.addEventListener("click", function () {
        goTo(Number(button.getAttribute("data-prev")));
      });
    });
    document.querySelectorAll(".wizard-step").forEach(function (button) {
      button.addEventListener("click", function () {
        var step = Number(button.getAttribute("data-step"));
        if (step <= state.maxStep) goTo(step);
      });
    });

    var draftFields = [
      "segmento", "curso", "unidadeCurricular", "instrutor", "dataPlano",
      "responsavelValidacao", "dataValidacao", "problematica", "desafio",
      "contextoAdicional", "capacidadesInformadas", "estrategia", "modelo",
      "modeloCustom", "temperatura",
    ];
    draftFields.forEach(function (id) {
      var element = els[id];
      if (!element) return;
      element.addEventListener("input", function () {
        clearInvalid(id);
        updateSummary();
        updateCounters();
        scheduleDraftSave();
      });
      element.addEventListener("change", function () {
        updateSummary();
        scheduleDraftSave();
      });
    });

    els.problematica.addEventListener("input", function () {
      grow(els.problematica);
    });
    els.desafio.addEventListener("input", function () {
      grow(els.desafio);
    });

    els.modelo.addEventListener("change", function () {
      updateModelUI();
      scheduleDraftSave();
    });
    els.modeloCustom.addEventListener("input", function () {
      updateModelUI();
      scheduleDraftSave();
    });
    els.temperatura.addEventListener("input", function () {
      updateTemperatureLabel();
    });

    els.toggleKey.addEventListener("click", function () {
      var visible = els.apiKey.type === "text";
      els.apiKey.type = visible ? "password" : "text";
      els.toggleKey.innerHTML = '<i class="bi ' + (visible ? "bi-eye" : "bi-eye-slash") + '"></i>';
      els.toggleKey.setAttribute("aria-label", visible ? "Mostrar a chave" : "Ocultar a chave");
    });

    els.rememberKey.addEventListener("change", function () {
      if (els.rememberKey.checked && els.apiKey.value.trim()) {
        storeKey(els.apiKey.value.trim());
      } else if (!els.rememberKey.checked) {
        clearStoredKey();
      }
    });

    els.keyModeServer.addEventListener("change", function () {
      updateKeyModeUI();
      scheduleDraftSave();
    });
    els.keyModeOwn.addEventListener("change", function () {
      updateKeyModeUI();
      scheduleDraftSave();
    });

    els.btnGenerate.addEventListener("click", function () {
      generate(false);
    });
    els.btnDemo.addEventListener("click", function () {
      generate(true);
    });
    els.btnCancel.addEventListener("click", function () {
      if (state.controller) state.controller.abort();
    });
    els.btnRegenerate.addEventListener("click", function () {
      goTo(3);
      window.setTimeout(function () {
        els.btnGenerate.focus();
      }, 300);
    });

    els.btnDownload.addEventListener("click", download);
    els.btnAddCapacidade.addEventListener("click", addCapacityRow);

    els.rvCapacidadesBody.addEventListener("click", function (event) {
      var button = event.target.closest(".js-remove-cap");
      if (!button) return;
      if (els.rvCapacidadesBody.querySelectorAll("tr").length <= 1) {
        toast("É necessário manter pelo menos uma capacidade.", "warning");
        return;
      }
      button.closest("tr").remove();
      updateCapacityCount();
    });

    els.rvEstrategias.addEventListener("change", function (event) {
      if (!event.target.matches(".js-strategy")) return;
      var checked = els.rvEstrategias.querySelectorAll(".js-strategy:checked");
      if (checked.length > 2) {
        event.target.checked = false;
        toast("O EP-190 permite marcar no máximo duas estratégias.", "warning");
      }
    });

    ["rvContextualizacao", "rvDesafio"].forEach(function (id) {
      els[id].addEventListener("input", function () {
        updateReviewCounts();
        grow(els[id]);
      });
    });

    els.rvCapacidadesBody.addEventListener("input", function (event) {
      if (event.target.matches("textarea")) grow(event.target);
    });

    // Crítico e Desejável são mutuamente exclusivos por capacidade.
    els.rvCapacidadesBody.addEventListener("change", function (event) {
      var checkbox = event.target;
      if (!checkbox.matches(".js-crit, .js-desej") || !checkbox.checked) return;
      var row = checkbox.closest("tr");
      var other = row.querySelector(checkbox.matches(".js-crit") ? ".js-desej" : ".js-crit");
      if (other) other.checked = false;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Resumo e contadores                                                */
  /* ------------------------------------------------------------------ */

  function updateSummary() {
    setText(els.summarySegmento, els.segmento.value, "—");
    setText(els.summaryCurso, els.curso.value, "—");
    setText(els.summaryUnidade, els.unidadeCurricular.value, "—");
    setText(els.summaryInstrutor, els.instrutor.value, "—");
  }

  function setText(element, value, fallback) {
    var text = String(value || "").trim();
    element.textContent = text || fallback;
    element.classList.toggle("text-secondary", !text);
  }

  function updateCounters() {
    updateCounter(els.problematica, els.problematicaCount, 80, 6000);
    updateCounter(els.desafio, els.desafioCount, 40, 4000);
  }

  function updateCounter(input, counter, minimum, maximum) {
    var length = input.value.trim().length;
    counter.textContent = length.toLocaleString("pt-BR") + " / " + maximum.toLocaleString("pt-BR");
    counter.classList.toggle("is-below", length > 0 && length < minimum);
    counter.classList.toggle("is-ok", length >= minimum);
  }

  function updateTemperatureLabel() {
    var value = Number(els.temperatura.value);
    els.temperaturaValue.textContent = value.toFixed(1).replace(".", ",");
  }

  function updateModelUI() {
    var custom = els.modelo.value === "custom";
    els.modeloCustom.hidden = !custom;
    var model = custom ? els.modeloCustom.value.trim() : els.modelo.value;
    var reasoning = /^(gpt-5|o[1-9])/i.test(model);
    els.temperatura.disabled = reasoning;
    els.temperaturaHint.textContent = reasoning
      ? "Modelos de raciocínio não aceitam ajuste de criatividade."
      : "Valores baixos deixam o texto mais previsível; altos, mais variado.";
    updateTemperatureLabel();
  }

  function initKeyMode() {
    var proxyAvailable = window.EP190AI.isProxyAvailable();
    var saved = null;
    try {
      var draft = JSON.parse(localStorage.getItem(STORAGE_DRAFT) || "{}");
      saved = draft.keyMode;
    } catch (_) {
      saved = null;
    }
    var mode = saved === "own" ? "own" : saved === "server" ? "server" : proxyAvailable ? "server" : "own";
    els.keyModeServer.checked = mode === "server";
    els.keyModeOwn.checked = mode === "own";
  }

  function getKeyMode() {
    return els.keyModeOwn.checked ? "own" : "server";
  }

  function updateKeyModeUI() {
    var server = getKeyMode() === "server";
    els.ownKeySection.hidden = server;
    els.serverModeNote.hidden = !server;
    if (server) {
      els.securityNoteText.innerHTML =
        "<strong>Chave usada no servidor (Netlify).</strong> " +
        "Sua chave pessoal não é usada. O conteúdo é gerado pela chave compartilhada " +
        "configurada como OPENAI_API_KEY, com limite de uso por segurança.";
    } else {
      els.securityNoteText.innerHTML =
        "<strong>Chave somente neste navegador.</strong> " +
        "Ela não passa por nenhum servidor nosso e não é gravada, a menos que você marque “Lembrar”. " +
        "Para uso institucional em página pública, prefira a chave do servidor.";
    }
  }

  /* ------------------------------------------------------------------ */
  /* Geração                                                            */
  /* ------------------------------------------------------------------ */

  async function generate(useDemo) {
    if (state.generating) return;
    if (!validateStep(1) || !validateStep(2)) {
      toast("Revise os dados das etapas anteriores.", "warning");
      return;
    }
    if (!useDemo && !validateStep(3)) return;

    hideError();
    state.header = collectHeader();
    state.demo = useDemo;
    state.warnings = [];
    state.controller = new AbortController();
    setGenerating(true);

    try {
      var result;
      if (useDemo) {
        if (els.rememberKey.checked && els.apiKey.value.trim()) storeKey(els.apiKey.value.trim());
        startProgress(true);
        await delay(700);
        result = { sa: clone(window.EP190_DEMO.sa), warnings: [] };
      } else {
        if (getKeyMode() === "own" && els.rememberKey.checked) storeKey(els.apiKey.value.trim());
        startProgress(false);
        var input = {
          segmento: els.segmento.value.trim(),
          curso: els.curso.value.trim(),
          unidadeCurricular: els.unidadeCurricular.value.trim(),
          instrutor: els.instrutor.value.trim(),
          problematica: els.problematica.value.trim(),
          desafio: els.desafio.value.trim(),
          contextoAdicional: els.contextoAdicional.value.trim(),
          capacidadesInformadas: els.capacidadesInformadas.value.trim(),
          estrategia: els.estrategia.value,
        };
        if (getKeyMode() === "server") {
          result = await window.EP190AI.generateViaProxy({
            model: getModel(),
            temperature: Number(els.temperatura.value),
            input: input,
            signal: state.controller.signal,
          });
        } else {
          result = await window.EP190AI.generate({
            apiKey: els.apiKey.value.trim(),
            model: getModel(),
            temperature: Number(els.temperatura.value),
            input: input,
            signal: state.controller.signal,
          });
        }
      }

      state.sa = result.sa;
      state.warnings = result.warnings || [];
      finishProgress();
      await delay(350);
      completeGeneration();
    } catch (error) {
      stopProgress();
      showGenerationError(error);
    } finally {
      setGenerating(false);
      state.controller = null;
    }
  }

  function completeGeneration() {
    state.maxStep = 4;
    renderReview();
    goTo(4);
    updateGeneratedSummary();
    toast(
      state.demo
        ? "Exemplo carregado. Revise o conteúdo e baixe a planilha."
        : "Situação de aprendizagem gerada. Revise antes de baixar.",
      "success"
    );
  }

  function getModel() {
    if (els.modelo.value === "custom") return els.modeloCustom.value.trim();
    return els.modelo.value;
  }

  function setGenerating(on) {
    state.generating = on;
    els.btnGenerate.disabled = on;
    els.btnDemo.disabled = on;
    els.btnCancel.hidden = !on;
    els.generationStatus.hidden = !on;
    document.querySelector('[data-step-panel="3"]').setAttribute("aria-busy", String(on));
    if (!on) stopProgress();
  }

  function startProgress(fast) {
    stopProgress();
    els.generationStatus.hidden = false;
    els.generationProgress.style.width = "8%";
    els.generationStatusText.textContent = fast ? "Carregando exemplo…" : PROGRESS_STAGES[0];
    var index = 0;
    var percent = 8;
    state.progressTimer = window.setInterval(function () {
      index = Math.min(index + 1, PROGRESS_STAGES.length - 1);
      percent = Math.min(92, percent + 12 + Math.random() * 8);
      els.generationProgress.style.width = percent.toFixed(0) + "%";
      els.generationStatusText.textContent = fast ? "Preparando conteúdo de demonstração…" : PROGRESS_STAGES[index];
    }, fast ? 250 : 2600);
  }

  function finishProgress() {
    stopProgress();
    els.generationProgress.style.width = "100%";
    els.generationStatusText.textContent = "Conteúdo pronto.";
  }

  function stopProgress() {
    if (state.progressTimer) {
      window.clearInterval(state.progressTimer);
      state.progressTimer = null;
    }
  }

  function hideError() {
    els.generationError.classList.add("d-none");
    els.generationErrorDetail.textContent = "";
  }

  function showGenerationError(error) {
    stopProgress();
    var title = "Não foi possível gerar.";
    var message = error && error.message ? error.message : "Erro inesperado.";
    var detail = error && error.detail ? String(error.detail) : "";

    if (error && error.name === "AbortError") {
      title = "Geração interrompida.";
      message = "A geração foi cancelada ou excedeu o tempo limite. Tente novamente.";
      detail = "";
    } else if (error instanceof TypeError && /fetch|network/i.test(error.message)) {
      title = "Falha de conexão.";
      message = "Não foi possível acessar api.openai.com. Verifique sua internet, bloqueadores de anúncio ou proxy.";
    } else if (error && error.status === 401) {
      title = "Chave inválida.";
    } else if (error && error.status === 429) {
      title = "Limite de uso atingido.";
    }

    els.generationErrorTitle.textContent = title;
    els.generationErrorMessage.textContent = message;
    els.generationErrorDetail.textContent = truncate(detail, 400);
    els.generationError.classList.remove("d-none");
    els.generationError.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  /* ------------------------------------------------------------------ */
  /* Revisão                                                            */
  /* ------------------------------------------------------------------ */

  function renderReview() {
    renderReviewSummary();
    renderReviewNotice();

    els.rvContextualizacao.value = state.sa.contextualizacao || "";
    els.rvDesafio.value = state.sa.desafio || "";
    els.rvResultados.value = (state.sa.resultados || []).join("\n");

    els.rvEstrategias.innerHTML = window.EP190AI.STRATEGIES.map(function (strategy, index) {
      var checked = state.sa.estrategias.indexOf(strategy) !== -1;
      var id = "rvStrategy" + index;
      return (
        '<label class="strategy-option" for="' + id + '">' +
        '<input class="form-check-input js-strategy" type="checkbox" id="' + id + '" value="' + esc(strategy) + '"' +
        (checked ? " checked" : "") + ">" +
        esc(strategy) +
        "</label>"
      );
    }).join("");

    els.rvCapacidadesBody.innerHTML = "";
    (state.sa.capacidades || []).forEach(function (capability) {
      els.rvCapacidadesBody.appendChild(createCapacityRow(capability));
    });

    var recursos = state.sa.recursos || {};
    els.rvMaterial.value = recursos.materialConsumo || "";
    els.rvFerramentas.value = recursos.ferramentas || "";
    els.rvEpis.value = recursos.epis || "";
    els.rvEpcs.value = recursos.epcs || "";
    els.rvEquipamentos.value = recursos.equipamentos || "";
    els.rvInstrumentos.value = recursos.instrumentos || "";
    els.rvBibliografia.value = recursos.bibliografia || "";

    growAll();
    updateReviewCounts();
    updateCapacityCount();
  }

  function renderReviewSummary() {
    var header = collectHeader();
    var sa = state.sa || {};
    var chips = [
      chip("mortarboard", header.curso),
      chip("book", header.unidadeCurricular),
      chip("person-badge", header.instrutor),
      chip("calendar3", header.data),
      chip("diagram-3", (sa.capacidades || []).length + " capacidades"),
      chip("list-check", (sa.resultados || []).length + " entregas"),
    ];
    if (state.demo) chips.push('<span class="summary-chip"><i class="bi bi-lightning-charge"></i><strong>Demonstração</strong></span>');
    els.reviewSummary.innerHTML = chips.join("");
  }

  function chip(icon, value) {
    if (!value) return "";
    return '<span class="summary-chip"><i class="bi bi-' + icon + '"></i>' + esc(value) + "</span>";
  }

  function renderReviewNotice() {
    var parts = [];
    if (state.demo) {
      parts.push(
        '<div class="alert alert-info d-flex gap-2 align-items-start">' +
          '<i class="bi bi-lightning-charge-fill"></i>' +
          "<div><strong>Conteúdo de demonstração.</strong> Os dados abaixo são fictícios e servem para testar o download. " +
          'Para gerar com a sua problemática, volte à etapa 3 e use “Gerar situação de aprendizagem”.</div>' +
        "</div>"
      );
    }
    if (state.warnings && state.warnings.length) {
      parts.push(
        '<div class="alert alert-warning"><strong>Atenção:</strong> ' + esc(state.warnings.join(" ")) + "</div>"
      );
    }
    els.reviewNotice.innerHTML = parts.join("");
  }

  function createCapacityRow(capability) {
    var row = document.createElement("tr");
    row.innerHTML =
      '<td><textarea class="form-control js-cap" rows="3" aria-label="Capacidade">' + esc(capability.capacidade) + "</textarea></td>" +
      '<td><textarea class="form-control js-con" rows="3" aria-label="Conhecimentos">' + esc(capability.conhecimentos) + "</textarea></td>" +
      '<td><textarea class="form-control js-cri" rows="3" aria-label="Critério de avaliação">' + esc(capability.criterio) + "</textarea></td>" +
      '<td class="text-center"><input class="form-check-input js-crit" type="checkbox" aria-label="Critério crítico"' + (capability.critico ? " checked" : "") + "></td>" +
      '<td class="text-center"><input class="form-check-input js-desej" type="checkbox" aria-label="Critério desejável"' + (capability.desejavel ? " checked" : "") + "></td>" +
      '<td class="text-end"><button type="button" class="btn btn-outline-danger btn-icon js-remove-cap" aria-label="Remover capacidade">' +
      '<i class="bi bi-trash"></i></button></td>';
    return row;
  }

  function addCapacityRow() {
    var rows = els.rvCapacidadesBody.querySelectorAll("tr").length;
    if (rows >= MAX_CAPACIDADES) {
      toast("O modelo comporta no máximo " + MAX_CAPACIDADES + " capacidades.", "warning");
      return;
    }
    var row = createCapacityRow({ capacidade: "", conhecimentos: "", criterio: "", critico: true, desejavel: false });
    els.rvCapacidadesBody.appendChild(row);
    updateCapacityCount();
    row.querySelector("textarea").focus();
  }

  function updateCapacityCount() {
    var count = els.rvCapacidadesBody.querySelectorAll("tr").length;
    els.rvCapacidadesCount.textContent = count + " / " + MAX_CAPACIDADES;
  }

  function updateReviewCounts() {
    els.rvContextualizacaoCount.textContent = els.rvContextualizacao.value.trim().length.toLocaleString("pt-BR") + " caracteres";
    els.rvDesafioCount.textContent = els.rvDesafio.value.trim().length.toLocaleString("pt-BR") + " caracteres";
  }

  function collectReview() {
    var strategies = Array.prototype.map.call(
      els.rvEstrategias.querySelectorAll(".js-strategy:checked"),
      function (input) {
        return input.value;
      }
    );
    if (strategies.length === 0) throw new Error("Marque pelo menos uma estratégia de aprendizagem.");
    if (strategies.length > 2) throw new Error("Marque no máximo duas estratégias.");

    var contextualizacao = els.rvContextualizacao.value.trim();
    var desafio = els.rvDesafio.value.trim();
    if (contextualizacao.length < 200) throw new Error("A contextualização está muito curta (mínimo de 200 caracteres).");
    if (desafio.length < 100) throw new Error("O desafio está muito curto (mínimo de 100 caracteres).");

    var resultados = els.rvResultados.value
      .split("\n")
      .map(function (line) {
        return line.replace(/^\s*\d+[.)\-]\s*/, "").trim();
      })
      .filter(Boolean);
    if (resultados.length === 0) throw new Error("Informe pelo menos um resultado/entrega esperado.");

    var capacidades = [];
    els.rvCapacidadesBody.querySelectorAll("tr").forEach(function (row) {
      var critico = row.querySelector(".js-crit").checked;
      var desejavel = row.querySelector(".js-desej").checked;
      if (critico && desejavel) desejavel = false; // mutuamente exclusivos
      var capability = {
        capacidade: row.querySelector(".js-cap").value.trim(),
        conhecimentos: row.querySelector(".js-con").value.trim(),
        criterio: row.querySelector(".js-cri").value.trim(),
        critico: critico,
        desejavel: desejavel,
      };
      if (!capability.capacidade && !capability.conhecimentos && !capability.criterio) return;
      if (!capability.capacidade) throw new Error("Toda capacidade precisa de uma descrição.");
      if (!capability.criterio) throw new Error("Toda capacidade precisa de um critério de avaliação.");
      capacidades.push(capability);
    });
    if (capacidades.length === 0) throw new Error("Informe pelo menos uma capacidade.");
    if (capacidades.length > MAX_CAPACIDADES) throw new Error("Máximo de " + MAX_CAPACIDADES + " capacidades.");

    var recursos = {
      materialConsumo: els.rvMaterial.value.trim(),
      ferramentas: els.rvFerramentas.value.trim(),
      epis: els.rvEpis.value.trim(),
      epcs: els.rvEpcs.value.trim(),
      equipamentos: els.rvEquipamentos.value.trim(),
      instrumentos: els.rvInstrumentos.value.trim(),
      bibliografia: els.rvBibliografia.value.trim(),
    };

    return {
      titulo: (state.sa && state.sa.titulo) || "",
      estrategias: strategies,
      contextualizacao: contextualizacao,
      desafio: desafio,
      resultados: resultados,
      capacidades: capacidades,
      recursos: recursos,
    };
  }

  /* ------------------------------------------------------------------ */
  /* Download                                                           */
  /* ------------------------------------------------------------------ */

  async function download() {
    var sa;
    try {
      sa = collectReview();
    } catch (error) {
      showReviewAlert(error.message);
      return;
    }

    var button = els.btnDownload;
    var original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = '<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>Gerando planilha…';
    els.reviewNotice.querySelectorAll(".alert-danger.js-review-error").forEach(function (node) {
      node.remove();
    });

    try {
      var template = base64ToBytes(window.EP190_TEMPLATE_BASE64);
      var output = await window.EP190Filler.fill(template, {
        segmento: els.segmento.value.trim(),
        curso: els.curso.value.trim(),
        unidadeCurricular: els.unidadeCurricular.value.trim(),
        instrutor: els.instrutor.value.trim(),
        data: formatDate(els.dataPlano.value),
        responsavelValidacao: els.responsavelValidacao.value.trim(),
        dataValidacao: formatDate(els.dataValidacao.value),
        sa: sa,
      }, window.JSZip);

      var filename = buildFilename(els.curso.value, els.unidadeCurricular.value);
      var blob = new Blob([output], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      var url = URL.createObjectURL(blob);
      var link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 4000);

      els.reviewNotice.insertAdjacentHTML(
        "afterbegin",
        '<div class="alert alert-success d-flex gap-2 align-items-start">' +
          '<i class="bi bi-check-circle-fill"></i><div><strong>Planilha gerada.</strong> ' +
          "O arquivo <code>" + esc(filename) + "</code> foi baixado. Abra no Excel para conferir a formatação original.</div></div>"
      );
      toast("Planilha baixada com sucesso.", "success");
    } catch (error) {
      showReviewAlert("Não foi possível gerar a planilha: " + (error.message || "erro inesperado."));
    } finally {
      button.disabled = false;
      button.innerHTML = original;
    }
  }

  function showReviewAlert(message) {
    els.reviewNotice.insertAdjacentHTML(
      "afterbegin",
      '<div class="alert alert-danger alert-dismissible js-review-error d-flex gap-2 align-items-start">' +
        '<i class="bi bi-exclamation-triangle-fill"></i><div>' + esc(message) + "</div>" +
        '<button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Fechar"></button></div>'
    );
    els.reviewNotice.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function buildFilename(curso, unidade) {
    var base = "EP-190 - " + (curso || "Curso") + (unidade ? " - " + unidade : "");
    base = base.replace(/[<>:"/\\|?*\u0000-\u001F]/g, "").replace(/\s+/g, " ").trim();
    if (base.length > 120) base = base.slice(0, 120).trim();
    return base + ".xlsx";
  }

  /* ------------------------------------------------------------------ */
  /* Persistência                                                       */
  /* ------------------------------------------------------------------ */

  function scheduleDraftSave() {
    window.clearTimeout(draftTimer);
    draftTimer = window.setTimeout(saveDraft, 450);
  }

  function saveDraft() {
    try {
      var draft = {};
      [
        "segmento", "curso", "unidadeCurricular", "instrutor", "dataPlano",
        "responsavelValidacao", "dataValidacao", "problematica", "desafio",
        "contextoAdicional", "capacidadesInformadas", "estrategia", "modelo",
        "modeloCustom", "temperatura",
      ].forEach(function (id) {
        draft[id] = els[id].value;
      });
      draft.keyMode = getKeyMode();
      localStorage.setItem(STORAGE_DRAFT, JSON.stringify(draft));
    } catch (_) {
      /* localStorage indisponível (modo privado) — ignora */
    }
  }

  function restoreDraft() {
    try {
      var raw = localStorage.getItem(STORAGE_DRAFT);
      if (!raw) return;
      var draft = JSON.parse(raw);
      Object.keys(draft).forEach(function (id) {
        if (els[id] && typeof draft[id] === "string") els[id].value = draft[id];
      });
    } catch (_) {
      /* draft inválido — ignora */
    }
  }

  function restoreKey() {
    try {
      var remember = localStorage.getItem(STORAGE_REMEMBER) === "1";
      var key = localStorage.getItem(STORAGE_KEY);
      if (remember && key) {
        els.apiKey.value = key;
        els.rememberKey.checked = true;
      }
    } catch (_) {
      /* ignora */
    }
  }

  function storeKey(key) {
    try {
      localStorage.setItem(STORAGE_KEY, key);
      localStorage.setItem(STORAGE_REMEMBER, "1");
    } catch (_) {
      /* ignora */
    }
  }

  function clearStoredKey() {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(STORAGE_REMEMBER);
    } catch (_) {
      /* ignora */
    }
  }

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                         */
  /* ------------------------------------------------------------------ */

  function grow(textarea) {
    textarea.style.height = "auto";
    textarea.style.height = textarea.scrollHeight + "px";
  }

  function growAll() {
    document.querySelectorAll(".auto-grow").forEach(grow);
  }

  function updateGeneratedSummary() {
    var count = (state.sa.capacidades || []).length;
    els.summaryGenerated.innerHTML =
      '<span class="summary-generated__label">Conteúdo</span>' +
      '<p class="mb-0 small fw-semibold text-success">' +
      '<i class="bi bi-check-circle-fill me-1"></i>' + count + " capacidades · " +
      (state.sa.resultados || []).length + " entregas" +
      (state.demo ? " · demonstração" : "") +
      "</p>";
  }

  function todayIso() {
    var now = new Date();
    var offset = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offset).toISOString().slice(0, 10);
  }

  function formatDate(iso) {
    if (!iso) return "";
    var parts = iso.split("-");
    if (parts.length !== 3) return iso;
    return parts[2] + "/" + parts[1] + "/" + parts[0];
  }

  function base64ToBytes(base64) {
    var binary = atob(base64);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function collectHeader() {
    return {
      segmento: els.segmento.value.trim(),
      curso: els.curso.value.trim(),
      unidadeCurricular: els.unidadeCurricular.value.trim(),
      instrutor: els.instrutor.value.trim(),
      data: formatDate(els.dataPlano.value),
    };
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function delay(ms) {
    return new Promise(function (resolve) {
      window.setTimeout(resolve, ms);
    });
  }

  function truncate(value, length) {
    var text = String(value || "");
    return text.length > length ? text.slice(0, length) + "…" : text;
  }

  function esc(value) {
    return String(value === null || value === undefined ? "" : value).replace(/[&<>"']/g, function (char) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[char];
    });
  }

  function toast(message, variant) {
    var container = document.getElementById("toastContainer");
    if (typeof bootstrap === "undefined" || !bootstrap.Toast) {
      var fallback = document.createElement("div");
      fallback.className = "alert alert-" + (variant || "primary") + " shadow mb-2";
      fallback.setAttribute("role", "status");
      fallback.textContent = message;
      container.appendChild(fallback);
      window.setTimeout(function () {
        fallback.remove();
      }, 4500);
      return;
    }
    var element = document.createElement("div");
    element.className = "toast align-items-center border-0 text-bg-" + (variant || "primary");
    element.setAttribute("role", "status");
    element.setAttribute("aria-live", "polite");
    element.setAttribute("aria-atomic", "true");
    element.innerHTML =
      '<div class="d-flex"><div class="toast-body">' + esc(message) + "</div>" +
      '<button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Fechar"></button></div>';
    container.appendChild(element);
    var instance = new bootstrap.Toast(element, { delay: 4200 });
    element.addEventListener("hidden.bs.toast", function () {
      element.remove();
    });
    instance.show();
  }

  function showFatal(message) {
    document.body.insertAdjacentHTML(
      "afterbegin",
      '<div class="alert alert-danger m-3" role="alert"><strong>Erro ao carregar:</strong> ' + esc(message) + "</div>"
    );
  }
})();
