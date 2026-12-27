import { moveCategoryMessage } from '@/src/domain/moveCategory';

describe('moveCategoryMessage', () => {
  it('avvisa che le vecchie sottocategorie si perdono', () => {
    const message = moveCategoryMessage('Spesa', 'Alimentari', 3, ['Mercato', 'Altro']);
    expect(message).toContain('Le sue 3 spese la seguono.');
    expect(message).toContain('le sottocategorie "Mercato", "Altro" spariscono');
  });

  it('non parla di spese o sottocategorie che non ci sono', () => {
    const message = moveCategoryMessage('Spesa', 'Alimentari', 0, []);
    expect(message).not.toContain('seguono');
    expect(message).not.toContain('ATTENZIONE');
  });
});
