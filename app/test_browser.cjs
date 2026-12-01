const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', error => console.log('PAGE ERROR:', error.message));
  await page.goto('http://localhost:3000');
  await page.waitForTimeout(2000);
  
  // Click on "Sandbox" mode
  // The app uses a select dropdown to change mode: <select value={mode} onChange={handleModeChange}>
  // Let's just find the select and change it to 'sandbox'
  await page.evaluate(() => {
     const select = document.querySelector('select');
     if (select) {
         select.value = 'sandbox';
         select.dispatchEvent(new Event('change', { bubbles: true }));
     }
  });
  
  await page.waitForTimeout(2000);
  await browser.close();
})();
