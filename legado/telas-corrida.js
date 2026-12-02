// Telas da corrida tiradas da carteira BRLS (xBRL, wallet/src/app.js) em 02/12/2026.
// Referência para o app de corrida: NÃO roda sozinho (depende do resto da carteira BRLS).
// Trecho 1: corrida em andamento que nunca se perde
// ---------- Corrida em andamento: nunca se perde (app fechado, bateria acabou, bloqueio, outra tela) ----------
const CHAVE_VIVA = "xbrl.corrida.viva";
const lerViva = () => { try { const v = JSON.parse(localStorage.getItem(CHAVE_VIVA) || "null"); return v && v.chain === S.chainId ? v : null; } catch { return null; } };

/** A corrida em andamento desta conta (passageiro ou motorista), ou null. Fica lembrada no aparelho. */
async function corridaViva() {
  if (!S.escrow || !S.endereco) return null;
  await S.escrow.sincronizar();
  const { meus } = await S.escrow.listar(S.endereco);
  const eu = S.endereco.toLowerCase();
  for (const r of minhasCorridas(meus).slice(0, 6)) {
    const t = await S.escrow.detalhe(r.id).catch(() => null);
    if (!t || t.estado >= 4) continue;
    const souP = t.cliente.toLowerCase() === eu;
    const souM = [t.trabalhador, t.candidato].some((a) => a && a.toLowerCase() === eu);
    if (!souP && !souM) continue;
    const tela = souP && t.estado === 0 && !t.pendenteAprovacao && t.trabalhador === E.ZeroAddress ? "CORRIDA" : "TRABALHO";
    const v = { id: String(t.id), tela, texto: passoCorrida(t, souP).texto, chain: S.chainId, souP };
    try { localStorage.setItem(CHAVE_VIVA, JSON.stringify(v)); } catch { /* ok */ }
    return v;
  }
  try { localStorage.removeItem(CHAVE_VIVA); } catch { /* ok */ }
  return null;
}
const naTelaDaCorrida = (v) => (v.tela === "TRABALHO" ? S.tela === "TRABALHO" && String(S.params?.id) === v.id : S.tela === "CORRIDA");

/** Leva para a corrida em andamento (se houver e a pessoa não estiver nela). */
async function voltarParaCorrida(avisar) {
  const v = await corridaViva();
  desenharFaixaViva(v);
  if (!v || naTelaDaCorrida(v) || !ABERTAS.includes(S.tela) || $("#modal")?.hidden === false) return false;
  if (avisar) toast("🚗 Você tem uma corrida em andamento");
  ir(v.tela, v.tela === "TRABALHO" ? { id: v.id } : {});
  return true;
}

/** Depois de desbloquear/conectar: volta para a corrida, ou para onde a pessoa estava. */
async function aoEntrar() {
  const volta = S.voltarPara;
  S.voltarPara = null;
  if (await voltarParaCorrida(true).catch(() => false)) return;
  atualizarVivos().then(() => desenharFaixaViva(lerViva())).catch(() => {});
  if (volta && S.tela === "INICIO" && ABERTAS.includes(volta.tela)) ir(volta.tela, volta.params);
}

/** Faixa fixa "Corrida em andamento" em todas as telas, enquanto houver corrida. */
function desenharFaixaViva(v) {
  let f = $("#faixa-viva");
  // Sem corrida: a faixa mostra os trabalhos/contratações em andamento (mesmo jeito da corrida)
  const tv = !v ? S.trabalhosVivos : null;
  const naTela = v ? naTelaDaCorrida(v) : tv && (S.tela === "TRABALHOS" || S.tela === "TRABALHO_NOVO" || S.tela === "CHAT" || (S.tela === "TRABALHO" && tv.lista.some((x) => x.id === String(S.params.id))));
  const mostrar = (v || tv?.lista.length) && S.carteira && ABERTAS.includes(S.tela) && !naTela;
  if (!mostrar) { f?.remove(); return; }
  if (!f) {
    f = document.createElement("button");
    f.id = "faixa-viva";
    f.type = "button";
    f.addEventListener("click", () => {
      const x = lerViva();
      if (x) return ir(x.tela, x.tela === "TRABALHO" ? { id: x.id } : {});
      const l = S.trabalhosVivos?.lista || [];
      if (l.length === 1) ir("TRABALHO", { id: l[0].id }); else ir("TRABALHOS", { aba: "meus" });
    });
    document.body.appendChild(f);
  }
  if (v) { f.classList.remove("trabalho"); f.innerHTML = `<b>🚗 Corrida em andamento</b><span>${esc(v.texto)}</span><i>Abrir ›</i>`; return; }
  f.classList.add("trabalho");
  const l = tv.lista;
  const um = l[0];
  f.innerHTML = l.length === 1
    ? `<b>${esc(um.titulo)}</b><span>${esc(um.fase.texto)}</span>${barraFases(um.fase, true)}<i>Abrir ›</i>`
    : `<b>📋 ${l.length} trabalhos em andamento</b><span>${esc(resumoVivos(l))}</span><i>Ver ›</i>`;
}


// Trecho 2: pedir corrida, motorista online, carro, tarifas, ganhos
// ---------- Corrida no modelo da 99 (trabalho presencial; ver corrida.js) ----------
const minhasCorridas = (meus) => meus.filter((t) => lerCorrida(t.descricao) && !t.encerrado);
function cartaoCorrida(t, souPassageiro) {
  const c = lerCorrida(t.descricao);
  const extra = [c.nomeCategorias, c.pessoas > 1 ? `${c.pessoas} pessoas` : "", c.km != null ? `${String(c.km).replace(".", ",")} km` : "", c.expresso ? "⚡" : "", c.agendada ? `⏰ ${horaCurta(c.agendada)}` : ""].filter(Boolean).join(" · ");
  return `<button class="item corrida" data-trabalho="${esc(t.id)}"><span class="ic">${c.icone}</span><span class="meio"><b>${esc(c.de)} → ${esc(c.para)}</b><span class="mudo">${souPassageiro ? "Você pediu" : "Você dirige"} · ${esc(extra)}</span></span><b>${fmt(t.valor)}</b></button>`;
}
const horaCurta = (ts) => new Date(ts * 1000).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const brNum = (v, c = 2) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });
const lerFavoritos = () => { try { return JSON.parse(localStorage.getItem("xbrl.favoritos") || "[]"); } catch { return []; } };
const gravarFavoritos = (l) => { try { localStorage.setItem("xbrl.favoritos", JSON.stringify(l.slice(-20))); } catch { /* ok */ } };

/** Texto curto do perfil do motorista (modelo, cor, placa). */
function linhaMotorista(conta) {
  const m = vit()?.motorista(conta);
  if (!m) return `<span class="mudo">Sem perfil de veículo publicado</span>`;
  return `<b>${esc(m.apelido || curto(conta))}</b> · ${esc(VEICULOS[m.veiculo]?.icone || "🚗")} ${esc(m.modelo)} ${esc(m.cor)} · placa <b class="placa">${esc(m.placa)}</b>`;
}

