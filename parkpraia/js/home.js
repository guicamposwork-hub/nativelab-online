import { $, $$, api, reais, dataCurta, mesCurto, somarDias, plural, el, avisoExemplo } from './comum.js';

const abertura = $('.abertura');
const busca = $('.busca');
const trocarHora = () => { abertura.dataset.hora = busca.tipo.value === 'camping' ? 'noite' : 'dia'; };
busca.addEventListener('change', (e) => {
  if (e.target.name === 'tipo') trocarHora();
  if (e.target.name === 'chegada' && busca.chegada.value) {
    busca.saida.min = somarDias(busca.chegada.value, 1);
    if (!busca.saida.value || busca.saida.value <= busca.chegada.value) busca.saida.value = busca.saida.min;
  }
});
trocarHora(); // o navegador pode devolver "Camping" marcado ao voltar

// Pausa as ondas e a boia fora da tela.
const olho = new IntersectionObserver((xs) => xs.forEach((x) =>
  $$('.ondas, .boia', x.target).forEach((n) => { n.style.animationPlayState = x.isIntersecting ? 'running' : 'paused'; })));
$$('.abertura, .piscina').forEach((s) => olho.observe(s));

const base = ['Protetor solar', 'Óculos de sol', 'Chinelo', 'Toalha', 'Roupa leve', 'Troca de roupa', 'Garrafa de água', 'Lanche'];
const listas = { chale: base, camping: ['Barraca', 'Colchonete', 'Lanterna', 'Agasalho', ...base] };
const marcados = new Set();
function montarMala() {
  const qual = $('input[name=mala]:checked').value;
  $('#mala').replaceChildren(...listas[qual].map((item) => el('li', {}, el('label', {},
    el('input', { type: 'checkbox', checked: marcados.has(item), onchange: (e) => marcados[e.target.checked ? 'add' : 'delete'](item) }), item))));
}
$$('input[name=mala]').forEach((r) => r.addEventListener('change', montarMala));
montarMala();

function proximasSextas(hoje, n) {
  const falta = (5 - new Date(hoje).getUTCDay() + 7) % 7;
  return Array.from({ length: n }, (_, i) => somarDias(hoje, falta + i * 7));
}

try {
  const c = await api('/api/config');
  avisoExemplo(c);
  busca.chegada.min = c.hoje;
  busca.saida.min = somarDias(c.hoje, 1);
  $$('[data-retencao]').forEach((n) => { n.textContent = c.retencaoMin; });
  $$('[data-whatsapp]').forEach((n) => { n.href = c.whatsapp; });
  $('[data-cancelamento]').textContent = c.cancelamento;
  $('[data-horarios]').textContent = ['chale', 'camping'].map((k) => {
    const t = c.tipos[k];
    return `${t.nome}: chegada das ${t.chegadas[0]} às ${t.chegadas.at(-1)}, saída até ${t.saida}.`;
  }).join(' ');
  for (const dl of $$('dl[data-tipo]')) {
    const t = c.tipos[dl.dataset.tipo];
    const linhas = [
      [t.cobranca === 'pessoa' ? 'Por pessoa, por noite' : 'Por noite', `desde ${reais(Math.min(t.semana, t.fimDeSemana))}`],
      [dl.dataset.tipo === 'chale' ? 'Cada chalé' : 'Cada barraca', `até ${t.pessoasPorUnidade} pessoas`],
      ['Chegada', `desde ${t.chegadas[0]}`],
    ];
    dl.replaceChildren(...linhas.map(([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b))));
  }

  const sextas = proximasSextas(c.hoje, 6);
  const ate = somarDias(sextas.at(-1), 2);
  const [chale, camping] = await Promise.all(['chale', 'camping'].map((t) => api(`/api/vagas?tipo=${t}&de=${sextas[0]}&ate=${ate}`)));
  const livres = (dias, s) => Math.min(...dias.filter((d) => d.data === s || d.data === somarDias(s, 1)).map((d) => d.livres));
  const celula = (tipo, n, s, um, varios) => n
    ? el('a', { href: `/parkpraia/reservar/?tipo=${tipo}&chegada=${s}&saida=${somarDias(s, 2)}` }, el('b', {}, tipo === 'chale' ? 'Chalé' : 'Camping'), plural(n, um, varios))
    : el('span', { className: 'cheio' }, `${tipo === 'chale' ? 'Chalé' : 'Camping'} lotado`);
  $('#fds').replaceChildren(...sextas.map((s) => {
    const dom = somarDias(s, 2);
    const mesmoMes = s.slice(0, 7) === dom.slice(0, 7);
    const rotulo = mesmoMes ? `${+s.slice(8)} a ${+dom.slice(8)} de ${mesCurto(s)}` : `${dataCurta(s)} a ${dataCurta(dom)}`;
    return el('li', {}, el('strong', { className: 'num' }, rotulo),
      celula('chale', livres(chale, s), s, 'chalé livre', 'chalés livres'),
      celula('camping', livres(camping, s), s, 'lugar livre', 'lugares livres'));
  }));
} catch (e) {
  $('#fds').replaceChildren(el('li', { className: 'carregando' }, `Não deu para buscar as vagas. ${e.message}`));
}
