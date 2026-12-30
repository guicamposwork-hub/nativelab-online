import { $, $$, reais, dataCurta, dataLonga, nomeMes, somarDias, plural, el } from './comum.js';
import { api } from './painel-api.js';

let d;
let dia = null; // null acompanha o dia atual, mesmo com a tela aberta de um dia para o outro
const janela = $('#janela');
const situacao = { paga: 'Paga', pendente: 'Esperando pagamento', expirada: 'Não pagou a tempo', cancelada: 'Cancelada', estornada: 'Dinheiro devolvido', revisar: 'Conferir valor pago', pago_sem_vaga: 'Pagou, mas ficou sem vaga' };
const ordem = new Intl.Collator('pt-BR');
const horaDe = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
const diaDe = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(ms);
const gerente = () => d.eu.papel === 'gerente';
const oQue = (r) => (r.tipo === 'chale' ? plural(r.unidades, 'chalé', 'chalés') : plural(r.unidades, 'barraca', 'barracas'));
const gente = (r) => r.presentes ?? r.pessoas;
const somaGente = (rs) => plural(rs.reduce((s, r) => s + gente(r), 0), 'pessoa', 'pessoas');
const dentroAgora = (r) => r.checkin_em && !r.checkout_em;
const semAcento = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function recado(texto, desfazer) {
  const r = $('#recado');
  const b = $('button', r);
  $('span', r).textContent = texto;
  b.hidden = !desfazer;
  b.onclick = () => { r.classList.remove('vis'); desfazer?.(); };
  r.classList.add('vis');
  clearTimeout(recado.t);
  recado.t = setTimeout(() => r.classList.remove('vis'), desfazer ? 9000 : 4000);
}

function combina(r, busca) {
  const f = semAcento(busca.trim());
  if (!f) return true;
  const num = f.replace(/\D/g, '');
  return semAcento(r.nome).includes(f) || r.codigo.toLowerCase().includes(f) || (num.length > 3 && r.telefone.includes(num));
}

/* ---------- Hoje ---------- */
function item(r, { quando, extra, botao }) {
  const lugar = r.lugar ? (r.tipo === 'chale' ? `${r.lugar.includes(',') ? 'Chalés' : 'Chalé'} ${r.lugar}` : r.lugar) : '';
  return el('article', { className: 'item' },
    el('p', { className: 'hora' }, ...quando),
    el('div', {},
      el('button', { type: 'button', className: 'nome', onclick: () => abrirReserva(r.codigo) }, r.nome),
      el('p', { className: 'meta' }, [lugar || oQue(r), plural(gente(r), 'pessoa', 'pessoas'), r.codigo].join(', '), ...(extra ? [' ', el('span', { className: 'selo alerta' }, extra)] : [])),
      ...(r.obs ? [el('p', { className: 'obs' }, r.obs)] : [])),
    ...(botao ? [botao] : []));
}
const botaoIn = (r) => el('button', { type: 'button', className: 'botao menor', onclick: () => abrirCheckin(r) }, 'Check-in');
const botaoOut = (r) => el('button', { type: 'button', className: 'botao claro menor', onclick: () => abrirCheckout(r) }, 'Check-out');

function grupo(classe, titulo, rs, vazio, montar) {
  return el('section', { className: `grupo ${classe}` },
    el('header', {}, el('h2', {}, titulo), el('p', { className: 'num' }, rs.length ? `${plural(rs.length, 'reserva', 'reservas')}, ${somaGente(rs)}` : 'ninguém')),
    ...(rs.length ? rs.map(montar) : [el('p', { className: 'vazio-lista' }, vazio)]));
}