TELAS.CORRIDA = async () => {
  if (!S.escrow) return tela(`<h1>Corrida</h1><div class="aviso">Protocolo ainda não implantado nesta rede.</div>`);
  S.corrida ||= { categorias: ["pop"], pessoas: 1, validade: 2 };
  const r = S.corrida;
  const favs = lerFavoritos();
  tela(`
    <h1>🚗 Corrida</h1>
    <div id="corridas-ativas"><div class="cartao"><div class="giro"></div><p class="mudo">Lendo suas corridas…</p></div></div>
    <div class="cartao">
      <h2 style="margin-top:0">Para onde vamos?</h2>
      ${botaoPonto("🟢 Embarque", r.dePonto, "cor-mapa-de")}
      <label for="cor-de">Bairro do embarque (é o que os motoristas veem)</label><input id="cor-de" maxlength="40" placeholder="Ex.: Savassi, Belo Horizonte" value="${esc(r.de || "")}">
      ${botaoPonto("🏁 Destino", r.paraPonto, "cor-mapa-para")}
      <label for="cor-para">Bairro do destino (é o que os motoristas veem)</label><input id="cor-para" maxlength="40" placeholder="Ex.: Centro, Belo Horizonte" value="${esc(r.para || "")}">
      <div id="cor-rota" class="mudo" aria-live="polite"></div>
      <div id="cor-cats" class="cats-corrida" role="group" aria-label="Categorias"></div>
      <p class="mudo">Escolha uma ou mais categorias: quem aceitar primeiro busca você.</p>
      <label class="check"><input type="checkbox" id="cor-expresso" ${r.expresso ? "checked" : ""}> ⚡ Expresso: paga um pouco mais e aparece primeiro para os motoristas</label>
      <label for="cor-pessoas">Quantas pessoas</label><select id="cor-pessoas">${[1, 2, 3, 4].map((n) => `<option ${n === r.pessoas ? "selected" : ""}>${n}</option>`).join("")}</select>
      <label for="cor-obs">Observação (opcional, pública)</label><input id="cor-obs" maxlength="60" placeholder="Ex.: mala grande, pet pequeno" value="${esc(r.obs || "")}">
      <label for="cor-valor">Quanto você paga (BRLS)</label><input id="cor-valor" class="grande" inputmode="decimal" placeholder="0,00" value="${esc(r.valor || "")}">
      <p class="mudo" id="cor-sugestao">Marque embarque e destino para ver o preço sugerido.</p>
      <details><summary>Mais opções</summary>
        <label for="cor-agendar">⏰ Agendar (deixe vazio para agora)</label><input id="cor-agendar" type="datetime-local" value="${esc(r.agendar || "")}">
        <label for="cor-validade">O pedido fica aberto por</label><select id="cor-validade">${VALIDADES_HORAS.map((h) => `<option value="${h}" ${h === r.validade ? "selected" : ""}>${h} hora${h > 1 ? "s" : ""}</option>`).join("")}</select>
        ${favs.length ? `<label for="cor-fav">⭐ Chamar direto um motorista favorito</label><select id="cor-fav"><option value="">Não: aberto para todos</option>${favs.map((f) => `<option value="${esc(f.conta)}" ${f.conta === r.favorito ? "selected" : ""}>${esc(f.nome || curto(f.conta))}</option>`).join("")}</select>` : ""}
        <label for="cor-kit">⛽ Gás para o motorista (POL)</label><input id="cor-kit" inputmode="decimal" value="${esc(r.kit ?? "0,3")}">
        <p class="mudo">Chega ao motorista quando você aprovar ele, para ele nunca travar por falta de taxa. Se ninguém fizer a corrida, volta para você.</p>
        <button class="btn sec" data-ir="TARIFAS">⚙️ Ajustar as tarifas sugeridas</button>
      </details>
      <div class="ok">🔒 Os pontos exatos <b>não</b> vão para a blockchain: os motoristas veem só o bairro e um ponto aproximado (~1 km). O endereço exato vai cifrado ao motorista que você aprovar.</div>
      ${botaoSegurar("travar o pagamento e pedir", "pedir-corrida")}
      <p class="mudo">O valor fica travado no contrato até o fim da corrida. Se ninguém aceitar no prazo, você pega de volta. Taxa de 0,1% só quando o motorista recebe.</p>
    </div>
    <div class="grade duas"><button class="atalho" data-ir="MOTORISTA"><span>🟢</span>Sou motorista</button><button class="atalho" data-ir="GANHOS"><span>📊</span>Meus ganhos</button></div>`);
  for (const [id, k] of [["cor-de", "de"], ["cor-para", "para"], ["cor-obs", "obs"], ["cor-kit", "kit"], ["cor-agendar", "agendar"]]) {
    $(`#${id}`)?.addEventListener("input", (ev) => (r[k] = ev.target.value));
  }
  $("#cor-valor").addEventListener("input", (ev) => { r.valor = ev.target.value; r.valorEditado = true; });
  ligarMaximo("#cor-valor", saldoBrls);
  $("#cor-pessoas").addEventListener("change", (ev) => (r.pessoas = Number(ev.target.value)));
  $("#cor-validade").addEventListener("change", (ev) => (r.validade = Number(ev.target.value)));
  $("#cor-fav")?.addEventListener("change", (ev) => (r.favorito = ev.target.value));
  $("#cor-expresso").addEventListener("change", (ev) => { r.expresso = ev.target.checked; desenharPrecos(); });
  desenharPrecos();
  if (r.dePonto && r.paraPonto && !r.rota) calcularRota();
  vit()?.sincronizar().catch(() => {});
  atualizarCorridasAtivas();
  vigiar("CORRIDA", atualizarCorridasAtivas, 12000);
};

async function calcularRota() {
  const r = S.corrida;
  if (!r.dePonto || !r.paraPonto) return;
  const pedido = `${r.dePonto.lat},${r.dePonto.lon};${r.paraPonto.lat},${r.paraPonto.lon}`;
  r.rotaPedido = pedido;
  const box = $("#cor-rota");
  if (box) box.textContent = "Calculando o caminho pela rua…";
  const rota = await rotaPelaRua(r.dePonto, r.paraPonto);
  if (r.rotaPedido !== pedido) return;
  r.rota = rota;
  desenharPrecos();
}

