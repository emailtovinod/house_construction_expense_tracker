'use strict';
const express = require('express');
const cors    = require('cors');
const { generateSizingReport } = require('./services/pdfGenerator');

const app  = express();
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '4mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'k8s-sizing-backend-phase2', timestamp: new Date().toISOString() });
});

app.post('/api/report/pdf', async (req, res) => {
  const { state, results } = req.body;
  if (!state || !results) {
    return res.status(400).json({ error: 'Request body must include { state, results }' });
  }
  try {
    const pdfBuffer = await generateSizingReport({ state, results });
    const clusterName = (state.clusterMeta?.clusterName || 'cluster').replace(/\s+/g, '-');
    const filename = `k8s-sizing-${clusterName}-${new Date().toISOString().slice(0,10)}.pdf`;
    res.set({
      'Content-Type':        'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length':       pdfBuffer.length,
      'Cache-Control':       'no-cache, no-store, must-revalidate',
    });
    res.send(pdfBuffer);
  } catch (err) {
    console.error('[PDF] Error:', err);
    res.status(500).json({ error: 'PDF generation failed', message: err.message });
  }
});

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, _req, res, _next) => {
  console.error('[Error]', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[k8s-sizing-backend] Phase 2 listening on port ${PORT}`);
});

module.exports = app;