function hoje() {
  const D = dia ?? d.hoje;
  const ehHoje = D === d.hoje;
  const futuro = D > d.hoje;
  $('#dia-nome').textContent = ehHoje ? `Hoje, ${dataLonga(D)}` : dataLonga(D);
  $('#dia-hoje').hidden = ehHoje;
  $('#dia-ant').disabled = D <= d.hoje;
  const busca = $('#filtro-dia').value;
  const rs = d.reservas.filter((r) => combina(r, busca));
  const pagas = rs.filter((r) => r.status === 'paga');
  const porHora = (a, b) => a.chegada.localeCompare(b.chegada) || a.hora.localeCompare(b.hora) || ordem.compare(a.nome, b.nome);
  const porNome = (a, b) => a.saida.localeCompare(b.saida) || ordem.compare(a.nome, b.nome);

  const chegam = pagas.filter((r) => !r.checkin_em && (r.chegada === D || (ehHoje && r.chegada < D && r.saida > D))).sort(porHora);
  const saem = pagas.filter((r) => !r.checkout_em && (futuro ? r.saida === D : r.checkin_em && r.saida <= D)).sort(porNome);
  const dentro = pagas.filter((r) => !r.checkout_em && r.saida > D && (futuro ? r.chegada < D : r.checkin_em)).sort(porNome);
  const foram = ehHoje ? rs.filter((r) => r.checkout_em && diaDe(r.checkout_em) === D) : [];
  const problemas = ehHoje ? rs.filter((r) => ['revisar', 'pago_sem_vaga'].includes(r.status)) : [];

  $('#atencao').replaceChildren(...(problemas.length ? [el('h2', {}, 'Precisa de atenção'), ...problemas.map((r) => item(r, {
    quando: [dataCurta(r.chegada)], extra: situacao[r.status],
    botao: el('button', { type: 'button', className: 'botao menor', onclick: () => abrirReserva(r.codigo) }, 'Resolver'),
  }))] : []));
  const nada = busca.trim() ? 'Ninguém com essa busca.' : null;
  const quandoSai = (r) => (r.saida === d.hoje ? 'hoje' : r.saida === somarDias(d.hoje, 1) ? 'amanhã' : dataCurta(r.saida));
  $('#listas').replaceChildren(
    grupo('chegam', 'Chegam', chegam, nada ?? (ehHoje ? 'Todo mundo já chegou.' : 'Ninguém chega neste dia.'), (r) => item(r, {
      quando: [r.hora], extra: r.chegada < D ? `era para ${dataCurta(r.chegada)}` : '', botao: ehHoje && botaoIn(r) })),
    grupo('saem', 'Saem', saem, nada ?? 'Ninguém sai neste dia.', (r) => item(r, {
      quando: [d.config.tipos[r.tipo].saida, el('small', {}, 'até')].reverse(), extra: r.saida < D ? `era para ${dataCurta(r.saida)}` : '', botao: ehHoje && botaoOut(r) })),
    grupo('dentro', futuro ? 'Continuam no parque' : 'Estão no parque', dentro, nada ?? 'Ninguém hospedado além de quem sai no dia.', (r) => item(r, {
      quando: [el('small', {}, 'sai'), quandoSai(r)], botao: ehHoje && botaoOut(r) })),
    ...(foram.length ? [grupo('foram', 'Já saíram hoje', foram, '', (r) => item(r, { quando: [horaDe(r.checkout_em)] }))] : []));
}

/* ---------- Reservas ---------- */
function reservas() {
  const busca = $('#filtro').value;
  const fora = ['expirada', 'cancelada', 'estornada'];
  const rs = d.reservas.filter((r) => (busca.trim() ? combina(r, busca) : !fora.includes(r.status) && !r.checkout_em));
  const saida = [];
  let mes;
  for (const r of rs) {
    if (r.chegada.slice(0, 7) !== mes) { mes = r.chegada.slice(0, 7); saida.push(el('h2', { className: 'mes-nome' }, nomeMes(`${mes}-01`))); }
    const estado = r.checkout_em ? 'Já saiu' : r.checkin_em ? 'Está no parque' : situacao[r.status];
    saida.push(item(r, { quando: [dataCurta(r.chegada), el('small', {}, `a ${dataCurta(r.saida)}`)],
      botao: el('span', { className: `selo ${['revisar', 'pago_sem_vaga', 'pendente'].includes(r.status) ? 'alerta' : ''}` }, estado) }));
  }
  $('#lista').replaceChildren(...(saida.length ? saida : [el('p', { className: 'vazio-lista' }, busca.trim() ? 'Nenhuma reserva com essa busca.' : 'Nenhuma reserva daqui para a frente.')]));
}

/* ---------- Ocupação ---------- */
const diaSemana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });
function ocupacao() {
  const { chale, camping } = d.ocupacao;
  const linha = (nome, livres, cap) => el('span', { className: !livres ? 'cheio' : livres / cap <= 0.2 ? 'quase' : '' }, el('i', {}, nome), el('i', {}, String(livres)));
  const semanas = [];
  for (let i = 0; i < chale.length; i += 7) semanas.push(el('div', { className: 'semana-linha' }, ...chale.slice(i, i + 7).map((x, j) => {
    const b = el('button', { type: 'button', className: 'noite' }, el('b', {}, `${diaSemana.format(new Date(x.data)).replace('.', '')} ${dataCurta(x.data)}`),
      linha('Chalé', x.livres, d.config.tipos.chale.capacidade), linha('Camping', camping[i + j].livres, d.config.tipos.camping.capacidade));
    b.onclick = () => { dia = x.data === d.hoje ? null : x.data; location.hash = 'hoje'; hoje(); scrollTo(0, 0); };
    return b;
  })));
  $('#ocupacao-semanas').replaceChildren(...semanas);
  $('#bloqueios').replaceChildren(...d.bloqueios.map((b) => el('li', {},
    el('span', {}, `${d.config.tipos[b.tipo].nome}: ${plural(b.unidades, 'vaga', 'vagas')}, ${dataCurta(b.inicio)} a ${dataCurta(b.fim)}. ${b.motivo}`),
    el('button', { type: 'button', className: 'texto', onclick: () => acao('desbloquear', { id: b.id }, 'Vagas liberadas.') }, 'Liberar'))));
}

