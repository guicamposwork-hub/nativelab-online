// Prévia sem servidor: responde como a API, com ocupação inventada.
// Do formulário, só o nome fica guardado, no navegador de quem visita.
const CONFIG = {"exemplo":true,"retencaoMin":30,"antecedenciaDias":365,"maxNoites":30,"whatsapp":"https://wa.me/message/LL4OHRKIOILDN1","cancelamento":"Cancele em até 7 dias depois de reservar, antes da chegada, e receba todo o valor de volta.","tipos":{"chale":{"nome":"Chalé","capacidade":10,"pessoasPorUnidade":3,"maxUnidades":3,"cobranca":"unidade","semana":23700,"fimDeSemana":28000,"chegadas":["14:00","15:00","16:00","17:00","18:00"],"saida":"12:00"},"camping":{"nome":"Camping","capacidade":300,"pessoasPorUnidade":4,"maxUnidades":10,"cobranca":"pessoa","semana":4000,"fimDeSemana":5000,"chegadas":["09:00","11:00","13:00","15:00","17:00"],"saida":"12:00"}}};
const BASE = '/parkpraia';
const CHAVE = 'park-praia-previa';
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const somar = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const falha = (mensagem, status, campo) => Object.assign(new Error(mensagem), { status, campo });
const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) ?? {}; } catch { return {}; } };
const gravar = (r) => { try { localStorage.setItem(CHAVE, JSON.stringify({ ...ler(), [r.codigo]: r })); } catch { throw falha('Seu navegador bloqueou a prévia. Tente fora da janela anônima.', 0); } };
const valendo = (r) => r.status === 'paga' || (r.status === 'pendente' && r.expira > Date.now());

function vagas(tipo, de, ate) {
  const t = CONFIG.tipos[tipo];
  const minhas = Object.values(ler()).filter((r) => r.tipo === tipo && valendo(r));
  const dias = [];
  for (let d = de; d < ate; d = somar(d, 1)) {
    const semana = new Date(d).getUTCDay();
    const fds = semana === 5 || semana === 6;
    // Mesma ocupação para o fim de semana inteiro; a cada cinco semanas, um lota.
    const n = Math.floor((Date.parse(d) / 86400000 + 3) / 7);
    const parte = fds ? [0.7, 1, 0.4, 0.9, 0.5][n % 5] : 0.1 + ((n + semana) % 3) * 0.1;
    const ocupadas = Math.round(t.capacidade * (tipo === 'camping' ? parte * 0.8 : parte));
    const reservadas = minhas.reduce((s, r) => s + (r.chegada <= d && d < r.saida ? r.unidades : 0), 0);
    dias.push({ data: d, livres: Math.max(0, t.capacidade - ocupadas - reservadas), preco: fds ? t.fimDeSemana : t.semana });
  }
  return dias;
}

export async function api(caminho, corpo) {
  const url = new URL(caminho, location.origin);
  const q = url.searchParams;
  switch (url.pathname) {
    case '/api/config': return { ...structuredClone(CONFIG), hoje: hoje(), simulado: true };
    case '/api/vagas': return vagas(q.get('tipo'), q.get('de'), q.get('ate'));
    case '/api/reservas': {
      const { tipo, chegada, saida, hora, unidades, pessoas, nome } = corpo;
      const dias = vagas(tipo, chegada, saida);
      if (Math.min(...dias.map((d) => d.livres)) < unidades) throw falha('Essas datas acabaram de lotar. Escolha outras.', 409, 'datas');
      const fator = CONFIG.tipos[tipo].cobranca === 'pessoa' ? pessoas : unidades;
      const codigo = 'PP-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
      gravar({ codigo, tipo, chegada, saida, hora, unidades, pessoas, nome: nome.trim(), status: 'pendente',
        total: dias.reduce((s, d) => s + d.preco * fator, 0), expira: Date.now() + CONFIG.retencaoMin * 60000 });
      return { link: `${BASE}/reserva/?c=${codigo}` };
    }
    case '/api/reserva':
    case '/api/simular-pagamento': {
      const r = ler()[q.get('c')];
      if (!r) throw falha('Nesta prévia, a reserva só abre no navegador em que foi feita.', 404);
      if (r.status === 'pendente' && r.expira <= Date.now()) r.status = 'expirada';
      if (url.pathname === '/api/simular-pagamento') { if (r.status === 'pendente') gravar({ ...r, status: 'paga' }); return { ok: true }; }
      const t = CONFIG.tipos[r.tipo];
      return { ...r, agora: Date.now(), simulado: true, tipoNome: t.nome, horaSaida: t.saida, cancelamento: CONFIG.cancelamento, whatsapp: CONFIG.whatsapp };
    }
  }
  throw falha('Não faz parte da prévia.', 404);
}
