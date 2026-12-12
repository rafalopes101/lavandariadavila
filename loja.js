/* Loja: produtos, carrinho, pagamento MB WAY / Multibanco (ifthenpay) e registo da encomenda. */
import { PAGAMENTOS_ATIVOS, MODO_TESTE, PRODUTOS, CATEGORIAS, LOJA } from "./config.js";
import { $, $$, centimos, euros, esc, telLimpo, telValido, numEncomenda } from "./util.js";

// O Firebase é carregado à parte: se falhar, os produtos aparecem na mesma.
let fb = null;

const porId = id => PRODUTOS.find(p => p.id === id);
let utilizador = null;

/* ---------- Carrinho (guardado no navegador) ---------- */
let carrinho = {};
try { carrinho = JSON.parse(localStorage.getItem("lv_carrinho")) || {}; } catch { carrinho = {}; }
// Chave do carrinho: "id" ou "id|tamanho" (ex.: "termica-mulher|M")
const separar = chave => { const [id, t = ""] = chave.split("|"); return { id, t }; };
const chaveValida = chave => {
  const { id, t } = separar(chave), p = porId(id);
  if (!p) return false;
  return p.tamanhos?.length ? p.tamanhos.includes(t) : !t;
};
Object.keys(carrinho).forEach(k => { if (!chaveValida(k)) delete carrinho[k]; });

const guardar = () => { try { localStorage.setItem("lv_carrinho", JSON.stringify(carrinho)); } catch {} };
const linhas = () => Object.entries(carrinho)
  .filter(([k, q]) => q > 0 && chaveValida(k))
  .map(([k, q]) => { const { id, t } = separar(k); return { k, p: porId(id), t, q }; });
const totalC = () => linhas().reduce((t, l) => t + centimos(l.p.preco) * l.q, 0);

/* ---------- Produtos ---------- */
$("#produtos").innerHTML = PRODUTOS.map(p => `
  <article class="produto" data-cat="${esc(p.cat)}">
    <div class="img">◇<img src="${esc(p.img)}" alt="${esc(p.nome)}" loading="lazy" onerror="this.remove()"></div>
    <div class="corpo">
      <span class="cat">${esc(CATEGORIAS[p.cat] || "")}</span>
      <h3>${esc(p.nome)}</h3>
      <p class="desc">${esc(p.desc)}</p>
      ${p.tamanhos?.length ? `
      <div class="tamanhos" role="radiogroup" aria-label="Tamanho">
        ${p.tamanhos.map(t => `<button type="button" role="radio" aria-checked="false" data-tam="${esc(t)}">${esc(t)}</button>`).join("")}
      </div>
      <div class="aviso-tam" hidden>Escolha um tamanho.</div>` : ""}
      <div class="base">
        <span class="preco">${euros(centimos(p.preco))}</span>
        <button class="btn btn-peq" data-add="${esc(p.id)}">Adicionar</button>
      </div>
    </div>
  </article>`).join("");

$("#produtos").addEventListener("click", e => {
  const tb = e.target.closest("[data-tam]");
  if (tb) {
    const grupo = tb.parentElement;
    grupo.querySelectorAll("[data-tam]").forEach(x => x.setAttribute("aria-checked", x === tb ? "true" : "false"));
    grupo.closest(".corpo").querySelector(".aviso-tam").hidden = true;
    return;
  }
  const b = e.target.closest("[data-add]");
  if (!b) return;
  const id = b.dataset.add, p = porId(id);
  let chave = id;
  if (p.tamanhos?.length) {
    const corpo = b.closest(".corpo");
    const sel = corpo.querySelector('[data-tam][aria-checked="true"]');
    if (!sel) { corpo.querySelector(".aviso-tam").hidden = false; return; }
    chave = `${id}|${sel.dataset.tam}`;
  }
  carrinho[chave] = Math.min((carrinho[chave] || 0) + 1, 20);
  guardar(); desenharCarrinho();
  b.textContent = "✓ Adicionado"; b.classList.add("feito");
  setTimeout(() => { b.textContent = "Adicionar"; b.classList.remove("feito"); }, 1200);
});