function desenharPrecos() {
  const r = S.corrida;
  const box = $("#cor-cats");
  if (!box) return;
  const t = tarifas();
  const rota = r.rota;
  const rb = $("#cor-rota");
  if (rb) rb.innerHTML = rota ? `🛣️ <b>${brNum(rota.km, 1)} km</b> ${rota.fonte === "rua" ? "pela rua" : "(estimativa: o serviço de rotas não respondeu)"} · cerca de <b>${Math.max(1, Math.round(rota.min))} min</b>` : "";
  box.innerHTML = ["moto", "pop", "plus"].map((k) => {
    const v = VEICULOS[k];
    const preco = rota ? precoSugerido(k, rota.km, rota.min, r.expresso, t) : null;
    const on = r.categorias.includes(k);
    return `<button data-acao="cor-cat-${k}" aria-pressed="${on}"><span class="ic">${v.icone}</span><b>${v.nome}</b><span>${preco ? `R$ ${brNum(preco)}` : "—"}</span><small class="mudo">${k === "moto" ? "1 pessoa" : k === "plus" ? "mais conforto" : "até 4 pessoas"}</small></button>`;
  }).join("");
  ligarSegurar(box);
  const sug = $("#cor-sugestao");
  if (!rota || !r.categorias.length) { if (sug && !r.categorias.length) sug.textContent = "Escolha pelo menos uma categoria."; return; }
  const sugerido = Math.max(...r.categorias.map((k) => Number(precoSugerido(k, rota.km, rota.min, r.expresso, t)))).toFixed(2);
  if (sug) sug.textContent = `Sugestão: R$ ${brNum(sugerido)}${r.categorias.length > 1 ? " (o preço da categoria mais cara escolhida: vale para quem aceitar)" : ""}. Você pode mudar: preço fechado, não muda no caminho.`;
  const campo = $("#cor-valor");
  if (campo && !r.valorEditado) { campo.value = brNum(sugerido); r.valor = campo.value; }
}

async function atualizarCorridasAtivas() {
  const box = $("#corridas-ativas");
  if (!box) return;
  await S.escrow.sincronizar();
  const { meus } = await S.escrow.listar(S.endereco);
  if (!$("#corridas-ativas")) return;
  const eu = S.endereco.toLowerCase();
  const det = (await Promise.all(minhasCorridas(meus).slice(0, 5).map((r) => S.escrow.detalhe(r.id).then((t) => ({ r, t })).catch(() => null)))).filter((x) => x && x.t.estado < 4);
  const itens = det.map(({ r, t }) => {
    const souP = t.cliente.toLowerCase() === eu;
    return `<div class="cartao corrida-ativa">${cartaoCorrida({ ...r, valor: t.valor }, souP)}<p class="passo-corrida">${esc(passoCorrida(t, souP).texto)}</p></div>`;
  }).join("");
  const html = itens ? `<h2>Em andamento</h2><div id="cor-correio"></div><div id="cor-contra"></div>${itens}` : "";
  if (box.dataset.html !== html) {
    box.dataset.html = html;
    box.innerHTML = html;
  }
  // Motorista sem POL querendo a corrida, ou a outra parte pedindo para você enviar por ela
  await mostrarCorreio($("#cor-correio"), det.map((x) => x.t), null);
  if (det.length) telaAcesa(true);
  // Contrapropostas de motoristas para os seus pedidos abertos
  await mostrarContrapropostas($("#cor-contra"), det.filter(({ t }) => t.cliente.toLowerCase() === eu && t.estado === 0 && !t.pendenteAprovacao).map((x) => x.t));
}

/** Repete `fn` a cada `ms` enquanto a tela `nome` estiver aberta e o app visível (sem redesenhar a tela toda). */
function vigiar(nome, fn, ms) {
  clearInterval(S.vigia);
  S.vigiaFn = async () => { if (S.tela === nome) await fn(); };
  S.vigia = setInterval(() => {
    if (S.tela !== nome) return clearInterval(S.vigia);
    if (document.hidden || $("#modal")?.hidden === false) return;
    fn().catch(() => {});
  }, ms);
}

// ---------- Motorista online ----------
const CHAVE_FILTROS = "xbrl.motorista.filtros";
const lerFiltros = () => { try { return { veiculo: "todos", raio: 10, minKm: 0, ...JSON.parse(localStorage.getItem(CHAVE_FILTROS) || "{}") }; } catch { return { veiculo: "todos", raio: 10, minKm: 0 }; } };

TELAS.MOTORISTA = async () => {
  if (!S.escrow) return tela(`<h1>Motorista</h1><div class="aviso">Protocolo ainda não implantado nesta rede.</div>`);
  S.motorista ||= { online: (() => { try { return localStorage.getItem("xbrl.motorista.online") === "1"; } catch { return false; } })(), vistos: null, aqui: null };
  const m = S.motorista;
  await vit()?.sincronizar().catch(() => {});
  const perfil = vit()?.motorista(S.endereco);
  const f = lerFiltros();
  if (perfil && f.veiculo === "todos") f.veiculo = perfil.veiculo;
  const rep = await S.escrow.reputacao(S.endereco);
  tela(`
    <h1>🚗 Motorista</h1>
    ${perfil ? `<div class="cartao"><div class="linha"><span>${linhaMotorista(S.endereco)}</span><button class="btn sec mini" data-ir="MEU_CARRO">Editar</button></div>
      <div class="linha"><span>Sua reputação</span><span>${notaRep(rep)}</span></div></div>`
      : `<div class="aviso">🚘 <b>Cadastre seu veículo</b> (modelo, cor e placa). Os passageiros conferem antes de aprovar e antes de entrar.</div><button class="btn prim" data-ir="MEU_CARRO">🚘 Cadastrar meu veículo</button>`}
    <button class="btn ${m.online ? "perigo" : "prim"}" data-acao="mot-online">${m.online ? "🔴 Ficar offline" : "🟢 Ficar online"}</button>
    <details class="cartao"><summary><b>Filtros</b> <small class="mudo">${esc(f.veiculo === "todos" ? "todas as categorias" : VEICULOS[f.veiculo].nome)} · até ${f.raio ? f.raio + " km" : "qualquer distância"} · mínimo R$ ${brNum(f.minKm)}/km</small></summary>
      <label for="mf-veiculo">Categoria</label><select id="mf-veiculo"><option value="todos">Todas</option>${["moto", "pop", "plus"].map((k) => `<option value="${k}" ${k === f.veiculo ? "selected" : ""}>${VEICULOS[k].icone} ${VEICULOS[k].nome}</option>`).join("")}</select>
      <label for="mf-raio">Distância máxima até o embarque</label><select id="mf-raio">${[2, 5, 10, 20, 0].map((k) => `<option value="${k}" ${k === Number(f.raio) ? "selected" : ""}>${k ? k + " km" : "Qualquer"}</option>`).join("")}</select>
      <label for="mf-minkm">Ganho mínimo por km (R$)</label><input id="mf-minkm" inputmode="decimal" value="${esc(brNum(f.minKm))}">
      <button class="btn sec" data-acao="mot-filtros">Salvar filtros</button></details>
    <p class="mudo" id="mot-status">${m.online ? "Online: procurando pedidos…" : "Você está offline. Fique online para receber pedidos (com som e vibração)."}</p>
    <div id="mot-lista"></div>
    <div id="mot-minhas"></div>
    <div class="aviso">O passageiro paga o que está escrito, preço fechado, e o dinheiro já está travado no contrato. Você recebe no destino com o código do passageiro. Achou o valor baixo? Abra o pedido e faça uma contraproposta.</div>
    <p class="mudo">⛽ Sem POL? Pode aceitar assim mesmo: o pedido vai direto para o app do passageiro, ele aceita você e paga a taxa. O gás da corrida chega para você na hora.</p>
    <button class="btn sec" data-ir="GANHOS">📊 Meus ganhos</button>`);
  if (m.online) {
    telaAcesa(true);
    atualizarPedidos();
    vigiar("MOTORISTA", atualizarPedidos, 10000);
  } else atualizarPedidos(true);
};