/* ---------- Janelas ---------- */
function abrir(titulo, ...conteudo) {
  const x = el('button', { type: 'button', className: 'fechar', 'aria-label': 'Fechar', onclick: () => janela.close() });
  x.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg>';
  $('#janela-corpo').replaceChildren(el('div', { className: 'janela-topo' }, el('h2', { id: 'janela-titulo' }, titulo), x), ...conteudo);
  if (!janela.open) janela.showModal();
  $('#janela-corpo').scrollTop = 0;
}
janela.addEventListener('click', (e) => { if (e.target === janela) janela.close(); });
const dados = (pares) => el('dl', { className: 'dados' }, ...pares.map(([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b))));
const campo = (rotulo, controle, larga) => el('label', { className: `campo${larga ? ' larga' : ''}` }, el('span', {}, rotulo), controle);
const input = (name, value, o = {}) => el('input', { name, type: 'text', ...o, value });

// Formulário de janela: mostra o erro no lugar e só fecha quando dá certo.
function formulario(conteudo, rotulo, enviarForm) {
  const erro = el('p', { className: 'erro', role: 'alert', hidden: true });
  const b = el('button', { className: 'botao' }, rotulo);
  const f = el('form', {}, ...conteudo, erro, b);
  f.onsubmit = async (e) => {
    e.preventDefault();
    b.disabled = true;
    erro.hidden = true;
    try { await enviarForm(f); } catch (x) { erro.textContent = x.message; erro.hidden = false; }
    b.disabled = false;
  };
  return f;
}
const desfazer = (codigo) => acao('desfazer', { codigo }, 'Desfeito.');

function abrirCheckin(r) {
  const t = d.config.tipos[r.tipo];
  const max = r.unidades * t.pessoasPorUnidade;
  const pessoas = el('select', { name: 'pessoas' }, ...Array.from({ length: max }, (_, i) => el('option', {}, String(i + 1))));
  pessoas.value = String(Math.min(r.pessoas, max));
  let lugar;
  if (r.tipo === 'chale') {
    const ocupados = new Set(d.reservas.filter((x) => x.tipo === 'chale' && dentroAgora(x)).flatMap((x) => x.lugar.split(', ').map(Number)));
    lugar = el('fieldset', { className: 'chips' }, el('legend', {}, r.unidades === 1 ? 'Qual chalé?' : `Quais chalés? Escolha ${r.unidades}.`),
      ...Array.from({ length: t.capacidade }, (_, i) => el('label', {}, el('input', { type: r.unidades === 1 ? 'radio' : 'checkbox', name: 'lugar', value: String(i + 1), disabled: ocupados.has(i + 1), 'aria-label': `Chalé ${i + 1}${ocupados.has(i + 1) ? ', ocupado' : ''}` }), String(i + 1))));
  } else lugar = campo('Onde montou ou placa do carro (se quiser)', input('lugar', '', { maxLength: 60 }));
  abrir(`Check-in de ${r.nome}`,
    dados([['Reserva', `${oQue(r)}, ${plural(r.pessoas, 'pessoa', 'pessoas')}`], ['Fica até', `${dataLonga(r.saida)}, ${t.saida}`]]),
    ...(r.obs ? [el('p', { className: 'faixa' }, r.obs)] : []),
    formulario([campo('Quantas pessoas vieram?', pessoas), lugar], 'Confirmar check-in', async (f) => {
      await api('/api/painel/checkin', { codigo: r.codigo, pessoas: Number(f.pessoas.value),
        lugar: r.tipo === 'chale' ? $$('[name=lugar]:checked', f).map((x) => Number(x.value)) : f.lugar.value });
      janela.close();
      recado(`${r.nome} entrou.`, () => desfazer(r.codigo));
      await carregar();
    }));
}

function abrirCheckout(r) {
  const cedo = r.saida > d.hoje;
  abrir(`Check-out de ${r.nome}`,
    dados([[r.tipo === 'chale' ? 'Chalé' : 'Camping', r.lugar || oQue(r)], ['Pessoas', String(gente(r))], ['Saída combinada', dataLonga(r.saida)]]),
    ...(cedo ? [el('p', { className: 'faixa' }, 'Está saindo antes da data. As noites que sobram voltam para o site.')] : []),
    formulario([], 'Confirmar check-out', async () => {
      await api('/api/painel/checkout', { codigo: r.codigo });
      janela.close();
      recado(`${r.nome} saiu.`, () => desfazer(r.codigo));
      await carregar();
    }));
}