/* Filtros: criados a partir das categorias em uso; só aparecem quando fazem falta. */
const catsUsadas = [...new Set(PRODUTOS.map(p => p.cat))];
if (catsUsadas.length > 1 && PRODUTOS.length >= 4) {
  $("#filtros").innerHTML = `<button class="ativo" data-filtro="todos">Todos</button>` +
    catsUsadas.map(c => `<button data-filtro="${esc(c)}">${esc(CATEGORIAS[c] || c)}</button>`).join("");
  $("#filtros").hidden = false;
}
$$(".filtros button").forEach(btn => btn.addEventListener("click", () => {
  $$(".filtros button").forEach(b => b.classList.remove("ativo"));
  btn.classList.add("ativo");
  const f = btn.dataset.filtro;
  $$(".produto").forEach(p => { p.hidden = !(f === "todos" || p.dataset.cat === f); });
}));

/* ---------- Painel do carrinho ---------- */
function desenharCarrinho() {
  const ls = linhas();
  $("#nCarrinho").textContent = ls.reduce((t, l) => t + l.q, 0);
  if (!ls.length) {
    $("#linhas").innerHTML = `<p class="vazio">O carrinho está vazio.<br>Adicione artigos para continuar.</p>`;
    $("#rodapeCarrinho").hidden = true;
    return;
  }
  $("#rodapeCarrinho").hidden = false;
  $("#linhas").innerHTML = ls.map(({ k, p, t, q }) => `
    <div class="linha">
      <div class="mini">◇<img src="${esc(p.img)}" alt="" onerror="this.remove()"></div>
      <div>
        <div class="nome">${esc(p.nome)}${t ? ` <span class="muted">· Tam. ${esc(t)}</span>` : ""}</div>
        <div class="qtd">
          <button data-menos="${esc(k)}" aria-label="Menos">−</button>
          <span>${q}</span>
          <button data-mais="${esc(k)}" aria-label="Mais">+</button>
        </div>
      </div>
      <div class="dir">
        <div class="sub">${euros(centimos(p.preco) * q)}</div>
        <button class="remover" data-rem="${esc(k)}">Remover</button>
      </div>
    </div>`).join("");
  $("#total").textContent = euros(totalC());
}

$("#linhas").addEventListener("click", e => {
  const d = e.target.dataset;
  if (d.mais) carrinho[d.mais] = Math.min(carrinho[d.mais] + 1, 20);
  else if (d.menos) { carrinho[d.menos]--; if (carrinho[d.menos] <= 0) delete carrinho[d.menos]; }
  else if (d.rem) delete carrinho[d.rem];
  else return;
  guardar(); desenharCarrinho();
});

function abrir() {
  $("#vistaCarrinho").hidden = false;
  $("#vistaSucesso").hidden = true;
  $("#gaveta").classList.add("aberta");
  $("#veu").classList.add("aberto");
  $("#gaveta").setAttribute("aria-hidden", "false");
  document.body.classList.add("sem-scroll");
}
function fechar() {
  $("#gaveta").classList.remove("aberta");
  $("#veu").classList.remove("aberto");
  $("#gaveta").setAttribute("aria-hidden", "true");
  document.body.classList.remove("sem-scroll");
}
$("#abrirCarrinho").addEventListener("click", abrir);
$("#fecharCarrinho").addEventListener("click", fechar);
$("#veu").addEventListener("click", fechar);
document.addEventListener("keydown", e => { if (e.key === "Escape") fechar(); });
$("#vistaSucesso").addEventListener("click", e => { if (e.target.closest("[data-fechar]")) fechar(); });

/* ---------- Sessão e dados do cliente ---------- */
const nomeEl = $("#cliNome"), telEl = $("#cliTel"), aceitoEl = $("#aceito");

function estadoCheckout() {
  if (!fb?.configurado || !PAGAMENTOS_ATIVOS) {
    $("#semConfig").hidden = false;
    $("#semConfig").textContent = `A loja online está temporariamente indisponível. Para encomendar, contacte-nos pelo ${LOJA.telefone}.`;
    $("#pedirLogin").hidden = true;
    $("#checkout").hidden = true;
    return;
  }
  if (MODO_TESTE && utilizador && !fb.eAdmin(utilizador)) {
    $("#semConfig").hidden = false;
    $("#semConfig").textContent = `A loja online abre em breve. Para encomendar já, contacte-nos pelo ${LOJA.telefone}.`;
    $("#pedirLogin").hidden = true;
    $("#checkout").hidden = true;
    return;
  }
  $("#semConfig").hidden = !(MODO_TESTE && utilizador);
  if (MODO_TESTE && utilizador) $("#semConfig").textContent = "Modo de teste ativo: só a conta de administrador vê o pagamento. Use as chaves de teste — não pague com dinheiro real.";
  $("#pedirLogin").hidden = !!utilizador;
  $("#checkout").hidden = !utilizador;
}

