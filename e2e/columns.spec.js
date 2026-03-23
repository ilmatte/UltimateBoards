const { test, expect } = require('@playwright/test');
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

let serverProcess;

async function isServerRunning() {
  return new Promise((resolve) => {
    const req = http.get('http://localhost:3000', { timeout: 2000 }, (res) => {
      res.resume();
      resolve(true);
    });

    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServerReady(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await isServerRunning()) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Server did not start in time');
}

test.describe('Column config e2e', () => {
  test('open config, add backlog column, delete icon exists, close', async ({ page }) => {
    if (!(await isServerRunning())) {
      serverProcess = spawn('npm', ['start'], {
        cwd: path.resolve(__dirname, '../../'),
        shell: true,
        stdio: 'ignore',
        detached: true,
      });
      serverProcess.unref();
      await waitForServerReady();
    }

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