function minhaPosicao() {
  return new Promise((ok) => {
    if (!navigator.geolocation) return ok(null);
    navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude }), () => ok(null), { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
  });
}

async function atualizarPedidos(soMinhas = false) {
  if (!$("#mot-lista")) return;
  await S.escrow.sincronizar();
  const { meus, vagas } = await S.escrow.listar(S.endereco);
  const minhas = minhasCorridas(meus).filter((t) => t.cliente.toLowerCase() !== S.endereco.toLowerCase());
  const mb = $("#mot-minhas");
  if (mb) mb.innerHTML = minhas.length ? `<h2>Suas corridas</h2>${minhas.map((t) => cartaoCorrida(t, false)).join("")}` : "";
  const box = $("#mot-lista");
  if (!box || soMinhas || !S.motorista.online) { if (box) box.innerHTML = ""; return; }
  const m = S.motorista;
  if (!m.aqui || Date.now() - (m.aquiEm || 0) > 60000) { m.aqui = (await minhaPosicao()) || m.aqui; m.aquiEm = Date.now(); }
  const f = lerFiltros();
  const perfil = vit()?.motorista(S.endereco);
  const veiculo = f.veiculo === "todos" && perfil ? perfil.veiculo : f.veiculo;
  const agoraS = agora();
  const pedidos = vagas.map((t) => ({ t, c: lerCorrida(t.descricao) })).filter(({ c }) => c && (veiculo === "todos" || c.categorias.includes(veiculo) || (veiculo === "plus" && c.categorias.includes("pop"))))
    .map((x) => ({ ...x, ate: m.aqui && x.c.aprox ? distanciaKm(m.aqui, x.c.aprox) * 1.35 : null, porKm: x.c.km ? Number(E.formatUnits(x.t.valor, 18)) / x.c.km : null }))
    .filter((x) => !f.raio || x.ate == null || x.ate <= Number(f.raio))
    .filter((x) => !Number(f.minKm) || x.porKm == null || x.porKm >= Number(f.minKm))
    .filter((x) => !x.c.agendada || x.c.agendada - agoraS < 6 * 3600)
    .sort((a, b) => (b.c.expresso - a.c.expresso) || ((a.ate ?? 99) - (b.ate ?? 99)));
  const ids = new Set(pedidos.map((x) => String(x.t.id)));
  const novos = m.vistos ? [...ids].filter((id) => !m.vistos.has(id)) : [];
  m.vistos = ids;
  if (novos.length) avisarNovoPedido();
  const html = pedidos.map(({ t, c, ate, porKm }) => `<button class="item corrida ${c.expresso ? "expresso" : ""}" data-trabalho="${esc(t.id)}"><span class="ic">${c.icone}</span><span class="meio"><b>${esc(c.de)} → ${esc(c.para)}</b><span class="mudo">${[ate != null ? `🧭 ~${brNum(ate, 1)} km até o embarque` : "", c.km != null ? `${brNum(c.km, 1)} km de viagem` : "", porKm ? `R$ ${brNum(porKm)}/km` : "", c.pessoas > 1 ? `${c.pessoas} pessoas` : "", c.expresso ? "⚡ Expresso" : "", c.agendada ? `⏰ ${horaCurta(c.agendada)}` : "", c.obs].filter(Boolean).map(esc).join(" · ")}</span></span><b>${fmt(t.valor)}</b></button>`).join("")
    || `<div class="cartao"><p class="mudo">Nenhum pedido no seu filtro agora. Assim que alguém pedir, aparece aqui com som.</p></div>`;
  if (box.dataset.html !== html) { box.dataset.html = html; box.innerHTML = html; }
  const st = $("#mot-status");
  if (st) st.textContent = `Online · atualizado às ${new Date().toLocaleTimeString("pt-BR")} · ${pedidos.length} pedido${pedidos.length === 1 ? "" : "s"}${m.aqui ? "" : " · sem sua localização, a distância até o embarque não aparece"}.`;
}

function avisarNovoPedido(texto = "🚗 Pedido de corrida novo!") {
  try { navigator.vibrate?.([120, 60, 120]); } catch { /* sem vibração */ }
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.08, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.35);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + 0.35);
  } catch { /* sem som */ }
  toast(texto);
}

// ---------- Pedir ----------
async function pedirCorrida() {
  const r = S.corrida;
  const ler = (id) => ($(`#${id}`)?.value || "").trim();
  const de = ler("cor-de"), para = ler("cor-para");
  if (!r.dePonto || !r.paraPonto) throw new Error("Marque no mapa o ponto exato do embarque e do destino: é o que o motorista usa no GPS (só o motorista aprovado vê)");
  if (de.length < 3 || para.length < 3) throw new Error("Informe o bairro de embarque e o de destino");
  if (!r.categorias.length) throw new Error("Escolha pelo menos uma categoria");
  if (!r.rota) r.rota = await rotaPelaRua(r.dePonto, r.paraPonto);
  const valor = lerValor(ler("cor-valor"), 18);
  if (valor === 0n) throw new Error("Informe quanto você paga pela corrida");
  const [saldoX, saldoPol] = await Promise.all([c("xBRL").balanceOf(S.endereco), S.provider.getBalance(S.endereco)]);
  if (saldoX < valor) throw new Error(`Você tem ${fmt(saldoX)} BRLS e a corrida é ${fmt(valor)}. Compre BRLS com Pix na Vitrine (💱) e tente de novo.`);
  const kit = S.imp.Encaminhador ? lerValor(ler("cor-kit") || "0", 18) : 0n;
  if (kit > E.parseEther("5")) throw new Error("O gás para o motorista pode ser no máximo 5 POL");
  if (saldoPol < kit + E.parseEther("0.05")) throw new Error(`Você tem ${fmt(saldoPol, 18, 3)} POL: não dá para deixar ${fmt(kit, 18, 3)} de gás e ainda pagar a taxa. Diminua o gás em "Mais opções".`);
  let agendada = null;
  if (r.agendar) {
    agendada = Math.floor(new Date(r.agendar).getTime() / 1000);
    if (!Number.isFinite(agendada) || agendada < agora() + 10 * 60) throw new Error("Agende para pelo menos 10 minutos a partir de agora");
    if (agendada > agora() + 30 * 86400) throw new Error("Agende para no máximo 30 dias");
  }
  const horas = VALIDADES_HORAS.includes(Number(r.validade)) ? Number(r.validade) : 2;
  const favorito = r.favorito && E.isAddress(r.favorito) ? E.getAddress(r.favorito) : E.ZeroAddress;
  const descricao = descricaoCorrida({ categorias: r.categorias, de, para, pessoas: r.pessoas, obs: ler("cor-obs"), aprox: { lat: r.dePonto.lat, lon: r.dePonto.lon }, km: r.rota.km, min: r.rota.min, expresso: r.expresso, agendada });
  const { p, codigo } = novaCorrida({ trabalhador: favorito, valor, prazo: (agendada || agora()) + horas * 3600 + Math.max(3600, Math.round(r.rota.min * 3 * 60)), descricao, privado: enderecoCorrida(r.dePonto, r.paraPonto) });
  await executar("Pedir corrida", [passoAprovar(S.imp.xBRL, S.imp.EscrowTrabalho, valor, "Autorizar BRLS"), { rotulo: "Travar pagamento", fn: (o) => c("EscrowTrabalho", true).criarTrabalho(p, { ...o, value: kit }) }]);
  S.corrida = { categorias: r.categorias, pessoas: 1, validade: r.validade };
  pedirAvisos();
  corridaViva().then(() => atualizarPlantao()).catch(() => {});
  modal(`<h2>✅ Corrida pedida</h2>
    <p>O pagamento está travado. ${favorito !== E.ZeroAddress ? "Seu motorista favorito recebe o pedido." : "Deixe o app aberto: quando um motorista quiser, você vê o carro, a placa e a reputação e aprova."}</p>
    <p><b>🔑 Código do destino</b> — mostre ao motorista <b>só quando chegar</b>. Com ele, o motorista recebe:</p>${qrSvg(codigo)}<div class="codigo">${esc(codigo)}</div>
    <p class="mudo">O código também fica salvo na tela da corrida.</p><button class="btn prim" data-acao="fechar-modal">Entendi</button>`);
  ir("CORRIDA");
}

