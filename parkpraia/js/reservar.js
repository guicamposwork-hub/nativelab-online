import { $, $$, api, reais, dataLonga, nomeMes, somarDias, noites, plural, el, avisoExemplo } from './comum.js';

const form = $('#form');
const estado = { chegada: null, saida: null, mes: null, foco: null };
const cacheVagas = { chale: new Map(), camping: new Map() };
let c;
let enviando = false;

const tipo = () => c.tipos[form.tipo.value];
const ehChale = () => form.tipo.value === 'chale';
const vaga = (d) => cacheVagas[form.tipo.value].get(d);
const cabe = (d) => (vaga(d)?.livres ?? 0) >= Number(form.unidades.value || 1);
const mesDe = (d) => d.slice(0, 7);
const somarMes = (m, n) => { const x = new Date(`${m}-01`); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 7); };
const livreAte = (a, b) => { for (let d = a; d < b; d = somarDias(d, 1)) if (!cabe(d)) return false; return true; };

async function carregarVagas() {
  const t = form.tipo.value;
  const de = `${estado.mes}-01`;
  const ate = `${somarMes(estado.mes, 3)}-01`;
  for (const d of await api(`/api/vagas?tipo=${t}&de=${de}&ate=${ate}`)) cacheVagas[t].set(d.data, d);
}

const ultimoDia = () => somarDias(c.hoje, c.antecedenciaDias);
function podeEscolher(d) {
  if (d < c.hoje) return false;
  const { chegada, saida } = estado;
  // Com a chegada escolhida, o dia da saída não precisa ter vaga: ninguém dorme nele.
  if (chegada && !saida && d > chegada && noites(chegada, d) <= c.maxNoites && livreAte(chegada, d)) return true;
  return d <= ultimoDia() && cabe(d);
}

function escolher(d) {
  if (!podeEscolher(d)) return;
  const { chegada, saida } = estado;
  if (chegada && !saida && d > chegada && livreAte(chegada, d) && noites(chegada, d) <= c.maxNoites) estado.saida = d;
  else Object.assign(estado, { chegada: d, saida: null });
  estado.foco = d;
  erro('datas');
  desenhar();
  $(`.dia[data-d="${d}"]`)?.focus();
}