async function abrirReserva(codigo) {
  const r = d.reservas.find((x) => x.codigo === codigo);
  if (!r) return janela.close();
  const fone = r.telefone.length <= 11 ? `55${r.telefone}` : r.telefone;
  const msg = `Olá, ${r.nome.split(' ')[0]}! Aqui é do Park Praia. Sua reserva ${r.codigo} é para ${dataLonga(r.chegada)}, às ${r.hora}. Até lá!`;
  const podeEntrar = r.status === 'paga' && !r.checkin_em && r.chegada <= d.hoje && r.saida > d.hoje;
  const acoes = el('div', { className: 'acoes' });
  if (podeEntrar) acoes.append(el('button', { type: 'button', className: 'botao', onclick: () => abrirCheckin(r) }, 'Check-in'));
  if (dentroAgora(r)) acoes.append(el('button', { type: 'button', className: 'botao', onclick: () => abrirCheckout(r) }, 'Check-out'));
  if (r.status === 'revisar' && gerente()) acoes.append(el('button', { type: 'button', className: 'botao', onclick: async () => { await acao('aprovar', { codigo }, 'Reserva liberada.'); abrirReserva(codigo); } }, 'Liberar reserva'));
  acoes.append(el('a', { className: 'botao claro', href: `https://wa.me/?text=${encodeURIComponent(msg)}`, target: '_blank', rel: 'noopener' }, 'Abrir WhatsApp'));

  const partes = [dados([
    ['Situação', r.checkout_em ? `Saiu às ${horaDe(r.checkout_em)}` : r.checkin_em ? `Entrou em ${dataCurta(diaDe(r.checkin_em))}, ${horaDe(r.checkin_em)}` : situacao[r.status]],
    ['Código', r.codigo],
    ['Chegada', `${dataLonga(r.chegada)}, ${r.hora}`],
    ['Saída', dataLonga(r.saida)],
    ['Reserva', `${oQue(r)}, ${plural(r.pessoas, 'pessoa', 'pessoas')}`],
    ['Valor', `${reais(r.total)}, ${r.origem === 'painel' ? (r.forma || 'pela equipe') : 'pelo site'}`],
    ['WhatsApp', r.telefone.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3')],
    ...(r.lugar ? [[r.tipo === 'chale' ? 'Chalé' : 'Lugar', r.lugar]] : []),
  ]), acoes];
  if (r.status === 'pago_sem_vaga') partes.push(el('p', { className: 'faixa' }, 'Pagou depois do prazo e a vaga acabou. Combine outra data aqui embaixo ou peça ao gerente para devolver o dinheiro no Mercado Pago.'));
  if (r.status === 'revisar' && !gerente()) partes.push(el('p', { className: 'faixa' }, 'O valor pago não bate com o da reserva. Só o gerente pode liberar.'));

  partes.push(formulario([campo('Observação para a equipe', el('textarea', { name: 'obs', rows: 2, maxLength: 500, value: r.obs }))], 'Salvar observação', async (f) => {
    await api('/api/painel/observar', { codigo, obs: f.obs.value });
    recado('Observação salva.');
    await carregar();
  }));

  if (['paga', 'pago_sem_vaga'].includes(r.status) && !r.checkout_em) {
    const chegada = input('chegada', r.chegada, { type: 'date', required: true, disabled: Boolean(r.checkin_em), min: d.hoje });
    const saida = input('saida', r.saida, { type: 'date', required: true, min: d.hoje });
    partes.push(el('details', { open: r.status === 'pago_sem_vaga' }, el('summary', {}, r.checkin_em ? 'Mudar a data da saída' : 'Mudar datas'),
      formulario([el('div', { className: 'grade' }, campo('Chegada', chegada), campo('Saída', saida))], 'Salvar novas datas', async () => {
        const { diferenca } = await api('/api/painel/remarcar', { codigo, chegada: chegada.value, saida: saida.value });
        await carregar();
        await abrirReserva(codigo);
        if (diferenca) $('#janela-corpo').children[0].after(el('p', { className: 'faixa', role: 'status' },
          diferenca > 0 ? `Datas salvas. Falta cobrar ${reais(diferenca)} do hóspede.` : `Datas salvas. O novo período custa ${reais(-diferenca)} a menos.`));
        else recado('Datas salvas.');
      })));
  }
  const lista = el('ul', { className: 'historico' }, el('li', {}, 'Buscando…'));
  const historico = el('details', {}, el('summary', {}, 'O que já foi feito'), lista);
  historico.ontoggle = async () => {
    if (!historico.open) return;
    const h = await api(`/api/painel/historico?c=${encodeURIComponent(codigo)}`).catch((e) => [{ erro: e.message }]);
    lista.replaceChildren(...(h.length ? h.map((x) => el('li', {}, x.erro ?? `${dataCurta(diaDe(x.quando))}, ${horaDe(x.quando)}: ${x.texto} (${x.quem})`)) : [el('li', {}, 'Reserva feita pelo site. A equipe ainda não mexeu nela.')]));
  };
  partes.push(historico);
  const final = el('div', { className: 'acoes' });
  if (r.checkin_em) final.append(el('button', { type: 'button', className: 'texto', onclick: async () => { await desfazer(codigo); abrirReserva(codigo); } }, r.checkout_em ? 'Desfazer check-out' : 'Desfazer check-in'));
  if (gerente() && !r.checkin_em && ['paga', 'pendente', 'revisar'].includes(r.status)) {
    const b = el('button', { type: 'button', className: 'texto' }, 'Cancelar reserva');
    b.onclick = async () => {
      if (!b.dataset.certeza) { b.dataset.certeza = '1'; b.textContent = 'Toque de novo para cancelar'; setTimeout(() => { delete b.dataset.certeza; b.textContent = 'Cancelar reserva'; }, 4000); return; }
      janela.close();
      await acao('cancelar', { codigo }, r.status !== 'pendente' ? 'Reserva cancelada. O dinheiro não volta sozinho: devolva ao cliente.' : 'Reserva cancelada.');
    };
    final.append(b);
  }
  if (final.children.length) partes.push(final);
  abrir(r.nome, ...partes);
}

function abrirNova() {
  const tipo = el('select', { name: 'tipo' }, el('option', { value: 'chale' }, 'Chalé'), el('option', { value: 'camping' }, 'Camping'));
  const lista = (name, itens) => el('select', { name }, ...itens.map((x) => el('option', {}, x)));
  const numeros = (n) => Array.from({ length: n }, (_, i) => String(i + 1));
  const unidades = lista('unidades', []);
  const pessoas = lista('pessoas', []);
  const rotulo = campo('Chalés', unidades);
  const chegada = input('chegada', d.hoje, { type: 'date', min: d.hoje, required: true });
  const saida = input('saida', somarDias(d.hoje, 1), { type: 'date', min: somarDias(d.hoje, 1), required: true });
  const previa = el('p', { className: 'faixa', role: 'status' });
  let pedido = 0;
  const conta = async () => {
    const vez = ++pedido;
    if (!chegada.value || !saida.value || saida.value <= chegada.value) { previa.textContent = 'A saída precisa ser depois da chegada.'; return; }
    try {
      const dias = await api(`/api/vagas?tipo=${tipo.value}&de=${chegada.value}&ate=${saida.value}`);
      if (vez !== pedido) return; // resposta antiga: a pessoa já mudou os campos
      const livres = Math.min(...dias.map((x) => x.livres));
      const fator = Number(d.config.tipos[tipo.value].cobranca === 'pessoa' ? pessoas.value : unidades.value);
      const total = dias.reduce((s, x) => s + x.preco, 0) * fator;
      previa.textContent = livres < Number(unidades.value) ? (livres ? `Só tem ${plural(livres, 'vaga livre', 'vagas livres')} nessas datas.` : 'Lotado nessas datas.') : `Cobrar ${reais(total)} por ${plural(dias.length, 'noite', 'noites')}. ${plural(livres, 'vaga livre', 'vagas livres')}.`;
    } catch (e) { if (vez === pedido) previa.textContent = e.message; }
  };
  const encher = (s, ate, valor) => { s.replaceChildren(...numeros(ate).map((n) => el('option', {}, n))); s.value = String(Math.min(ate, valor)); };
  const ajustar = () => {
    const t = d.config.tipos[tipo.value];
    $('span', rotulo).textContent = tipo.value === 'chale' ? 'Chalés' : 'Barracas';
    encher(unidades, t.maxUnidades, 1);
    encher(pessoas, t.pessoasPorUnidade, 2);
  };
  ajustar();
  const agora = horaDe(Date.now());
  const f = formulario([el('div', { className: 'grade' },
    campo('Tipo', tipo), rotulo, campo('Chegada', chegada), campo('Saída', saida),
    campo('Horário de chegada', input('hora', agora, { type: 'time', required: true })), campo('Pessoas', pessoas),
    campo('Nome', input('nome', '', { required: true, autocomplete: 'off' }), true),
    campo('WhatsApp com DDD', input('telefone', '', { type: 'tel', required: true, autocomplete: 'off' })),
    campo('Como pagou', lista('forma', ['Pix', 'Dinheiro', 'Cartão', 'Booking']))), previa], 'Salvar reserva', async () => {
    const v = Object.fromEntries(new FormData(f));
    const { codigo } = await api('/api/painel/reserva', { ...v, unidades: Number(v.unidades), pessoas: Number(v.pessoas) });
    await carregar();
    recado(`Reserva ${codigo} salva.`);
    await abrirReserva(codigo);
  });
  f.addEventListener('change', (e) => {
    if (e.target === tipo) ajustar();
    if (e.target === unidades) {
      const n = Number(unidades.value);
      encher(pessoas, n * d.config.tipos[tipo.value].pessoasPorUnidade, Math.max(n, Number(pessoas.value)));
    }
    if (e.target === chegada && chegada.value) { saida.min = somarDias(chegada.value, 1); if (saida.value < saida.min) saida.value = saida.min; }
    conta();
  });
  abrir('Nova reserva', el('p', {}, 'Para quem chegou sem reserva, ligou ou comprou pelo Booking. Salve só depois de receber.'), f);
  conta();
}

/* ---------- Números ---------- */
let mesVisto = null; // null acompanha o mês atual
const mesAtual = () => mesVisto ?? d.hoje.slice(0, 7);
const outroMes = (m, n) => { const x = new Date(`${m}-01`); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 7); };
const porcento = (x) => `${x > 0 && x < 0.01 ? 'menos de 1' : Math.round(x * 100)}%`;
const soMes = (m) => nomeMes(`${m}-01`).split(' ')[0];

