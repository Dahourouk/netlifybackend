const express = require('express');
const serverless = require('serverless-http');
const db = require('./db');

const app = express();
app.use(express.json());

// Exemple: création d'une table
app.get('/init', (req, res) => {
  db.run('CREATE TABLE IF NOT EXISTS transactions (id INTEGER PRIMARY KEY, amount REAL, description TEXT)', err => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ message: 'Table créée ou déjà existante.' });
  });
});

// Ajout en batch avec gestion des doublons
app.post('/transaction', (req, res) => {
  const { transactions } = req.body;
  if (!Array.isArray(transactions)) return res.status(400).json({ ok: false, error: 'Format invalide' });
  const syncedIds = [];
  let error = null;
  const insertOrSkip = (tx, cb) => {
    db.get('SELECT id FROM transactions WHERE id = ?', [tx.id], (err, row) => {
      if (err) return cb(err);
      if (row) return cb(null, false); // doublon
      db.run('INSERT INTO transactions (id, amount, description) VALUES (?, ?, ?)', [tx.id, tx.amount, tx.description], function(err) {
        if (err) return cb(err);
        syncedIds.push(tx.id);
        cb(null, true);
      });
    });
  };
  let done = 0;
  if (transactions.length === 0) return res.json({ ok: true, syncedIds });
  transactions.forEach(tx => {
    insertOrSkip(tx, (err) => {
      if (err && !error) error = err;
      done++;
      if (done === transactions.length) {
        if (error) return res.status(500).json({ ok: false, error: error.message });
        res.json({ ok: true, syncedIds });
      }
    });
  });
});

// Exemple: récupération des transactions
app.get('/transactions', (req, res) => {
  db.all('SELECT * FROM transactions', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

module.exports.handler = serverless(app);