/** Monta o trabalho de uma corrida (códigos guardados no aparelho). */
function novaCorrida({ trabalhador, valor, prazo, descricao, privado }) {
  const palavras = valor >= E.parseEther("1000") ? 6 : 5;
  const codigo = gerarCodigoEntrega(palavras); // mostrado ao motorista no destino
  const codigoHash = hashCodigo(S.imp.EscrowTrabalho, S.endereco, codigo);
  guardarCodigo(codigoHash, codigo);
  const chegada = gerarCodigoEntrega(palavras); // exigido pelo contrato; na corrida o passageiro confirma o embarque com um toque
  const chegadaHash = hashChegada(S.imp.EscrowTrabalho, S.endereco, chegada);
  guardarCodigo(chegadaHash, chegada);
  try { localStorage.setItem(`xbrl.endereco.${chegadaHash}`, privado); } catch { /* sem armazenamento */ }
  const p = { modalidade: 0, trabalhador, valor, prazo: BigInt(prazo), etapas: 1, codigoHash, chegadaHash, arbitroCliente: E.ZeroAddress, desempateCriador: false, caucao: 0n, devolucaoHash: E.ZeroHash, descricao };
  return { p, codigo, chegadaHash };
}

// ---------- Contraproposta (motorista → passageiro, assinada, pelo avisador) ----------
async function enviarContraproposta() {
  const t = S.params.t;
  const valor = lerValor($("#tr-contra").value);
  if (valor <= t.valor) throw new Error("A contraproposta precisa ser maior que o valor oferecido");
  const msg = JSON.stringify({ v: 1, t: "contra", id: String(t.id), valor: E.formatUnits(valor, 18), motorista: S.endereco, rede: S.chainId, em: agora() });
  const sig = await S.carteira.signMessage(msg);
  const ok = await CO.postarTopico(CO.topico(S.chainId, S.imp.EscrowTrabalho, t.id), PREFIXO_CONTRA + btoa(unescape(encodeURIComponent(JSON.stringify({ msg, sig })))));
  toast(ok ? "Contraproposta enviada ao passageiro" : "O avisador não respondeu. Tente de novo.");
}

function lerContra(texto, t) {
  try {
    const { msg, sig } = JSON.parse(decodeURIComponent(escape(atob(texto.slice(PREFIXO_CONTRA.length)))));
    const o = JSON.parse(msg);
    if (o.t !== "contra" || String(o.id) !== String(t.id) || Number(o.rede) !== Number(S.chainId) || agora() - Number(o.em) > 1800) return null;
    if (E.verifyMessage(msg, sig).toLowerCase() !== String(o.motorista).toLowerCase()) return null;
    const valor = E.parseUnits(String(o.valor), 18);
    if (valor <= t.valor || valor > t.valor * 3n) return null;
    return { texto, motorista: E.getAddress(o.motorista), valor, k: E.id(texto).slice(2, 14), t };
  } catch {
    return null;
  }
}

async function mostrarContrapropostas(box, abertas) {
  if (!box) return;
  const itens = [];
  for (const t of abertas) {
    const textos = await CO.lerTopico(CO.topico(S.chainId, S.imp.EscrowTrabalho, t.id), "1h", PREFIXO_CONTRA).catch(() => []);
    for (const x of textos) { if (!CO.jaResolvido(x)) { const c2 = lerContra(x, t); if (c2) itens.push(c2); } }
  }
  S.contras = new Map(itens.map((x) => [x.k, x]));
  if (itens.length) await vit()?.sincronizar().catch(() => {}); // carro e placa de quem propôs
  const reps = await Promise.all(itens.map((x) => S.escrow.reputacao(x.motorista).catch(() => null)));
  const html = itens.map((x, i) => `<div class="cartao correio destaque"><h2 style="margin-top:0">💬 Contraproposta: R$ ${brNum(E.formatUnits(x.valor, 18))}</h2>
      <p>${linhaMotorista(x.motorista)} ${notaRep(reps[i])}</p>
      <p class="mudo">Você ofereceu R$ ${fmt(x.t.valor)}. Aceitando, o pedido antigo é cancelado (o dinheiro volta) e um novo, de R$ ${brNum(E.formatUnits(x.valor, 18))}, vai direto para este motorista.</p>
      ${botaoSegurar("aceitar a contraproposta", `contra:${x.k}`)}<button class="btn sec" data-acao="contra-recusar" data-k="${esc(x.k)}">Recusar</button></div>`).join("");
  if (box.dataset.html !== html) {
    box.dataset.html = html;
    box.innerHTML = html;
    ligarSegurar(box);
    if (html) avisarNovoPedido("💬 Um motorista fez uma contraproposta");
  }
}

