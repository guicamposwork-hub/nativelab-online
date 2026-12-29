export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export { api } from './api.js';

export const reais = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: c % 100 ? 2 : 0 });
const f = (o) => { const x = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', ...o }); return (d) => x.format(new Date(d)); };
export const dataCurta = f({ day: '2-digit', month: '2-digit' });
export const dataLonga = f({ weekday: 'long', day: 'numeric', month: 'long' });
export const nomeMes = f({ month: 'long', year: 'numeric' });
export const mesCurto = (d) => f({ month: 'short' })(d).replace('.', '');
export const somarDias = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
export const noites = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
export const el = (tag, attrs = {}, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== false && v != null) k in e && k !== 'list' ? (e[k] = v) : e.setAttribute(k, v);
  e.append(...filhos);
  return e;
};
export const avisoExemplo = (c) => { const a = $('.aviso-exemplo'); if (a) a.hidden = !c.exemplo; };