function desenharMes(m) {
  const primeiro = `${m}-01`;
  const total = noites(primeiro, `${somarMes(m, 1)}-01`);
  const vazios = new Date(primeiro).getUTCDay();
  const grade = el('div', { className: 'dias' });
  for (let i = 0; i < vazios; i++) grade.append(el('span'));
  for (let i = 0; i < total; i++) {
    const d = somarDias(primeiro, i);
    const ok = podeEscolher(d);
    const v = vaga(d);
    const { chegada, saida } = estado;
    const cheio = d >= c.hoje && v && !cabe(d);
    const classes = ['dia'];
    if (cheio && !ok) classes.push('lotado');
    if (d === chegada) classes.push('ponta', saida ? 'inicio' : 'so');
    if (d === saida) classes.push('ponta', 'fim');
    if (saida && d > chegada && d < saida) classes.push('meio');
    const marca = d === chegada ? ', chegada' : d === saida ? ', saída' : '';
    const b = el('button', { type: 'button', className: classes.join(' '), tabIndex: d === estado.foco ? 0 : -1,
      'aria-label': `${dataLonga(d)}${marca}${cheio ? ', lotado' : ok && v ? `, ${reais(v.preco)}` : ', indisponível'}`,
      'aria-disabled': String(!ok), 'aria-pressed': String(d === chegada || d === saida) }, String(i + 1));
    b.dataset.d = d;
    if (v && cabe(d) && d >= c.hoje) b.append(el('small', {}, String(Math.round(v.preco / 100))));
    grade.append(b);
  }
  return el('div', { className: 'mes' }, el('h3', {}, nomeMes(primeiro)),
    el('div', { className: 'semana', 'aria-hidden': 'true' }, ...['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map((x) => el('span', {}, x))), grade);
}

function calcular() {
  const { chegada, saida } = estado;
  if (!chegada || !saida) return null;
  const fator = tipo().cobranca === 'pessoa' ? Number(form.pessoas.value) : Number(form.unidades.value);
  let soma = 0;
  for (let d = chegada; d < saida; d = somarDias(d, 1)) soma += (vaga(d)?.preco ?? NaN) * fator;
  return soma;
}

function desenhar() {
  const meses = [estado.mes, somarMes(estado.mes, 1)];
  if (!estado.foco || !meses.includes(mesDe(estado.foco)))
    estado.foco = estado.mes === mesDe(c.hoje) ? c.hoje : `${estado.mes}-01`;
  $('#calendario').replaceChildren(...meses.map(desenharMes));
  $('#mes-ant').disabled = estado.mes <= mesDe(c.hoje);
  $('#mes-prox').disabled = estado.mes >= mesDe(ultimoDia());
  const { chegada, saida } = estado;
  $('#dica').textContent = !chegada
    ? `Toque no dia da chegada. O número embaixo é o preço em reais por noite${tipo().cobranca === 'pessoa' ? ', por pessoa' : ''}.`
    : !saida ? `Chegada: ${dataLonga(chegada)}. Agora toque no dia da saída.`
      : `${plural(noites(chegada, saida), 'noite', 'noites')}: de ${dataLonga(chegada)} a ${dataLonga(saida)}.`;
  const hora = $('input[name=hora]:checked')?.value;
  const n = Number(form.unidades.value);
  const linhas = [
    ['Onde', ehChale() ? plural(n, 'chalé', 'chalés') : `${plural(n, 'barraca', 'barracas')} no camping`],
    ['Pessoas', form.pessoas.value],
    ['Chegada', chegada ? `${dataLonga(chegada)}${hora ? `, ${hora}` : ''}` : 'escolha'],
    ['Saída', saida ? `${dataLonga(saida)}, até ${tipo().saida}` : 'escolha'],
  ];
  $('#resumo').replaceChildren(...linhas.map(([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b))));
  const total = calcular();
  $('#total').textContent = total ? reais(total) : 'Escolha as datas';
  $('#total').classList.toggle('valor', Boolean(total));
}

function opcoes(select, de, ate, valor) {
  select.replaceChildren(...Array.from({ length: ate - de + 1 }, (_, i) => el('option', {}, String(de + i))));
  select.value = String(Math.min(ate, Math.max(de, valor)));
}

function ajustarPessoas(desejado = Number(form.pessoas.value) || 2) {
  const n = Number(form.unidades.value);
  opcoes(form.pessoas, n, n * tipo().pessoasPorUnidade, desejado);
  $('#limite').textContent = `Até ${tipo().pessoasPorUnidade} pessoas por ${ehChale() ? 'chalé' : 'barraca'}.`;
}

function ajustarTipo(pessoas) {
  const t = tipo();
  const quer = pessoas ?? (Number(form.pessoas.value) || 2);
  $('#rot-unidades').textContent = ehChale() ? 'Chalés' : 'Barracas';
  opcoes(form.unidades, 1, t.maxUnidades, Math.ceil(quer / t.pessoasPorUnidade));
  ajustarPessoas(quer);
  $('#horas').replaceChildren(el('legend', { className: 'so-leitor' }, 'Horário'),
    ...t.chegadas.map((h) => el('label', {}, el('input', { type: 'radio', name: 'hora', value: h }), h)));
}

// Se a escolha atual deixou de caber, limpa e explica.
function conferirDatas() {
  const { chegada, saida } = estado;
  if (chegada && !livreAte(chegada, saida ?? somarDias(chegada, 1))) {
    Object.assign(estado, { chegada: null, saida: null });
    erro('datas', 'Não há vaga suficiente nessas datas. Escolha outras.');
  }
}

function erro(campo, texto) {
  const p = $(`#erro-${campo}`) ?? $('#erro-geral');
  p.textContent = texto ?? '';
  p.hidden = !texto;
  const input = form.elements[campo];
  if (input instanceof HTMLInputElement) texto ? input.setAttribute('aria-invalid', 'true') : input.removeAttribute('aria-invalid');
}

async function trocarMes(n) {
  estado.mes = somarMes(estado.mes, n);
  await atualizar();
}
async function atualizar() {
  try { await carregarVagas(); erro('geral'); } catch (e) { erro('geral', e.message); }
  desenhar();
}

function validar() {
  const falhas = [];
  if (!estado.chegada || !estado.saida) falhas.push(['datas', estado.chegada ? 'Falta escolher o dia da saída.' : 'Escolha o dia da chegada e o da saída.']);
  if (!$('input[name=hora]:checked')) falhas.push(['hora', 'Escolha a que horas você chega.']);
  if (form.nome.value.trim().length < 3) falhas.push(['nome', 'Escreva seu nome completo.']);
  if (!/^\d{10,13}$/.test(form.telefone.value.replace(/\D/g, ''))) falhas.push(['telefone', 'Escreva o número com DDD. Exemplo: 31 90000-0000']);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.value.trim())) falhas.push(['email', 'Confira o e-mail. Exemplo: nome@email.com']);
  ['datas', 'hora', 'nome', 'telefone', 'email', 'geral'].forEach((k) => erro(k));
  falhas.forEach(([k, m]) => erro(k, m));
  if (falhas.length) mostrarCampo(falhas[0][0]);
  return !falhas.length;
}
function mostrarCampo(k) {
  const alvo = { datas: $('.dia[tabindex="0"]'), hora: $('input[name=hora]') }[k] ?? form.elements[k];
  if (!alvo?.focus) return;
  alvo.focus({ preventScroll: true });
  (alvo.closest('section') ?? alvo).scrollIntoView({ block: 'start' });
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (enviando || !c || !validar()) return;
  enviando = true;
  const b = $('#pagar');
  b.setAttribute('aria-busy', 'true');
  b.textContent = 'Guardando sua vaga…';
  try {
    const { link } = await api('/api/reservas', {
      tipo: form.tipo.value, chegada: estado.chegada, saida: estado.saida, hora: $('input[name=hora]:checked').value,
      unidades: Number(form.unidades.value), pessoas: Number(form.pessoas.value),
      nome: form.nome.value, telefone: form.telefone.value, email: form.email.value,
    });
    location.assign(link);
    return;
  } catch (x) {
    if (x.status === 409) { Object.assign(estado, { chegada: null, saida: null }); await atualizar(); }
    erro(x.campo ?? 'geral', x.message);
    if (x.campo) mostrarCampo(x.campo);
  }
  enviando = false;
  b.removeAttribute('aria-busy');
  b.textContent = 'Ir para o pagamento';
});
// Voltar do pagamento pelo navegador reabre a página como estava: libera o botão.
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