async function aceitarContraproposta(k) {
  const x = S.contras?.get(k);
  if (!x) throw new Error("Essa contraproposta não está mais aqui. Atualize a tela.");
  const antigo = await S.escrow.detalhe(x.t.id);
  if (antigo.estado !== 0 || antigo.pendenteAprovacao) throw new Error("O pedido já mudou (alguém aceitou). Atualize a tela.");
  const resumo = S.escrow.resumoTrabalhos().get(String(x.t.id));
  const privado = (() => { try { return localStorage.getItem(`xbrl.endereco.${antigo.chegadaHash}`) || ""; } catch { return ""; } })();
  const { p, codigo } = novaCorrida({ trabalhador: x.motorista, valor: x.valor, prazo: Math.max(Number(antigo.prazo), agora() + 3 * 3600), descricao: resumo.descricao, privado });
  const kit = antigo.kitGas || 0n;
  await executar("Aceitar contraproposta", [
    passoEscrow("Cancelar o pedido antigo", "cancelar", [BigInt(x.t.id)]),
    passoAprovar(S.imp.xBRL, S.imp.EscrowTrabalho, x.valor, "Autorizar BRLS"),
    { rotulo: "Travar o novo valor para o motorista", fn: (o) => c("EscrowTrabalho", true).criarTrabalho(p, { ...o, value: kit }) },
  ]);
  CO.resolver(x.texto);
  modal(`<h2>✅ Combinado</h2><p>O motorista recebe o pedido e aceita. Depois, envie o endereço exato na tela da corrida.</p><p><b>🔑 Novo código do destino</b>:</p>${qrSvg(codigo)}<div class="codigo">${esc(codigo)}</div><button class="btn prim" data-acao="fechar-modal">Entendi</button>`);
  ir("CORRIDA");
}

// ---------- Cancelar depois do aceite, sem depender de resposta ----------
// O passageiro ASSINA (de graça) a proposta "X% ao motorista" e manda pelo avisador. O motorista:
//   - aceita: o app dele abre o cancelamento, envia a proposta assinada do passageiro e propõe o mesmo X%
//     (propostas iguais → o contrato divide na hora; com 0%, ele só desiste e tudo volta);
//   - recusa ou some: nada trava. Quando o prazo do contrato vence, o passageiro pega 100% de volta
//     sozinho (reembolsarPorPrazo). O motorista se protege marcando a corrida como feita ao chegar.
const PREFIXO_CANCEL = "brlscancel:";
const PREFIXO_CANCEL_NAO = "brlscancelnao:";
const chaveCancel = (id) => `xbrl.cancel.${S.chainId}.${id}`;

async function pedirCancelamento(t, bps) {
  const passo = passoEscrow(`Propor ${bps / 100}% ao motorista`, "proporAcordo", [BigInt(t.id), bps]);
  const texto = await SG.assinar(S.carteira, S.provider, S.imp.Encaminhador, [passo.chamada]);
  const ok = await CO.postarTopico(CO.topico(S.chainId, S.imp.EscrowTrabalho, t.id), PREFIXO_CANCEL + JSON.stringify({ bps, texto }));
  try { localStorage.setItem(chaveCancel(t.id), JSON.stringify({ bps, em: agora() })); } catch { /* ok */ }
  modal(`<h2>${ok ? "📨 Pedido de cancelamento enviado" : "⚠️ O avisador não respondeu"}</h2>
    <p>${ok ? `O motorista vê no app e aceita ou recusa. Aceitando, ele recebe ${bps / 100}% e o resto volta para você na hora.` : "Tente de novo em instantes."}</p>
    <p><b>Se ele não responder</b>, nada trava: a partir de <b>${esc(horaCurta(Number(t.prazo)))}</b> você pega <b>100%</b> de volta com um toque, nesta tela.</p>
    <button class="btn prim" data-acao="fechar-modal">Entendi</button>`);
  render();
}

async function lerPedidoCancelamento(t) {
  const textos = await CO.lerTopico(CO.topico(S.chainId, S.imp.EscrowTrabalho, t.id), "3h", PREFIXO_CANCEL).catch(() => []);
  for (const x of textos.reverse()) {
    try {
      if (CO.jaResolvido(x)) continue;
      const { bps, texto } = JSON.parse(x.slice(PREFIXO_CANCEL.length));
      const d = SG.decodificar(texto);
      if (d.pedidos.length !== 1 || d.pedidos[0].from.toLowerCase() !== t.cliente.toLowerCase()) continue;
      const f = new E.Interface(ABIS.EscrowTrabalho).parseTransaction({ data: d.pedidos[0].data });
      if (f.name !== "proporAcordo" || String(f.args[0]) !== String(t.id) || Number(f.args[1]) !== Number(bps)) continue;
      await SG.conferir(S.provider, S.imp, d);
      return { x, bps: Number(bps), d };
    } catch { /* inválido ou vencido */ }
  }
  return null;
}

async function aceitarCancelamento(t) {
  const p = await lerPedidoCancelamento(t);
  if (!p) throw new Error("O pedido de cancelamento venceu ou já foi usado.");
  if (p.bps === 0) await executar("Aceitar o cancelamento", [passoEscrow("Desistir (tudo volta ao passageiro)", "desistir", [BigInt(t.id)])]);
  else {
    await executar("Aceitar o cancelamento", [
      passoEscrow("Abrir o cancelamento", "abrirDisputa", [BigInt(t.id)]),
      ...SG.passosParaEnviar(S.carteira, S.imp, p.d),
      passoEscrow(`Aceitar ${p.bps / 100}%`, "proporAcordo", [BigInt(t.id), p.bps]),
    ]);
  }
  CO.resolver(p.x);
}

async function recusarCancelamento(t) {
  const p = await lerPedidoCancelamento(t);
  if (p) CO.resolver(p.x);
  const msg = JSON.stringify({ id: String(t.id), em: agora() });
  const sig = await S.carteira.signMessage(msg);
  await CO.postarTopico(CO.topico(S.chainId, S.imp.EscrowTrabalho, t.id), PREFIXO_CANCEL_NAO + JSON.stringify({ msg, sig })).catch(() => {});
  toast("Você recusou. A corrida continua.");
  render();
}

/** Passageiro: o motorista recusou o cancelamento? */
async function motoristaRecusou(t) {
  const textos = await CO.lerTopico(CO.topico(S.chainId, S.imp.EscrowTrabalho, t.id), "3h", PREFIXO_CANCEL_NAO).catch(() => []);
  return textos.some((x) => {
    try { const { msg, sig } = JSON.parse(x.slice(PREFIXO_CANCEL_NAO.length)); return JSON.parse(msg).id === String(t.id) && E.verifyMessage(msg, sig).toLowerCase() === t.trabalhador.toLowerCase(); } catch { return false; }
  });
}