function bloco(rotulo, valor, nota) {
  return el('div', { className: 'numero' }, el('p', {}, rotulo), el('b', {}, valor), el('p', { className: 'nota' }, nota));
}

function graficoNoites(tipo, t) {
  const nome = tipo === 'chale' ? 'Chalé' : 'Camping';
  const vaga = tipo === 'chale' ? ['chalé', 'chalés'] : ['barraca', 'barracas'];
  // Eixo em unidades. Com muita vaga sobrando, o topo desce até perto do dia mais cheio, senão as barras somem.
  const cheia = Math.max(1, ...t.dias.map((x) => x.vagas));
  const pico = Math.max(0, ...t.dias.map((x) => x.usadas));
  const topo = pico * 4 >= cheia ? Math.max(cheia, pico) : Math.min(cheia, [10, 20, 40, 60, 100, 200, 400, 1000, 2000].find((x) => x >= pico) ?? cheia);
  const dica = el('p', { className: 'dica', hidden: true });
  const barras = t.dias.map((x) => {
    const barra = el('i');
    barra.style.height = `${(x.usadas / topo) * 100}%`;
    return el('span', { className: x.data === d.hoje ? 'hoje' : '' }, barra);
  });
  const area = el('div', { className: 'barras' }, ...barras);
  // Vale a coluna inteira, não só a barra: noite vazia também responde.
  const mostrar = (e) => {
    const caixa = area.getBoundingClientRect();
    const i = Math.min(t.dias.length - 1, Math.max(0, Math.floor(((e.clientX - caixa.left) / caixa.width) * t.dias.length)));
    const x = t.dias[i];
    barras.forEach((b, j) => b.classList.toggle('alvo', j === i));
    dica.textContent = `${diaSemana.format(new Date(x.data)).replace('.', '')} ${dataCurta(x.data)}: ${plural(x.usadas, ...vaga)} de ${x.vagas}`;
    dica.hidden = false;
    dica.style.left = `${Math.min(Math.max(((i + 0.5) / t.dias.length) * caixa.width, 82), caixa.width - 82)}px`;
  };
  const sair = () => { dica.hidden = true; barras.forEach((b) => b.classList.remove('alvo')); };
  area.addEventListener('pointermove', mostrar);
  area.addEventListener('pointerdown', mostrar);
  area.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') sair(); });
  const dias = el('div', { className: 'eixo-dias', 'aria-hidden': 'true' }, ...t.dias.map((x, i) => el('span', {}, i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : '')));
  return el('figure', { className: `noites ${tipo}` },
    el('figcaption', {}, el('h2', {}, nome), el('p', {}, el('b', {}, porcento(t.taxa)), ' das noites reservadas')),
    el('p', { className: 'nota' }, `${vaga[1][0].toUpperCase()}${vaga[1].slice(1)} ocupad${tipo === 'chale' ? 'os' : 'as'} por noite, de ${cheia}`),
    el('div', { className: 'quadro', role: 'img', 'aria-label': `${nome}: ${porcento(t.taxa)} das noites reservadas. Os números de cada noite estão na tabela abaixo.` },
      el('div', { className: 'eixo', 'aria-hidden': 'true' }, el('span', {}, String(topo)), el('span', {}, topo % 2 ? '' : String(topo / 2)), el('span', {}, '0')), area, dica), dias);
}

