// Searches UPCitemdb (trial) the way the app's search does and lists the hits.
(async () => {
  for (const query of process.argv.slice(2)) {
    const response = await fetch(`https://api.upcitemdb.com/prod/trial/search?s=${encodeURIComponent(query)}&match_mode=0&type=product`);
    const body = await response.json().catch(() => null);
    console.log(`\n=== "${query}" -> HTTP ${response.status} total=${body?.total ?? '?'}`);
    for (const item of (body?.items || []).slice(0, 8)) console.log(` ${item.ean || item.upc} | ${item.brand} | ${item.model} | ${item.title.slice(0, 80)}`);
  }
})();
