const BASE_URL = process.env.LOAD_TEST_URL || 'http://localhost:3000';

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(2));
}

async function runBurst(name, totalRequests, concurrency, requestFn) {
  const latencies = [];
  const statusCounts = {};
  let nextIdx = 0;

  async function worker() {
    while (true) {
      const idx = nextIdx;
      nextIdx += 1;
      if (idx >= totalRequests) break;
      const start = performance.now();
      try {
        const res = await requestFn(idx);
        const ms = performance.now() - start;
        latencies.push(ms);
        statusCounts[res.status] = (statusCounts[res.status] || 0) + 1;
      } catch {
        const ms = performance.now() - start;
        latencies.push(ms);
        statusCounts.ERR = (statusCounts.ERR || 0) + 1;
      }
    }
  }

  const startedAt = performance.now();
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const wallMs = Number((performance.now() - startedAt).toFixed(1));
  latencies.sort((a, b) => a - b);

  return {
    name,
    totalRequests,
    concurrency,
    wallMs,
    minMs: latencies[0] ? Number(latencies[0].toFixed(2)) : 0,
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    maxMs: latencies.length ? Number(latencies[latencies.length - 1].toFixed(2)) : 0,
    statusCounts,
  };
}

async function main() {
  const results = [];

  results.push(
    await runBurst('GET /api/health (burst)', 60, 15, () =>
      fetch(`${BASE_URL}/api/health`)
    )
  );

  results.push(
    await runBurst('GET /api/public/review/:token (invalid token rate-limited)', 20, 5, () =>
      fetch(`${BASE_URL}/api/public/review/invalid-probe-token-123456`)
    )
  );

  results.push(
    await runBurst('POST /api/export/xlsx (CSRF guard rejection without X-Requested-With)', 20, 10, () =>
      fetch(`${BASE_URL}/api/export/xlsx`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
    )
  );

  console.log(JSON.stringify({ baseUrl: BASE_URL, measuredAt: new Date().toISOString(), results }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