function comparar(titulo, linhas) {
  const maior = Math.max(1, ...linhas.map((x) => x.valor));
  return el('section', { className: 'comparar' }, el('h2', {}, titulo), el('dl', {}, ...linhas.map((x) => {
    const barra = el('i', { className: x.classe ?? '' });
    barra.style.width = `${(x.valor / maior) * 100}%`;
    return el('div', {}, el('dt', {}, x.nome, el('small', {}, plural(x.reservas, 'reserva', 'reservas'))), el('dd', {}, el('span', {}, ...(x.valor ? [barra] : [])), el('b', { className: 'num' }, reais(x.valor))));
  })));
}

let pedidoNumeros = 0;
async function numeros() {
  const vez = ++pedidoNumeros;
  const mes = mesAtual();
  const titulo = nomeMes(`${mes}-01`);
  $('#mes-nome').textContent = titulo;
  let n;
  try { n = await api(`/api/painel/numeros?mes=${mes}`); } catch (e) {
    if (vez === pedidoNumeros) { $('#numeros-erro').textContent = e.message; $('#numeros-erro').hidden = false; }
    return;
  }
  if (vez !== pedidoNumeros) return;
  $('#numeros-erro').hidden = true;
  const texto = JSON.stringify(n);
  if (numeros.ultimo === texto) return;
  numeros.ultimo = texto;
  const antes = soMes(outroMes(mes, -1));
  const dif = n.valor - n.anterior.valor;
  const aberta = $('#numeros details')?.open ?? false;
  const { chale, camping } = n.tipos;
  $('#numeros').replaceChildren(
    el('div', { className: 'numeros-topo' },
      bloco('Valor das reservas', reais(n.valor), !n.anterior.valor ? `Nada em ${antes} para comparar` : dif === 0 ? `Igual a ${antes}` : `${reais(Math.abs(dif))} a ${dif > 0 ? 'mais' : 'menos'} que em ${antes}`),
      bloco('Reservas', String(n.reservas), `${n.anterior.reservas} em ${antes}${n.canceladas ? `. ${plural(n.canceladas, 'cancelada', 'canceladas')} neste mês` : ''}`),
      bloco('Pessoas', String(n.pessoas), `${n.anterior.pessoas} em ${antes}`),
      bloco('Chegam nos próximos 7 dias', String(n.semana.pessoas), `pessoas, em ${plural(n.semana.reservas, 'reserva', 'reservas')}`)),
    el('div', { className: 'numeros-noites' }, graficoNoites('chale', chale), graficoNoites('camping', camping)),
    el('div', { className: 'numeros-noites' },
      comparar('Chalé e camping', [{ nome: 'Chalé', classe: 'chale', ...chale }, { nome: 'Camping', classe: 'camping', ...camping }]),
      comparar('De onde vêm as reservas', n.origens)),
    el('details', { open: aberta }, el('summary', {}, 'Ver noite por noite em tabela'),
      el('table', {}, el('thead', {}, el('tr', {}, ...['Noite', 'Chalés', 'Barracas'].map((x) => el('th', { scope: 'col' }, x)))),
        el('tbody', {}, ...chale.dias.map((x, i) => el('tr', {}, el('th', { scope: 'row' }, `${diaSemana.format(new Date(x.data)).replace('.', '')} ${dataCurta(x.data)}`),
          el('td', {}, `${x.usadas} de ${x.vagas}`), el('td', {}, `${camping.dias[i].usadas} de ${camping.dias[i].vagas}`)))))),
    el('p', { className: 'nota' }, 'Cada reserva paga conta no mês da chegada. "Equipe" é o que foi lançado no balcão ou por telefone. As do Booking entram pelo preço do parque, sem descontar a taxa deles.'));
}
const mudarMes = (n) => { mesVisto = outroMes(mesAtual(), n); if (mesVisto === d.hoje.slice(0, 7)) mesVisto = null; numeros(); };

