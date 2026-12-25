/* Startar spelet och förklarar på svenska om webbläsaren inte klarar det. */
import('./main.js').catch(e => {
  console.error(e);
  const p = document.getElementById('vemFel');
  p.textContent = /webgl/i.test(e?.message) ? 'Webbläsaren kan inte visa 3D. Slå på maskinvaruacceleration i inställningarna eller prova en annan webbläsare.' : 'Spelet gick inte att ladda. Ladda om sidan.';
  p.hidden = false; document.getElementById('spelare').hidden = document.getElementById('gast').hidden = true;
});
