const express = require('express');
const { DEFAULT_CATEGORIES, DEFAULT_PAYMENT_MODES } = require('../utils/constants');

const router = express.Router();

router.get('/defaults', (_req, res) => {
  res.json({
    categories: DEFAULT_CATEGORIES,
    payment_modes: DEFAULT_PAYMENT_MODES,
  });
});

module.exports = router;