/* ---------- Ajustes ---------- */
function ajustes() {
  const c = (nome, rotulo, valor, tipo = 'text') => campo(rotulo, input(nome, String(valor), { type: tipo, required: true }));
  const preco = (x) => (x / 100).toFixed(2).replace('.', ',');
  for (const f of $$('#config fieldset')) {
    const t = d.config.tipos[f.dataset.tipo];
    const cobranca = el('select', { name: 'cobranca' }, el('option', { value: 'unidade' }, f.dataset.tipo === 'chale' ? 'por chalé' : 'por barraca'), el('option', { value: 'pessoa' }, 'por pessoa'));
    cobranca.value = t.cobranca;
    const chegadas = c('chegadas', 'Horários de chegada', t.chegadas.join(', '));
    chegadas.classList.add('larga');
    f.replaceChildren($('legend', f), c('capacidade', 'Vagas no total', t.capacidade, 'number'), c('pessoasPorUnidade', 'Pessoas por vaga', t.pessoasPorUnidade, 'number'),
      c('semana', 'Domingo a quinta (R$)', preco(t.semana)), c('fimDeSemana', 'Sexta e sábado (R$)', preco(t.fimDeSemana)), campo('Cobrar a noite', cobranca, true), chegadas);
  }
  $('#config').cancelamento.value = d.config.cancelamento;
  $('#config').exemplo.checked = d.config.exemplo;
}
function pessoas() {
  $('#pessoas').replaceChildren(...d.equipe.map((p) => {
    const b = el('button', { type: 'button', className: 'texto' }, 'Remover');
    b.onclick = () => {
      if (!b.dataset.certeza) { b.dataset.certeza = '1'; b.textContent = 'Toque de novo para remover'; setTimeout(() => { delete b.dataset.certeza; b.textContent = 'Remover'; }, 4000); return; }
      acao('equipe-remover', { id: p.id }, `${p.nome} não tem mais acesso.`);
    };
    return el('li', {}, el('span', {}, `${p.nome}, login ${p.login} (${p.papel === 'gerente' ? 'gerente' : 'recepção'})`), b);
  }));
}

