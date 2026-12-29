import { $, $$, api, reais, dataLonga, noites, plural, el } from './comum.js';

const alvo = $('#situacao');
const q = location.search;
let timer;
let relogio;

const textos = {
  paga: ['Reserva confirmada.', 'Guarde este código e mostre na entrada.'],
  expirada: ['O prazo para pagar acabou.', 'A vaga voltou para o calendário e nada foi cobrado. Se você pagou agora há pouco, espere um minuto e atualize a página.'],
  cancelada: ['Reserva cancelada.', 'Se tiver dúvida sobre o reembolso, fale com a gente no WhatsApp.'],
  estornada: ['Valor devolvido.', 'O reembolso foi feito pelo Mercado Pago. O prazo para aparecer depende do seu banco.'],
  revisar: ['Recebemos o pagamento.', 'O valor veio diferente do combinado. Fale com a gente no WhatsApp para confirmar.'],
  pago_sem_vaga: ['Seu pagamento chegou depois do prazo.', 'As vagas dessas datas acabaram. Fale com a gente no WhatsApp para trocar a data ou receber o dinheiro de volta.'],
};

function bilhete(r) {
  const linhas = [
    ['Onde', `${r.tipo === 'chale' ? plural(r.unidades, 'chalé', 'chalés') : `${plural(r.unidades, 'barraca', 'barracas')} no camping`}`],
    ['Pessoas', String(r.pessoas)],
    ['Chegada', `${dataLonga(r.chegada)}, ${r.hora}`],
    ['Saída', `${dataLonga(r.saida)}, até ${r.horaSaida}`],
    ['Noites', String(noites(r.chegada, r.saida))],
    ['Total', reais(r.total)],
  ];
  return el('article', { className: 'bilhete' },
    el('header', {}, el('img', { src: '/parkpraia/img/emblema.svg', alt: '', width: 506, height: 518 }),
      el('div', {}, el('b', {}, r.codigo), el('span', {}, r.nome))),
    el('dl', {}, ...linhas.map(([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b)))),
    el('p', {}, r.cancelamento));
}

async function mostrar() {
  clearTimeout(timer);
  clearInterval(relogio);
  let r;
  try {
    r = await api(`/api/reserva${q}`);
  } catch (e) {
    alvo.replaceChildren(el('h1', {}, 'Não achamos essa reserva.'), el('p', {}, e.message), el('p', {}, el('a', { className: 'botao', href: '/parkpraia/reservar/' }, 'Fazer uma reserva')));
    return;
  }
  $$('[data-whatsapp]').forEach((n) => { n.href = r.whatsapp; });
  const acoes = el('div', { className: 'acoes' });
  if (r.status === 'pendente') {
    const fim = Date.now() + (r.expira - r.agora);
    const resta = el('strong', { className: 'num' });
    const tique = () => {
      const s = Math.max(0, Math.round((fim - Date.now()) / 1000));
      resta.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      if (!s) mostrar();
    };
    tique();
    relogio = setInterval(tique, 1000);
    if (r.simulado) {
      const b = el('button', { className: 'botao', type: 'button' }, 'Simular pagamento');
      b.onclick = async () => { b.disabled = true; await api(`/api/simular-pagamento${q}`, {}).catch(() => {}); mostrar(); };
      acoes.append(b);
    } else {
      if (r.link_pagamento) acoes.append(el('a', { className: 'botao', href: r.link_pagamento }, 'Pagar agora'));
      timer = setTimeout(mostrar, 6000);
    }
    alvo.replaceChildren(el('h1', {}, 'Falta só o pagamento.'),
      el('p', { 'aria-live': 'off' }, 'Sua vaga está guardada por mais ', resta, '.', r.simulado ? ' Este é um teste: nada é cobrado.' : ' Já pagou? Esta página muda sozinha quando o pagamento for aprovado.'),
      acoes, bilhete(r));
    return;
  }
  const [titulo, texto] = textos[r.status];
  if (r.status === 'paga') {
    acoes.append(el('button', { className: 'botao', type: 'button', onclick: () => print() }, 'Salvar ou imprimir'),
      el('a', { className: 'botao claro', href: '/parkpraia/#como-chegar' }, 'Ver como chegar'));
  } else if (r.status === 'expirada') acoes.append(el('a', { className: 'botao', href: '/parkpraia/reservar/' }, 'Escolher datas de novo'));
  else acoes.append(el('a', { className: 'botao', href: r.whatsapp }, 'Chamar no WhatsApp'));
  alvo.replaceChildren(el('h1', {}, titulo), el('p', {}, texto), bilhete(r), acoes);
}
mostrar();