/** Mostra, na tela da corrida, o estado do cancelamento (para os dois lados). */
async function mostrarCancelamento(t, souCliente) {
  const box = $("#cor-cancel");
  if (!box || t.estado !== 1) return;
  let html = "";
  if (souCliente) {
    let pend = null;
    try { pend = JSON.parse(localStorage.getItem(chaveCancel(t.id)) || "null"); } catch { /* ok */ }
    if (pend) {
      const recusou = await motoristaRecusou(t);
      const relogio = Number((await S.provider.getBlock("latest"))?.timestamp || agora()); // relógio da blockchain
      const venceu = relogio > Number(t.prazo);
      html = `<div class="cartao correio ${venceu ? "destaque" : ""}"><h2 style="margin-top:0">${recusou ? "O motorista recusou o cancelamento" : `Cancelamento pedido (${pend.bps / 100}% ao motorista)`}</h2>
        <p>${venceu ? "O prazo do contrato venceu: pegue os 100% de volta agora." : recusou ? "Ele quer fazer a corrida. Se mesmo assim ele não vier," : "Aguardando o motorista responder. Se ele não responder,"}${venceu ? "" : ` a partir de <b>${esc(horaCurta(Number(t.prazo)))}</b> você pega <b>100%</b> de volta aqui.`}</p>
        ${venceu ? botaoSegurar("pegar meu dinheiro de volta", "tr-reembolsarPorPrazo") : ""}</div>`;
    }
  } else {
    const p = await lerPedidoCancelamento(t);
    if (p) {
      html = `<div class="cartao correio destaque"><h2 style="margin-top:0">O passageiro quer cancelar</h2>
        <p>Ele propõe <b>${p.bps / 100}%</b> do valor para você (R$ ${fmt((t.valor * BigInt(p.bps)) / 10000n)})${p.bps ? "" : ": tudo volta para ele"}. Aceitando, o contrato divide na hora.</p>
        ${botaoSegurar("aceitar o cancelamento", "cor-cancel-aceitar")}<button class="btn sec" data-acao="cor-cancel-recusar">Recusar e continuar a corrida</button></div>`;
    }
    if (t.chegou && Number(t.prazo) - agora() < 45 * 60) {
      html += `<div class="aviso">⏰ O prazo do contrato vence às <b>${esc(horaCurta(Number(t.prazo)))}</b>. Ao chegar, receba o código; se o passageiro não mostrar, toque em "marcar a corrida como feita" antes disso.</div>`;
    }
  }
  if (box.dataset.html !== html) { box.dataset.html = html; box.innerHTML = html; ligarSegurar(box); if (html && !souCliente && html.includes("quer cancelar")) avisarNovoPedido("O passageiro pediu para cancelar"); }
}

// ---------- Na corrida: posição do motorista (cifrada só para o passageiro) ----------
const PREFIXO_LOC = "brlsloc:";
async function enviarMinhaPosicao(t) {
  if (S.ultimaPosEnviada && Date.now() - S.ultimaPosEnviada < 20000) return;
  const pos = await minhaPosicao();
  if (!pos) return;
  const pub = await S.chat.chaveDe(t.cliente, t.txCriacao ? [t.txCriacao] : []);
  if (!pub) return;
  const cif = await cifrarChat(S.carteira, pub, JSON.stringify({ lat: Number(pos.lat.toFixed(5)), lon: Number(pos.lon.toFixed(5)), em: agora() }));
  S.ultimaPosEnviada = Date.now();
  await CO.postarTopico(CO.topico(S.chainId, S.imp.EscrowTrabalho, t.id), PREFIXO_LOC + cif).catch(() => {});
}

