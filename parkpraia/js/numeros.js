// Números do mês para o gerente. Conta pura, sem banco: a demonstração publicada usa este mesmo arquivo.
const somar = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
export const mesValido = (m) => /^20\d\d-(0[1-9]|1[0-2])$/.test(m ?? '');
export const somarMes = (m, n) => { const x = new Date(`${m}-01`); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 7); };
const origem = (r) => (r.origem !== 'painel' ? 'Site' : r.forma === 'Booking' ? 'Booking' : 'Equipe');
const total = (rs) => ({ valor: rs.reduce((s, r) => s + r.total, 0), reservas: rs.length, pessoas: rs.reduce((s, r) => s + (r.presentes ?? r.pessoas), 0) });

export function numerosDoMes({ mes, hoje, config, reservas, bloqueios }) {
  const inicio = `${mes}-01`;
  const fim = `${somarMes(mes, 1)}-01`;
  const pagas = reservas.filter((r) => r.status === 'paga');
  // Cada reserva conta uma vez, no mês da chegada.
  const doMes = pagas.filter((r) => r.chegada.startsWith(mes));

  const tipos = Object.fromEntries(Object.entries(config.tipos).map(([tipo, t]) => {
    // Mesma regra das vagas: quem saiu antes libera as noites.
    const ocupa = reservas.filter((r) => r.tipo === tipo && ['paga', 'revisar'].includes(r.status)).map((r) => ({ a: r.chegada, b: r.saida_real ?? r.saida, u: r.unidades }));
    const fora = bloqueios.filter((b) => b.tipo === tipo).map((b) => ({ a: b.inicio, b: somar(b.fim, 1), u: b.unidades }));
    const soma = (xs, d) => xs.reduce((s, x) => s + (x.a <= d && d < x.b ? x.u : 0), 0);
    const dias = [];
    for (let d = inicio; d < fim; d = somar(d, 1)) dias.push({ data: d, usadas: soma(ocupa, d), vagas: Math.max(0, t.capacidade - soma(fora, d)) });
    const usadas = dias.reduce((s, d) => s + d.usadas, 0);
    const vagas = dias.reduce((s, d) => s + d.vagas, 0);
    return [tipo, { ...total(doMes.filter((r) => r.tipo === tipo)), dias, usadas, vagas, taxa: vagas ? Math.min(1, usadas / vagas) : 0 }];
  }));

  const semana = pagas.filter((r) => !r.checkin_em && r.chegada >= hoje && r.chegada < somar(hoje, 7));
  return {
    mes, ...total(doMes), tipos,
    canceladas: reservas.filter((r) => r.chegada.startsWith(mes) && ['cancelada', 'estornada'].includes(r.status)).length,
    origens: ['Site', 'Equipe', 'Booking'].map((nome) => ({ nome, ...total(doMes.filter((r) => origem(r) === nome)) })),
    anterior: total(pagas.filter((r) => r.chegada.startsWith(somarMes(mes, -1)))),
    semana: total(semana),
  };
}