/* ---------- Dados e navegação ---------- */
let ultima = '';
async function carregar({ comAjustes = false } = {}) {
  let novo;
  try {
    novo = await api('/api/painel');
  } catch (e) {
    if (e.status === 401) {
      d = null;
      ultima = '';
      if (janela.open) janela.close();
      $('#entrar').hidden = false;
      for (const n of [...$$('.aba'), $('#abas'), $('#quem'), $('#sem-rede')]) n.hidden = true;
    } else {
      $('#entrar').hidden = true;
      $('#sem-rede').hidden = false;
      $('#sem-rede').textContent = `${d ? 'Sem conexão com o sistema. A lista pode estar desatualizada.' : e.message} Tentando de novo…`;
    }
    return;
  }
  const primeira = !d;
  d = novo;
  $('#sem-rede').hidden = $('#entrar').hidden = true;
  $('#abas').hidden = $('#quem').hidden = false;
  $('#quem span').textContent = d.eu.nome;
  $$('[data-gerente]').forEach((n) => { n.hidden = !gerente(); });
  if (dia && dia <= d.hoje) dia = null;
  // Só redesenha quando algo mudou: não rouba o foco de quem está usando.
  const agora = JSON.stringify(d);
  if (agora !== ultima) { ultima = agora; hoje(); reservas(); ocupacao(); pessoas(); }
  if (primeira || comAjustes) ajustes();
  $$('#bloquear [type=date]').forEach((i) => { i.min = d.hoje; });
  if (primeira) navegar();
  else if (!$('#aba-numeros').hidden) numeros();
}

async function acao(rota, corpo, ok) {
  try { await api(`/api/painel/${rota}`, corpo); recado(ok); } catch (e) { recado(e.message); }
  await carregar();
}

function navegar() {
  if (!d) return;
  const abas = ['hoje', 'reservas', 'ocupacao', ...(gerente() ? ['numeros', 'ajustes'] : [])];
  const qual = abas.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'hoje';
  for (const a of $$('.aba')) a.hidden = a.id !== `aba-${qual}`;
  for (const a of $$('#abas a')) a.hash === `#${qual}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  if (qual === 'numeros') numeros();
}
addEventListener('hashchange', () => { navegar(); scrollTo(0, 0); });

function enviar(form, rota, montar, depois) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const erro = $('.erro', form);
    const b = $('button.botao', form);
    erro.hidden = true;
    b.disabled = true;
    try { await depois(await api(`/api/painel/${rota}`, montar(form))); } catch (x) { erro.textContent = x.message; erro.hidden = false; }
    b.disabled = false;
  });
}
const valores = (f) => Object.fromEntries(new FormData(f));
enviar($('#entrar'), 'entrar', valores, async () => { $('#entrar').reset(); await carregar(); });
enviar($('#bloquear'), 'bloquear', (f) => { const v = valores(f); return { ...v, unidades: Number(v.unidades) }; }, async () => { $('#bloquear').reset(); recado('Vagas bloqueadas.'); await carregar(); });
enviar($('#equipe'), 'equipe', valores, async () => { $('#equipe').reset(); recado('Pessoa adicionada.'); await carregar(); });
enviar($('#config'), 'config', (f) => ({
  cancelamento: f.cancelamento.value, exemplo: f.exemplo.checked,
  tipos: Object.fromEntries($$('fieldset', f).map((x) => {
    const v = (n) => $(`[name=${n}]`, x).value.trim();
    const centavos = (t) => Math.round(Number(t.replace(/\./g, '').replace(',', '.')) * 100);
    return [x.dataset.tipo, { capacidade: Number(v('capacidade')), pessoasPorUnidade: Number(v('pessoasPorUnidade')), semana: centavos(v('semana')),
      fimDeSemana: centavos(v('fimDeSemana')), cobranca: v('cobranca'), chegadas: v('chegadas').split(',').map((h) => h.trim()).filter(Boolean) }];
  })),
}), async () => { recado('Preços e regras salvos.'); await carregar({ comAjustes: true }); });

const mudarDia = (n) => { dia = somarDias(dia ?? d.hoje, n); if (dia <= d.hoje) dia = null; hoje(); };
$('#dia-ant').addEventListener('click', () => mudarDia(-1));
$('#dia-prox').addEventListener('click', () => mudarDia(1));
$('#mes-ant').addEventListener('click', () => mudarMes(-1));
$('#mes-prox').addEventListener('click', () => mudarMes(1));
$('#dia-hoje').addEventListener('click', () => { dia = null; hoje(); });
$('#imprimir').addEventListener('click', () => print());
$('#filtro-dia').addEventListener('input', hoje);
$('#filtro').addEventListener('input', reservas);
$('#nova').addEventListener('click', abrirNova);
$('#sair').addEventListener('click', async () => { await api('/api/painel/sair', {}).catch(() => {}); location.reload(); });

// Várias telas abertas ao mesmo tempo ficam iguais em até 20 segundos.
setInterval(() => { if (d && !document.hidden) carregar(); }, 20000);
document.addEventListener('visibilitychange', () => { if (d && !document.hidden) carregar(); });
carregar();
