const bcrypt = require('bcryptjs');
const { v4: uuid } = require('uuid');
const { db } = require('./db');

async function seed() {
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get('demo@example.com');
  let userId = existing?.id;
  if (!userId) {
    userId = uuid();
    const hash = await bcrypt.hash('DemoPass123', 10);
    const now = Date.now();
    db.prepare(`INSERT INTO users (id, name, email, password_hash, currency, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(userId, 'Demo User', 'demo@example.com', hash, 'INR', now, now);
    console.log('Created demo user demo@example.com / DemoPass123');
  }

  const vendorsSeed = [
    { name: 'Sharma Tiles & Marble', service: 'Tiles / Flooring', phone: '+91-9000000001', email: 'sharma@tiles.com' },
    { name: 'Raj Electrical Works', service: 'Electrical', phone: '+91-9000000002', email: null },
    { name: 'Perfect Plumbers', service: 'Plumbing', phone: '+91-9000000003', email: null },
    { name: 'Modern Carpentry', service: 'Carpentry', phone: '+91-9000000004', email: null },
    { name: 'Krishna Cements Depot', service: 'Cement / Sand / Aggregate', phone: '+91-9000000005', email: null },
    { name: 'Bright Paints', service: 'Painting', phone: '+91-9000000006', email: null },
    { name: 'Steelcraft Fabricators', service: 'Aluminum / Fabrication', phone: '+91-9000000007', email: null },
    { name: 'Elite Interiors', service: 'Interior Design', phone: '+91-9000000008', email: 'elite@interiors.com' },
  ];

  const vendorMap = {};
  const findVendor = db.prepare('SELECT id FROM vendors WHERE user_id = ? AND LOWER(name) = LOWER(?)');
  const insertVendor = db.prepare(`INSERT INTO vendors (id, user_id, name, service_type, contact_phone,
                                                         contact_email, created_at, updated_at)
                                   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const v of vendorsSeed) {
    let row = findVendor.get(userId, v.name);
    if (!row) {
      const id = uuid();
      const now = Date.now();
      insertVendor.run(id, userId, v.name, v.service, v.phone, v.email, now, now);
      row = { id };
    }
    vendorMap[v.name] = { id: row.id, category: v.service };
  }

  const countRow = db.prepare('SELECT COUNT(*) AS c FROM expenses WHERE user_id = ?').get(userId);
  if (countRow.c > 0) {
    console.log(`Demo user already has ${countRow.c} expenses; skipping expense seed.`);
    return;
  }

  const modes = ['Cash', 'Bank Transfer', 'UPI', 'Cheque', 'Credit Card'];
  const areas = ['Ground Floor', 'First Floor', 'Terrace', 'Basement', 'Exterior'];
  const insert = db.prepare(`INSERT INTO expenses (
      id, user_id, vendor_id, vendor_name_snapshot, category, payment_date, amount, payment_mode,
      comments, invoice_number, project_area, verified, source_type, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

  const today = new Date();
  const tx = db.transaction(() => {
    for (let i = 0; i < 85; i += 1) {
      const names = Object.keys(vendorMap);
      const vName = names[i % names.length];
      const { id: vendorId, category } = vendorMap[vName];
      const d = new Date(today);
      d.setDate(d.getDate() - Math.floor(Math.random() * 270));
      const iso = d.toISOString().slice(0, 10);
      const amount = Math.round((500 + Math.random() * 75000) * 100) / 100;
      const mode = modes[Math.floor(Math.random() * modes.length)];
      const area = areas[Math.floor(Math.random() * areas.length)];
      const now = Date.now();
      insert.run(
        uuid(), userId, vendorId, vName, category, iso, amount, mode,
        `Auto-seeded expense for ${category}`, `INV-${1000 + i}`, area,
        Math.random() > 0.3 ? 1 : 0, 'manual', now, now
      );
    }
    const budgetId = uuid();
    const now = Date.now();
    db.prepare(`INSERT INTO budgets (id, user_id, total_budget, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)`).run(budgetId, userId, 2500000, now, now);
    const catBudgets = [
      ['Tiles / Flooring', 400000],
      ['Electrical', 250000],
      ['Plumbing', 180000],
      ['Painting', 220000],
      ['Carpentry', 350000],
    ];
    for (const [cat, amt] of catBudgets) {
      db.prepare(`INSERT INTO budgets (id, user_id, category, category_budget, created_at, updated_at)
                  VALUES (?, ?, ?, ?, ?, ?)`).run(uuid(), userId, cat, amt, now, now);
    }
  });
  tx();
  console.log('Seeded 85 demo expenses and sample budgets.');
}

seed().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
