// Reservas inventadas para os dois meses em volta de hoje, sempre iguais para o mesmo dia.
// As de hoje ficam em cada demonstração; aqui nenhuma passa por hoje, para não mexer na tela "Hoje".
const NOMES = ['Alice', 'Beto', 'Célia', 'Davi', 'Eva', 'Flávio', 'Gina', 'Heitor', 'Íris', 'Jonas', 'Kátia', 'Léo', 'Mila', 'Nando', 'Olga', 'Paulo', 'Rita', 'Sílvio', 'Tina', 'Vítor'];
export function extras(hoje) {
  let s = 7;
  const sorte = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const semanaDe = (n) => new Date(Date.parse(hoje) + n * 86400000).getUTCDay();
  const lista = [];
  for (let de = -62; de <= 45; de++) {
    if (de > -4 && de < 3) continue;
    const dia = semanaDe(de);
    const forca = dia === 5 ? 6 : dia === 6 ? 3 : dia === 4 ? 2 : 1;
    const quantas = Math.round(forca * (de < 0 ? 0.9 : Math.max(0.25, 1 - de / 45)) * (0.6 + sorte() * 0.7));
    for (let i = 0; i < quantas; i++) {
      const tipo = sorte() < 0.5 ? 'chale' : 'camping';
      const noites = dia === 5 ? 2 : 1 + Math.floor(sorte() * 2);
      const ate = de + noites;
      if (de < 0 && ate > -1) continue;
      const unidades = tipo === 'chale' ? 1 : 1 + Math.floor(sorte() * 4);
      const x = sorte();
      const [origem, forma] = x < 0.55 ? ['site', ''] : tipo === 'chale' && x < 0.75 ? ['painel', 'Booking'] : ['painel', x < 0.9 ? 'Pix' : 'Dinheiro'];
      lista.push({ tipo, de, ate, unidades, pessoas: unidades * 2 + Math.floor(sorte() * 2), origem, forma, nome: `${NOMES[lista.length % NOMES.length]} Exemplo` });
    }
  }
  return lista;
}
