/** Testo di conferma prima di spostare una Categoria sotto un'altra. */
export function moveCategoryMessage(
  source: string,
  target: string,
  expenseCount: number,
  subcategoryNames: string[],
): string {
  const parts = [`"${source}" diventerà una sottocategoria di "${target}".`];
  if (expenseCount > 0) {
    parts.push(expenseCount === 1 ? 'La sua spesa la segue.' : `Le sue ${expenseCount} spese la seguono.`);
  }
  if (subcategoryNames.length > 0) {
    const names = subcategoryNames.map((name) => `"${name}"`).join(', ');
    parts.push(
      subcategoryNames.length === 1
        ? `ATTENZIONE: la sottocategoria ${names} sparisce e quella suddivisione si perde.`
        : `ATTENZIONE: le sottocategorie ${names} spariscono e quella suddivisione si perde.`,
    );
  }
  parts.push("L'operazione non si può annullare.");
  return parts.join('\n\n');
}
