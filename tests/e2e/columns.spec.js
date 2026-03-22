const { test, expect } = require('@playwright/test');

test.describe('Column config e2e', () => {
  test('open config, add backlog column, delete icon exists, close', async ({ page }) => {
    await page.goto('http://localhost:3000');

    // apri pannello configurazione
    await page.click('button[title="Configurazione"]');
    await expect(page.locator('#cfgOverlay')).toBeVisible();

    // la sezione backlog esiste
    await expect(page.locator('.cfg-zone-label', { hasText: 'Backlog' })).toBeVisible();

    const backlogRows = page.locator('#cfgZoneBacklog .col-row');
    const initialCount = await backlogRows.count();

    // aggiungi colonna backlog
    await page.click('button:has-text("Aggiungi al backlog")');
    await expect(backlogRows).toHaveCount(initialCount + 1);

    // la riga aggiunta ha pulsante di delete X
    await expect(backlogRows.nth(initialCount).locator('.col-del-btn')).toBeVisible();

    // chiudi impostazioni
    await page.click('.cfg-drawer .mclose');
    await expect(page.locator('#cfgOverlay')).not.toHaveClass(/open/);
  });
});