import("./firebase.js").then(m => {
  fb = m;
  estadoCheckout();
  fb.aoMudarSessao(aoEntrar);
}).catch(() => estadoCheckout());

async function aoEntrar(u) {
  utilizador = u;
  estadoCheckout();
  if (!u) return;
  nomeEl.value = u.displayName || "";
  try {
    const s = await fb.getDoc(fb.doc(fb.db, "utilizadores", u.uid));
    if (s.exists()) {
      const d = s.data();
      if (!nomeEl.value) nomeEl.value = d.nome || "";
      telEl.value = d.telefone || "";
    }
  } catch {}
}

function validar() {
  const nomeOk = nomeEl.value.trim().length >= 2;
  const telOk = telValido(telEl.value);
  nomeEl.classList.toggle("invalido", !nomeOk);
  telEl.classList.toggle("invalido", !telOk);
  if (!nomeOk || !telOk) { $("#msg").textContent = "Indique o seu nome e um número de telemóvel válido."; return false; }
  if (!aceitoEl.checked) { $("#msg").textContent = "Tem de aceitar os termos de venda para continuar."; return false; }
  $("#msg").textContent = "";
  return true;
}
[nomeEl, telEl, aceitoEl].forEach(el => el.addEventListener("input", () => {
  el.classList.remove("invalido"); $("#msg").textContent = "";
}));

/* ---------- Pagamento: MB WAY e Multibanco (ifthenpay, via servidor) ---------- */
const metodo = () => document.querySelector('input[name="metodo"]:checked')?.value || "mbway";
const tlmMbwayEl = $("#tlmMbway"), pagarEl = $("#pagar");

function atualizarMetodo() {
  const m = metodo();
  $("#campoMbway").hidden = m !== "mbway";
  pagarEl.textContent = m === "mbway" ? "Pagar com MB WAY" : "Gerar referência Multibanco";
  if (m === "mbway" && !tlmMbwayEl.value) tlmMbwayEl.value = telLimpo(telEl.value).replace(/^\+?351/, "");
}
$$('input[name="metodo"]').forEach(r => r.addEventListener("change", atualizarMetodo));
tlmMbwayEl.addEventListener("input", () => { tlmMbwayEl.classList.remove("invalido"); $("#msg").textContent = ""; });

pagarEl.addEventListener("click", async () => {
  if (!utilizador || !linhas().length || !validar()) return;
  const m = metodo();
  const tlm = telLimpo(tlmMbwayEl.value).replace(/^\+?351/, "");
  if (m === "mbway" && !/^9\d{8}$/.test(tlm)) {
    tlmMbwayEl.classList.add("invalido");
    $("#msg").textContent = "Indique o número MB WAY com 9 dígitos (ex.: 912 345 678).";
    return;
  }
  pagarEl.disabled = true;
  pagarEl.textContent = m === "mbway" ? "A enviar pedido…" : "A gerar referência…";
  try {
    const r = await fb.chamar("criarPagamento", {
      metodo: m,
      itens: linhas().map(({ p, t, q }) => ({ id: p.id, qtd: q, ...(t ? { tamanho: t } : {}) })),
      nome: nomeEl.value.trim(),
      telefone: telLimpo(telEl.value),
      telemovelMbway: tlm
    });
    // guarda nome e telefone na conta para a próxima compra
    fb.setDoc(fb.doc(fb.db, "utilizadores", utilizador.uid),
      { nome: nomeEl.value.trim(), telefone: telLimpo(telEl.value) }, { merge: true }).catch(() => {});
    if (r.metodo === "multibanco") {
      carrinho = {}; guardar(); desenharCarrinho();
      mostrarMultibanco(r);
    } else {
      esperarMbway(r, tlm);
    }
  } catch (e) {
    console.error(e);
    $("#msg").textContent = fb.erroPT(e);
  } finally {
    pagarEl.disabled = false;
    atualizarMetodo();
  }
});