form.addEventListener('change', async (e) => {
  if (!c) return;
  const n = e.target.name;
  if (n === 'tipo') { ajustarTipo(); erro('hora'); await atualizar(); conferirDatas(); }
  if (n === 'unidades') { ajustarPessoas(); conferirDatas(); }
  if (n === 'hora') erro('hora');
  if (['tipo', 'unidades', 'pessoas', 'hora'].includes(n)) desenhar();
  if (['nome', 'telefone', 'email'].includes(n)) erro(n);
});
$('#calendario').addEventListener('click', (e) => { const b = e.target.closest('.dia'); if (b) escolher(b.dataset.d); });
$('#calendario').addEventListener('keydown', async (e) => {
  const passo = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
  const b = e.target.closest('.dia');
  if (!passo || !b) return;
  e.preventDefault();
  const d = somarDias(b.dataset.d, passo);
  if (d < c.hoje || d > ultimoDia()) return;
  estado.foco = d;
  const umMes = matchMedia('(max-width: 1100px)').matches;
  if (mesDe(d) < estado.mes) await trocarMes(-1);
  else if (mesDe(d) > (umMes ? estado.mes : somarMes(estado.mes, 1))) await trocarMes(1);
  else desenhar();
  $(`.dia[data-d="${d}"]`)?.focus();
});
$('#mes-ant').addEventListener('click', () => trocarMes(-1));
$('#mes-prox').addEventListener('click', () => trocarMes(1));

try {
  const config = await api('/api/config');
  c = config;
  avisoExemplo(c);
  $$('[data-whatsapp]').forEach((n) => { n.href = c.whatsapp; });
  $('#regra').textContent = `${c.cancelamento} A vaga fica guardada por ${c.retencaoMin} minutos enquanto você paga.`;
  for (const k of ['chale', 'camping']) {
    const t = c.tipos[k];
    $(`[data-preco=${k}]`).textContent = `Desde ${reais(Math.min(t.semana, t.fimDeSemana))} por ${t.cobranca === 'pessoa' ? 'pessoa, por noite' : 'noite'}`;
  }
  const q = new URLSearchParams(location.search);
  if (['chale', 'camping'].includes(q.get('tipo'))) form.tipo.value = q.get('tipo');
  const data = (k) => (/^\d{4}-\d{2}-\d{2}$/.test(q.get(k) ?? '') && !Number.isNaN(Date.parse(q.get(k))) ? q.get(k) : null);
  const [a, b] = [data('chegada'), data('saida')];
  const serve = a && b && a >= c.hoje && b > a && a <= ultimoDia() && noites(a, b) <= c.maxNoites;
  estado.mes = mesDe(serve ? a : c.hoje);
  ajustarTipo(Math.max(1, Number(q.get('pessoas')) || 2));
  await atualizar();
  if (serve) { Object.assign(estado, { chegada: a, saida: b, foco: a }); conferirDatas(); desenhar(); }
} catch (e) {
  erro('geral', `Não deu para abrir o calendário. ${e.message}`);
}