async function mostrarMotoristaNoMapa(t, embarque) {
  const box = $("#cor-mapa");
  if (!box) return;
  const textos = await CO.lerTopico(CO.topico(S.chainId, S.imp.EscrowTrabalho, t.id), "15m", PREFIXO_LOC).catch(() => []);
  if (!textos.length) return;
  const pub = await S.chat.chaveDe(t.trabalhador, t.txAceite ? [t.txAceite] : []);
  if (!pub) return;
  let ultima = null;
  for (const x of textos.slice(-5)) {
    try {
      const d = JSON.parse((await decifrarChat(S.carteira, pub, x.slice(PREFIXO_LOC.length))).texto);
      if (!ultima || d.em > ultima.em) ultima = d;
    } catch { /* não é para mim */ }
  }
  if (!ultima) return;
  const pontos = [{ lat: ultima.lat, lon: ultima.lon, icone: "🚗", rotulo: "Motorista" }];
  if (embarque && !t.chegou) pontos.push({ ...embarque, icone: "🟢", rotulo: "Embarque" });
  mapaFixo(box, pontos);
  const info = $("#cor-eta");
  if (info) {
    const min = embarque && !t.chegou ? Math.max(1, Math.round(((distanciaKm(ultima, embarque) * 1.35) / 24) * 60)) : null;
    info.textContent = `${min ? `Motorista a ~${min} min do embarque · ` : ""}posição de ${new Date(ultima.em * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  }
}

async function compartilharCorrida() {
  const t = S.params.t;
  const cor = lerCorrida(S.escrow.resumoTrabalhos().get(String(t.id))?.descricao);
  const m = vit()?.motorista(t.trabalhador);
  const texto = `🚗 Estou numa corrida pelo BRLS\nDe: ${cor.de}\nPara: ${cor.para}\nMotorista: ${m?.apelido || curto(t.trabalhador)}${m ? `\nVeículo: ${m.modelo} ${m.cor} · placa ${m.placa}` : ""}\nCarteira do motorista: ${t.trabalhador}\nSaída: ${new Date().toLocaleString("pt-BR")}`;
  if (navigator.share) { try { await navigator.share({ text: texto }); return; } catch { /* cancelou */ } }
  await navigator.clipboard.writeText(texto);
  toast("Dados da corrida copiados: cole no WhatsApp de alguém de confiança.");
}

// ---------- Perfil do veículo, tarifas e ganhos ----------
TELAS.MEU_CARRO = async () => {
  await vit()?.sincronizar().catch(() => {});
  const m = vit()?.motorista(S.endereco) || { apelido: "", veiculo: "pop", modelo: "", cor: "", placa: "" };
  tela(`
    <h1>🚘 Meu veículo</h1>
    <p class="mudo">Fica público na vitrine, como na 99: o passageiro confere carro, cor e placa antes de aprovar e antes de entrar.</p>
    <label for="mc-apelido">Seu nome ou apelido</label><input id="mc-apelido" maxlength="30" value="${esc(m.apelido)}">
    <label for="mc-veiculo">Categoria</label><select id="mc-veiculo">${["moto", "pop", "plus"].map((k) => `<option value="${k}" ${k === m.veiculo ? "selected" : ""}>${VEICULOS[k].icone} ${VEICULOS[k].nome}</option>`).join("")}</select>
    <label for="mc-modelo">Modelo</label><input id="mc-modelo" maxlength="40" placeholder="Ex.: Onix 2020" value="${esc(m.modelo)}">
    <label for="mc-cor">Cor</label><input id="mc-cor" maxlength="20" placeholder="Ex.: prata" value="${esc(m.cor)}">
    <label for="mc-placa">Placa</label><input id="mc-placa" maxlength="10" autocapitalize="characters" placeholder="ABC1D23" value="${esc(m.placa)}">
    <label for="mc-foto">Sua foto (opcional, ajuda o passageiro a reconhecer você)</label><input id="mc-foto" type="file" accept="image/*">
    ${botaoSegurar("publicar meu veículo", "mc-publicar")}
    <button class="btn sec" data-ir="MOTORISTA">Voltar</button>`);
  $("#mc-foto").addEventListener("change", (ev) => { S.carroFoto = ev.target.files[0] || null; });
};

async function publicarCarro() {
  const ler = (id) => ($(`#${id}`)?.value || "").trim();
  const o = { t: "m", id: "motorista", apelido: ler("mc-apelido"), veiculo: ler("mc-veiculo"), modelo: ler("mc-modelo"), cor: ler("mc-cor"), placa: ler("mc-placa").toUpperCase().replace(/[^A-Z0-9]/g, ""), status: "ativo" };
  if (o.apelido.length < 2 || o.modelo.length < 2 || o.cor.length < 2) throw new Error("Preencha nome, modelo e cor");
  if (!/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(o.placa)) throw new Error("Placa inválida (ex.: ABC1D23 ou ABC1234)");
  const ant = vit().motorista(S.endereco);
  let itens;
  if (S.carroFoto || !ant?.fotos?.length) itens = await montarItens(o, S.carroFoto ? [S.carroFoto] : []);
  else { await vit().fotos(ant); itens = [codificar({ ...o, fotos: ant.fotos }), ...(vit().fotosMem.get(ant.tx) || [])]; }
  await publicarItens("Publicar meu veículo", itens);
  S.carroFoto = null;
  await vit().sincronizar().catch(() => {});
  ir("MOTORISTA");
}

TELAS.TARIFAS = async () => {
  const t = tarifas();
  const campo = (k, f) => `<input id="tf-${k}-${f}" inputmode="decimal" value="${esc(brNum(t[k][f]))}" aria-label="${VEICULOS[k].nome} ${f}">`;
  tela(`
    <h1>⚙️ Tarifas sugeridas</h1>
    <p class="mudo">É só a sugestão que aparece ao pedir: quem pede sempre pode mudar o preço. Fica salvo neste aparelho.</p>
    <div class="cartao tarifas"><div class="tf-linha tf-cab"><span></span><b>Base</b><b>Por km</b><b>Por min</b></div>
      ${["moto", "pop", "plus"].map((k) => `<div class="tf-linha"><b>${VEICULOS[k].icone} ${VEICULOS[k].nome}</b>${campo(k, "base")}${campo(k, "km")}${campo(k, "min")}</div>`).join("")}</div>
    <label for="tf-expresso">⚡ Expresso: quanto a mais (%)</label><input id="tf-expresso" inputmode="decimal" value="${esc(brNum(t.expresso, 0))}">
    <label for="tf-minimo">Preço mínimo de uma corrida (R$)</label><input id="tf-minimo" inputmode="decimal" value="${esc(brNum(t.minimo))}">
    <p class="mudo" id="tf-exemplo"></p>
    <button class="btn prim" data-acao="tf-salvar">Salvar tarifas</button>
    <button class="btn sec" data-acao="tf-padrao">Voltar às tarifas padrão</button>
    <button class="btn sec" data-ir="CORRIDA">Voltar</button>`);
  const exemplo = () => {
    try {
      const nt = lerTarifasDaTela();
      $("#tf-exemplo").textContent = `Exemplo: 8 km em 20 min = Moto R$ ${brNum(precoSugerido("moto", 8, 20, false, nt))} · Pop R$ ${brNum(precoSugerido("pop", 8, 20, false, nt))} · Plus R$ ${brNum(precoSugerido("plus", 8, 20, false, nt))}`;
    } catch { /* digitando */ }
  };
  $$(".tarifas input, #tf-expresso, #tf-minimo").forEach((i) => i.addEventListener("input", exemplo));
  exemplo();
};
function lerTarifasDaTela() {
  const n = (id) => { const v = Number(String($(`#${id}`).value).replace(/\./g, "").replace(",", ".")); if (!Number.isFinite(v) || v < 0) throw new Error("Valor inválido nas tarifas"); return v; };
  const t = { expresso: n("tf-expresso"), minimo: n("tf-minimo") };
  for (const k of ["moto", "pop", "plus"]) t[k] = { base: n(`tf-${k}-base`), km: n(`tf-${k}-km`), min: n(`tf-${k}-min`) };
  return t;
}

TELAS.GANHOS = async () => {
  tela(`<h1>📊 Meus ganhos</h1><div class="cartao"><div class="giro"></div><p class="mudo">Somando suas corridas…</p></div>`);
  await S.escrow.sincronizar();
  const eu = S.endereco.toLowerCase();
  const feitas = [...S.escrow.resumoTrabalhos().values()].filter((t) => t.fim === "concluido" && t.trabalhador?.toLowerCase() === eu && lerCorrida(t.descricao)).slice(-200);
  const blocos = new Map();
  for (const t of feitas) {
    const b = t.historico.find((h) => h.nome === "TrabalhoConcluido")?.bloco ?? t.bloco;
    if (!blocos.has(b)) blocos.set(b, S.provider.getBlock(b).then((x) => Number(x?.timestamp || 0)).catch(() => 0));
  }
  const linhas = await Promise.all(feitas.map(async (t) => {
    const b = t.historico.find((h) => h.nome === "TrabalhoConcluido")?.bloco ?? t.bloco;
    const c2 = lerCorrida(t.descricao);
    return { em: await blocos.get(b), valor: Number(E.formatUnits(t.valor, 18)) * 0.999, km: c2.km || 0, t, c: c2 };
  }));
  const agoraS = agora();
  const inicioHoje = Math.floor(new Date().setHours(0, 0, 0, 0) / 1000);
  const soma = (l) => ({ n: l.length, v: l.reduce((s, x) => s + x.valor, 0), km: l.reduce((s, x) => s + x.km, 0) });
  const hoje = soma(linhas.filter((x) => x.em >= inicioHoje));
  const semana = soma(linhas.filter((x) => x.em >= agoraS - 7 * 86400));
  const total = soma(linhas);
  const bloco = (nome, s) => `<div class="linha"><span>${nome}</span><span><b>R$ ${brNum(s.v)}</b> <small class="mudo">${s.n} corrida${s.n === 1 ? "" : "s"}${s.km ? ` · ${brNum(s.km, 1)} km · R$ ${brNum(s.v / s.km)}/km` : ""}</small></span></div>`;
  tela(`
    <h1>📊 Meus ganhos</h1>
    <div class="cartao">${bloco("Hoje", hoje)}${bloco("Últimos 7 dias", semana)}${bloco("Total", total)}</div>
    <p class="mudo">Já sem a taxa de 0,1% do protocolo. Gorjetas chegam direto na carteira (veja o Extrato).</p>
    <h2>Últimas corridas</h2>${linhas.slice(-15).reverse().map((x) => `<div class="linha"><span>${esc(x.c.de)} → ${esc(x.c.para)}<br><small class="mudo">${x.em ? esc(horaCurta(x.em)) : ""}${x.km ? ` · ${brNum(x.km, 1)} km` : ""}</small></span><b>R$ ${brNum(x.valor)}</b></div>`).join("") || `<p class="mudo">Nenhuma corrida concluída ainda.</p>`}
    <button class="btn sec" data-ir="MOTORISTA">Voltar</button>`);
};