function vista(html) {
  $("#vistaCarrinho").hidden = true;
  $("#vistaSucesso").hidden = false;
  $("#vistaSucesso").innerHTML = html;
}
const botoesFim = `
  <div style="display:flex;gap:.5rem;justify-content:center;flex-wrap:wrap;margin-top:1.25rem">
    <a class="btn btn-sec" href="conta.html">Ver as minhas encomendas</a>
    <button class="btn" data-fechar>Continuar</button>
  </div>`;
const voltarBtn = `<div style="margin-top:1rem"><button class="btn" data-voltar>Voltar ao carrinho</button></div>`;
const tresEmTres = s => String(s).replace(/(\d{3})(?=\d)/g, "$1 ");

function mostrarMultibanco(r) {
  vista(`
    <div class="sucesso">
      <div class="ok">€</div>
      <h3>Pague com esta referência</h3>
      <p>Encomenda <strong>${numEncomenda(r.id)}</strong></p>
      <div class="ref-mb">
        <div><span>Entidade</span><strong>${esc(r.entidade)}</strong></div>
        <div><span>Referência</span><strong>${esc(tresEmTres(r.referencia))}</strong></div>
        <div><span>Valor</span><strong>${euros(r.total)}</strong></div>
      </div>
      <p class="peq">Pague num multibanco ou no homebanking${r.validade ? ` até <strong>${esc(r.validade)}</strong>` : " nos próximos 3 dias"}. Estes dados também ficam na sua conta, em "As minhas encomendas".</p>
      <p>Quando o pagamento for recebido, preparamos a encomenda e ligamos para si.</p>
      ${botoesFim}
    </div>`);
}

function esperarMbway(r, tlm) {
  const fim = Date.now() + 5 * 60 * 1000; // o pedido MB WAY expira ao fim de poucos minutos
  vista(`
    <div class="sucesso">
      <div class="ok">⏳</div>
      <h3>Confirme na app MB WAY</h3>
      <p>Enviámos um pedido de <strong>${euros(r.total)}</strong> para o número <strong>${esc(tresEmTres(tlm))}</strong>.</p>
      <p class="peq">Abra a app MB WAY e aprove o pagamento. Esta janela atualiza sozinha. <span id="contagem"></span></p>
    </div>`);
  let parado = false;
  const tick = setInterval(() => {
    const s = Math.max(0, Math.round((fim - Date.now()) / 1000));
    const el = $("#contagem");
    if (el) el.textContent = `(${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")})`;
  }, 1000);
  const acabar = html => { parado = true; clearInterval(tick); vista(html); };

  (async function verificar() {
    if (parado) return;
    if (Date.now() > fim) {
      return acabar(`<div class="sucesso"><div class="ok">!</div><h3>O pedido expirou</h3>
        <p>Não recebemos a aprovação a tempo. O seu carrinho continua guardado — pode tentar de novo ou escolher Multibanco.</p>${voltarBtn}</div>`);
    }
    let est = "pendente";
    try { est = (await fb.chamar("verificarMbway", { id: r.id })).estado; } catch (e) { console.warn(e); }
    if (est === "paga") {
      carrinho = {}; guardar(); desenharCarrinho();
      const primeiro = nomeEl.value.trim().split(" ")[0];
      return acabar(`<div class="sucesso"><div class="ok">✓</div><h3>Obrigado, ${esc(primeiro)}!</h3>
        <p>O pagamento de <strong>${euros(r.total)}</strong> foi recebido.</p>
        <p>Encomenda <strong>${numEncomenda(r.id)}</strong></p>
        <p>Ligamos para si quando a encomenda estiver pronta para levantar.</p>${botoesFim}</div>`);
    }
    if (est === "cancelada") {
      return acabar(`<div class="sucesso"><div class="ok">!</div><h3>Pagamento não aprovado</h3>
        <p>O pagamento foi recusado ou cancelado na app MB WAY. O seu carrinho continua guardado.</p>${voltarBtn}</div>`);
    }
    setTimeout(verificar, 5000);
  })();
}

$("#vistaSucesso").addEventListener("click", e => {
  if (e.target.closest("[data-voltar]")) { $("#vistaSucesso").hidden = true; $("#vistaCarrinho").hidden = false; }
});

/* ---------- Arranque ---------- */
desenharCarrinho();
estadoCheckout();
atualizarMetodo();
