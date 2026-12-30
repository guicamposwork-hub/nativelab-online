// Demonstração do sistema da equipe, sem servidor e com hóspedes inventados.
// Segue as regras de servidor/reservas.js. Tudo fica só nesta aba do navegador e some ao fechar.
import { mesValido, numerosDoMes } from './numeros.js';
import { extras } from './exemplos.js';
const PADRAO = {"exemplo":true,"retencaoMin":30,"antecedenciaDias":365,"maxNoites":30,"whatsapp":"https://wa.me/message/LL4OHRKIOILDN1","cancelamento":"Cancele em até 7 dias depois de reservar, antes da chegada, e receba todo o valor de volta.","tipos":{"chale":{"nome":"Chalé","capacidade":10,"pessoasPorUnidade":3,"maxUnidades":3,"cobranca":"unidade","semana":23700,"fimDeSemana":28000,"chegadas":["14:00","15:00","16:00","17:00","18:00"],"saida":"12:00"},"camping":{"nome":"Camping","capacidade":300,"pessoasPorUnidade":4,"maxUnidades":10,"cobranca":"pessoa","semana":4000,"fimDeSemana":5000,"chegadas":["09:00","11:00","13:00","15:00","17:00"],"saida":"12:00"}}};
const CHAVE = 'park-praia-demo-equipe';
const PERFIS = { gerente: { nome: 'Gerente', papel: 'gerente' }, recepcao: { nome: 'Recepção', papel: 'recepcao' } };
const SO_GERENTE = ['config', 'cancelar', 'bloquear', 'desbloquear', 'aprovar', 'equipe', 'equipe-remover', 'numeros'];
const hojeBR = (ms = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(ms);
const somar = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const dataBR = (d) => d.split('-').reverse().slice(0, 2).join('/');
const falha = (mensagem, status = 400) => Object.assign(new Error(mensagem), { status });
const novoCodigo = () => 'PP-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

let e;
function abrir() {
  if (!e) { try { e = JSON.parse(sessionStorage.getItem(CHAVE)); } catch { /* começa do zero */ } }
  if (e?.dia !== hojeBR()) e = inicial(e?.login);
  return e;
}
const salvar = () => { try { sessionStorage.setItem(CHAVE, JSON.stringify(e)); } catch { /* segue só na memória */ } };

function inicial(login) {
  const hoje = hojeBR();
  e = { dia: hoje, login, config: structuredClone(PADRAO), reservas: [], bloqueios: [], historico: [], proximo: 10,
    equipe: [{ id: 1, nome: 'Recepção', login: 'recepcao', papel: 'recepcao' }] };
  const lista = [
    ['Ana', 'chale', -2, 0, '14:00', 1, 3, '', '2'], ['Bruno', 'chale', -1, 0, '15:00', 1, 2, '', '5'],
    ['Carla', 'camping', -2, 0, '11:00', 2, 6, '', 'Perto da lagoa'], ['Diego', 'chale', -1, 2, '14:00', 2, 5, 'Trouxe um cachorro pequeno.', '7, 8'],
    ['Elisa', 'camping', -1, 1, '09:00', 1, 4, '', 'Carro prata'], ['Fábio', 'camping', 0, 2, '09:00', 1, 2, ''],
    ['Gabi', 'camping', 0, 3, '11:00', 3, 10, 'Grupo de amigos. Querem ficar juntos.'], ['Hugo', 'chale', 0, 1, '14:00', 1, 2, ''],
    ['Inês', 'chale', 0, 3, '16:00', 1, 3, 'Avisou que pode atrasar.'], ['João', 'chale', 0, 2, '18:00', 1, 2, ''],
    ['Karina', 'chale', 1, 3, '14:00', 1, 3, ''], ['Lucas', 'camping', 1, 2, '13:00', 1, 3, ''],
    ['Marta', 'chale', 5, 7, '15:00', 2, 6, ''], ['Nuno', 'camping', 3, 5, '15:00', 1, 2, ''],
  ];
  lista.forEach(([nome, tipo, de, ate, hora, unidades, pessoas, obs, lugar], i) => {
    const quando = Date.now() + (Math.min(0, de) - 3) * 86400000;
    const r = { codigo: novoCodigo(), tipo, chegada: somar(hoje, de), saida: somar(hoje, ate), hora, unidades, pessoas, nome: `${nome} Exemplo`,
      telefone: `319000000${String(i).padStart(2, '0')}`, status: nome === 'Nuno' ? 'revisar' : 'paga', origem: 'painel', forma: 'Pix', obs,
      lugar: lugar ?? '', presentes: null, checkin_em: null, checkout_em: null, saida_real: null };
    r.total = conta(r).total;
    e.reservas.push(r);
    e.historico.push({ codigo: r.codigo, quando, quem: 'Recepção', texto: 'Criou a reserva' });
    if (lugar) {
      r.checkin_em = Date.now() + de * 86400000;
      r.presentes = pessoas;
      e.historico.push({ codigo: r.codigo, quando: r.checkin_em, quem: 'Recepção', texto: `Fez o check-in${tipo === 'chale' ? `: chalé ${lugar}` : ''}` });
    }
  });
  for (const x of extras(hoje)) {
    const passou = x.de < 0;
    const r = { codigo: novoCodigo(), tipo: x.tipo, chegada: somar(hoje, x.de), saida: somar(hoje, x.ate), hora: '15:00', unidades: x.unidades, pessoas: x.pessoas, nome: x.nome,
      telefone: '31900000099', status: 'paga', origem: x.origem, forma: x.forma, obs: '', lugar: passou ? '1' : '', presentes: passou ? x.pessoas : null,
      checkin_em: passou ? Date.now() + x.de * 86400000 : null, checkout_em: passou ? Date.now() + x.ate * 86400000 : null, saida_real: null };
    r.total = conta(r).total;
    e.reservas.push(r);
  }
  return e;
}

function vagas(tipo, de, ate, exceto) {
  const t = e.config.tipos[tipo];
  const ocupacao = [
    ...e.reservas.filter((r) => r.tipo === tipo && r.codigo !== exceto && ['paga', 'revisar'].includes(r.status)).map((r) => ({ a: r.chegada, b: r.saida_real ?? r.saida, u: r.unidades })),
    ...e.bloqueios.filter((b) => b.tipo === tipo).map((b) => ({ a: b.inicio, b: somar(b.fim, 1), u: b.unidades })),
  ];
  const dias = [];
  for (let d = de; d < ate; d = somar(d, 1)) {
    const usado = ocupacao.reduce((s, o) => s + (o.a <= d && d < o.b ? o.u : 0), 0);
    dias.push({ data: d, livres: Math.max(0, t.capacidade - usado), preco: [5, 6].includes(new Date(d).getUTCDay()) ? t.fimDeSemana : t.semana });
  }
  return dias;
}
function conta({ tipo, chegada, saida, unidades, pessoas }, exceto) {
  const t = e.config.tipos[tipo];
  if (!chegada || !saida || saida <= chegada) throw falha('A saída precisa ser depois da chegada.');
  if ((Date.parse(saida) - Date.parse(chegada)) / 86400000 > e.config.maxNoites) throw falha(`O limite é de ${e.config.maxNoites} noites por reserva.`);
  if (pessoas < unidades || pessoas > unidades * t.pessoasPorUnidade) throw falha(`Cabem até ${t.pessoasPorUnidade} pessoas por ${tipo === 'chale' ? 'chalé' : 'barraca'}.`);
  const dias = vagas(tipo, chegada, saida, exceto);
  return { total: dias.reduce((s, d) => s + d.preco, 0) * (t.cobranca === 'pessoa' ? pessoas : unidades), livres: Math.min(...dias.map((d) => d.livres)) };
}
const chalesOcupados = () => new Set(e.reservas.filter((r) => r.tipo === 'chale' && r.checkin_em && !r.checkout_em).flatMap((r) => r.lugar.split(', ').map(Number)));

const acoes = {
  reserva(p, anotar) {
    const nome = p.nome.trim();
    const telefone = p.telefone.replace(/\D/g, '');
    if (nome.length < 3) throw falha('Escreva seu nome completo.');
    if (!/^\d{10,13}$/.test(telefone)) throw falha('Escreva o WhatsApp com DDD.');
    if (p.chegada < hojeBR()) throw falha('Essa data já passou. Escolha outra chegada.');
    if (p.chegada > somar(hojeBR(), e.config.antecedenciaDias)) throw falha('Essa data ainda não está aberta para reserva.');
    const { total, livres } = conta(p);
    if (livres < p.unidades) throw falha(livres ? `Restam só ${livres} vagas nessas datas.` : 'Essas datas acabaram de lotar. Escolha outras.', 409);
    const codigo = novoCodigo();
    e.reservas.push({ ...p, codigo, nome, telefone, total, status: 'paga', origem: 'painel', obs: '', lugar: '', presentes: null, checkin_em: null, checkout_em: null, saida_real: null });
    anotar(codigo, 'Criou a reserva');
    return { codigo };
  },
  checkin({ codigo, pessoas, lugar }, anotar) {
    const r = achar(codigo);
    if (r.checkin_em) throw falha('O check-in desta reserva já foi feito.', 409);
    if (r.status !== 'paga') throw falha('Esta reserva não está liberada. Fale com o gerente.', 409);
    if (hojeBR() < r.chegada) throw falha(`A chegada desta reserva é em ${dataBR(r.chegada)}. Mude a data antes do check-in.`, 409);
    if (hojeBR() >= r.saida) throw falha('O período desta reserva já terminou.', 409);
    let onde = lugar;
    if (r.tipo === 'chale') {
      if (lugar.length !== r.unidades) throw falha(r.unidades === 1 ? 'Escolha o chalé.' : `Escolha ${r.unidades} chalés.`);
      const ocupado = lugar.find((n) => chalesOcupados().has(n));
      if (ocupado) throw falha(`O chalé ${ocupado} está ocupado. Escolha outro.`, 409);
      onde = lugar.join(', ');
    }
    Object.assign(r, { checkin_em: Date.now(), presentes: pessoas, lugar: onde.trim() });
    anotar(codigo, `Fez o check-in${r.tipo === 'chale' ? `: chalé ${onde}` : ''}`);
  },
  checkout({ codigo }, anotar) {
    const r = achar(codigo);
    if (!r.checkin_em) throw falha('Esta reserva ainda não fez check-in.', 409);
    if (r.checkout_em) throw falha('O check-out desta reserva já foi feito.', 409);
    const cedo = hojeBR() < r.saida;
    Object.assign(r, { checkout_em: Date.now(), saida_real: cedo ? hojeBR() : null });
    anotar(codigo, cedo ? 'Fez o check-out antes da data' : 'Fez o check-out');
  },
  desfazer({ codigo }, anotar) {
    const r = achar(codigo);
    if (r.checkout_em) {
      if (r.saida_real && Math.min(...vagas(r.tipo, r.saida_real, r.saida, codigo).map((d) => d.livres)) < r.unidades) throw falha('Não dá para desfazer: as noites liberadas já foram reservadas.', 409);
      const ocupados = chalesOcupados();
      if (r.tipo === 'chale' && r.lugar.split(', ').some((n) => ocupados.has(Number(n)))) throw falha('Não dá para desfazer: já tem outra pessoa neste chalé.', 409);
      Object.assign(r, { checkout_em: null, saida_real: null });
      anotar(codigo, 'Desfez o check-out');
    } else if (r.checkin_em) {
      Object.assign(r, { checkin_em: null, presentes: null, lugar: '' });
      anotar(codigo, 'Desfez o check-in');
    } else throw falha('Não há nada para desfazer.', 409);
  },
  remarcar({ codigo, chegada, saida }, anotar) {
    const r = achar(codigo);
    if (r.checkout_em || r.status !== 'paga') throw falha('Esta reserva não pode mudar de data.', 409);
    if (r.checkin_em && saida < hojeBR()) throw falha('A nova saída já passou. Escolha outra data.');
    if (!r.checkin_em && chegada < hojeBR()) throw falha('Essa data já passou. Escolha outra chegada.');
    const o = conta({ ...r, chegada, saida }, codigo);
    if (o.livres < r.unidades) throw falha('Não há vaga nessas datas. Escolha outras.', 409);
    anotar(codigo, `Mudou de ${dataBR(r.chegada)} a ${dataBR(r.saida)} para ${dataBR(chegada)} a ${dataBR(saida)}`);
    Object.assign(r, { chegada, saida });
    return { diferenca: o.total - r.total };
  },
  observar({ codigo, obs }, anotar) { achar(codigo).obs = obs.trim(); anotar(codigo, 'Editou a observação'); },
  aprovar({ codigo }, anotar) { achar(codigo).status = 'paga'; anotar(codigo, 'Conferiu e liberou o pagamento'); },
  cancelar({ codigo }, anotar) {
    const r = achar(codigo);
    if (r.checkin_em) throw falha('Essa reserva não pode ser cancelada.', 409);
    r.status = 'cancelada';
    anotar(codigo, 'Cancelou a reserva');
  },
  bloquear({ tipo, inicio, fim, unidades, motivo }) {
    if (!inicio || !fim || fim < inicio) throw falha('Confira as datas do bloqueio.');
    e.bloqueios.push({ id: e.proximo++, tipo, inicio, fim, unidades, motivo: motivo.trim() || 'Sem motivo informado' });
  },
  desbloquear({ id }) { e.bloqueios = e.bloqueios.filter((b) => b.id !== id); },
  config(nova) {
    for (const t of Object.values(nova.tipos)) {
      if (![t.capacidade, t.pessoasPorUnidade].every(Number.isInteger) || t.pessoasPorUnidade < 1 || t.capacidade < 0) throw falha('Informe a capacidade em número inteiro.');
      if (!(t.semana >= 100 && t.fimDeSemana >= 100)) throw falha('Informe as diárias em reais, a partir de R$ 1,00.');
      if (!t.chegadas.length || !t.chegadas.every((h) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h))) throw falha('Escreva os horários como 14:00, separados por vírgula.');
    }
    for (const k of Object.keys(nova.tipos)) Object.assign(e.config.tipos[k], nova.tipos[k]);
    Object.assign(e.config, { cancelamento: nova.cancelamento, exemplo: nova.exemplo });
  },
  equipe({ nome, login, papel }) {
    login = login.trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,30}$/.test(login)) throw falha('O login precisa ter de 3 a 30 letras ou números, sem espaço.');
    if (login === 'gerente' || e.equipe.some((p) => p.login === login)) throw falha('Esse login já existe.', 409);
    e.equipe.push({ id: e.proximo++, nome: nome.trim(), login, papel });
  },
  'equipe-remover'({ id }) { e.equipe = e.equipe.filter((p) => p.id !== id); },
};
function achar(codigo) {
  const r = e.reservas.find((x) => x.codigo === codigo);
  if (!r) throw falha('Reserva não encontrada.', 404);
  return r;
}

