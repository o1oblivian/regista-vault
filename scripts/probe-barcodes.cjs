// Looks the demo barcodes up the same way the app does (UPCitemdb trial API) and prints what comes back.
const codes = process.argv.slice(2);

async function lookup(code) {
  const response = await fetch(`https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(code)}`, {
    headers: { Accept: 'application/json' },
  });
  const body = await response.json().catch(() => null);
  return { status: response.status, body };
}

(async () => {
  for (const code of codes) {
    const { status, body } = await lookup(code);
    const item = body?.items?.[0];
    console.log(`\n=== ${code} -> HTTP ${status}${body?.code && body.code !== 'OK' ? ` (${body.code})` : ''}`);
    if (!item) {
      console.log('no item:', JSON.stringify(body).slice(0, 200));
      continue;
    }
    console.log(JSON.stringify({ title: item.title, brand: item.brand, model: item.model, category: item.category, images: (item.images || []).length, offers: (item.offers || []).length, warrantyField: item.warranty ?? null, keys: Object.keys(item) }, null, 2));
  }
})();
