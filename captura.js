/*
 * FORMULÁRIOS DE CAPTURA (isca "takes grátis" e lista de espera)
 * Depende de config.js e rastreio.js.
 *
 * Qualquer <form data-lead="tipo"> é tratado aqui:
 *   - campos com name="nome", "email", "whatsapp", "profissao", "tema" são validados e enviados;
 *   - ao dar certo, o formulário ganha a classe "enviado" e mostra o elemento [data-ok];
 *   - o evento "mirano:lead" é disparado no formulário, para a página reagir (ex.: liberar downloads).
 */
(function () {
  function digits(s) { return (s || "").replace(/\D/g, ""); }

  var regras = {
    nome: function (v) { return v.trim().split(/\s+/).length >= 2 ? "" : "Escreva nome e sobrenome."; },
    email: function (v) { return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v.trim()) ? "" : "Confira o e-mail."; },
    whatsapp: function (v, obrig) {
      var t = digits(v);
      if (!t && !obrig) return "";
      return t.length >= 10 && t.length <= 11 && +t.slice(0, 2) >= 11 ? "" : "Informe DDD e número.";
    },
    profissao: function (v) { return v ? "" : "Escolha uma opção."; },
    tema: function (v) { return v ? "" : "Escolha um tema."; }
  };

  function mascaraTel(el) {
    el.addEventListener("input", function () {
      var v = digits(el.value).slice(0, 11);
      if (v.length > 10) v = v.replace(/(\d{2})(\d{5})(\d{0,4})/, "($1) $2-$3");
      else if (v.length > 6) v = v.replace(/(\d{2})(\d{4})(\d{0,4})/, "($1) $2-$3");
      else if (v.length > 2) v = v.replace(/(\d{2})(\d+)/, "($1) $2");
      el.value = v;
    });
  }

  function erro(el, msg) {
    var box = el.closest(".cf-field") || el.parentNode, e = box.querySelector(".cf-err");
    if (!e) { e = document.createElement("span"); e.className = "cf-err"; box.appendChild(e); }
    e.textContent = msg;
    box.classList.toggle("bad", !!msg);
    if (msg) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid");
  }

  function liga(form) {
    var tipo = form.getAttribute("data-lead");
    var tel = form.elements.namedItem("whatsapp");
    if (tel) mascaraTel(tel);
    [].forEach.call(form.elements, function (el) { if (el.name) el.addEventListener("input", function () { erro(el, ""); }); });

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var dados = { tipo: tipo }, primeiro = null;
      Object.keys(regras).forEach(function (k) {
        var el = form.elements.namedItem(k);
        if (!el) return;
        var msg = regras[k](el.value, el.required);
        erro(el, msg);
        if (msg && !primeiro) primeiro = el;
        dados[k] = k === "whatsapp" ? digits(el.value) : el.value.trim();
      });
      if (primeiro) { primeiro.focus(); return; }

      var btn = form.querySelector("button[type=submit]"), txt = btn && btn.innerHTML;
      if (btn) { btn.disabled = true; btn.textContent = "Enviando…"; }
      Leads.envia(dados).then(function () {
        form.classList.add("enviado");
        var ok = form.querySelector("[data-ok]");
        if (ok) { ok.hidden = false; ok.setAttribute("tabindex", "-1"); ok.focus(); }
        form.dispatchEvent(new CustomEvent("mirano:lead", { detail: dados }));
      }).catch(function () {
        if (btn) { btn.disabled = false; btn.innerHTML = txt; }
        var e = form.querySelector(".cf-fail");
        if (e) e.hidden = false;
      });
    });
  }

  [].forEach.call(document.querySelectorAll("form[data-lead]"), liga);
})();