export async function api(caminho, corpo) {
  abrir();
  const url = new URL(caminho, location.origin);
  const q = url.searchParams;
  if (url.pathname === '/api/vagas') return vagas(q.get('tipo'), q.get('de'), q.get('ate'));
  const rota = url.pathname.replace(/^\/api\/painel\/?/, '');
  if (rota === 'entrar') { e.login = PERFIS[corpo.login] ? corpo.login : 'gerente'; salvar(); return { ok: true }; }
  if (rota === 'sair') { delete e.login; salvar(); return { ok: true }; }
  const eu = PERFIS[e.login];
  if (!eu) throw falha('Escolha como quer entrar.', 401);
  if (rota === 'historico') return e.historico.filter((h) => h.codigo === q.get('c')).reverse();
  const hoje = hojeBR();
  if (rota === 'numeros') {
    if (eu.papel !== 'gerente') throw falha('Só o gerente pode fazer isso.', 403);
    if (!mesValido(q.get('mes'))) throw falha('Mês inválido.');
    return numerosDoMes({ mes: q.get('mes'), hoje, config: e.config, reservas: e.reservas, bloqueios: e.bloqueios });
  }
  if (!rota) {
    const ate = somar(hoje, 28);
    salvar();
    return structuredClone({ hoje, eu, config: e.config, bloqueios: e.bloqueios, equipe: eu.papel === 'gerente' ? e.equipe : [],
      reservas: e.reservas.filter((r) => r.saida >= hoje || r.status === 'revisar' || (r.checkin_em && !r.checkout_em)).sort((a, b) => a.chegada.localeCompare(b.chegada) || a.hora.localeCompare(b.hora)),
      ocupacao: { chale: vagas('chale', hoje, ate), camping: vagas('camping', hoje, ate) } });
  }
  if (!acoes[rota]) throw falha('Não faz parte da demonstração.', 404);
  if (SO_GERENTE.includes(rota) && eu.papel !== 'gerente') throw falha('Só o gerente pode fazer isso.', 403);
  const resposta = acoes[rota](structuredClone(corpo), (codigo, texto) => e.historico.push({ codigo, quando: Date.now(), quem: eu.nome, texto }));
  salvar();
  return resposta ?? { ok: true };
}
