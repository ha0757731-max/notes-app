const express = require('express');
const mysql = require('mysql2/promise');

const app = express();
app.use(express.urlencoded({ extended: true }));

const dbConfig = {
  host: process.env.DB_HOST || 'db',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'rootpass',
  database: process.env.DB_NAME || 'notesdb',
};

let pool;

async function initDb() {
  for (let i = 0; i < 30; i++) {
    try {
      pool = mysql.createPool({
        ...dbConfig,
        waitForConnections: true,
        connectionLimit: 5,
        allowPublicKeyRetrieval: true
      });
      await pool.query(`CREATE TABLE IF NOT EXISTS notes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(100) NOT NULL,
        content TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`);
      console.log('Database ready');
      return;
    } catch (e) {
      console.log('Waiting for database...', e.code);
      await new Promise(r => setTimeout(r, 2000));
    }
  }
  throw new Error('Database not reachable');
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function page(title, body) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
body{font-family:Arial,sans-serif;max-width:760px;margin:30px auto;padding:0 15px}
nav a{margin-right:15px} .note{border:1px solid #ccc;padding:10px;margin:10px 0;border-radius:6px}
.error{color:#b00020} input,textarea{width:100%;margin:5px 0;padding:6px;box-sizing:border-box}
</style></head><body>
<header><h1 id="app-title">Notes App</h1>
<nav><a id="nav-home" href="/">Home</a><a id="nav-add" href="/add">Add Note</a><a id="nav-about" href="/about">About</a></nav></header><hr>
${body}
</body></html>`;
}

app.get('/', async (req, res) => {
  const q = (req.query.q || '').trim();
  const [rows] = q
    ? await pool.query('SELECT * FROM notes WHERE title LIKE ? OR content LIKE ? ORDER BY id DESC', [`%${q}%`, `%${q}%`])
    : await pool.query('SELECT * FROM notes ORDER BY id DESC');
  const list = rows.length
    ? rows.map(n => `<div class="note"><h3 class="note-title">${esc(n.title)}</h3><p class="note-content">${esc(n.content)}</p>
<a class="edit-link" href="/edit/${n.id}">Edit</a> |
<form style="display:inline" method="POST" action="/delete/${n.id}"><button class="delete-btn" type="submit">Delete</button></form></div>`).join('')
    : '<p id="empty-msg">No notes found.</p>';
  res.send(page('Home', `<form method="GET" action="/"><input id="search-input" name="q" placeholder="Search notes" value="${esc(q)}">
<button id="search-btn" type="submit">Search</button></form>
<p id="note-count">Total notes: ${rows.length}</p>${list}`));
});

app.get('/add', (req, res) => {
  res.send(page('Add Note', `<h2 id="form-heading">Add a Note</h2>
<form method="POST" action="/add"><input id="title" name="title" placeholder="Title" maxlength="100">
<textarea id="content" name="content" placeholder="Content" rows="5"></textarea>
<button id="save-btn" type="submit">Save</button></form>`));
});

app.post('/add', async (req, res) => {
  const title = (req.body.title || '').trim();
  const content = (req.body.content || '').trim();
  if (!title || !content) {
    return res.status(400).send(page('Add Note', `<p id="error-msg" class="error">Title and content are required.</p><a href="/add">Back</a>`));
  }
  await pool.query('INSERT INTO notes (title, content) VALUES (?, ?)', [title, content]);
  res.redirect('/');
});

app.get('/edit/:id', async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM notes WHERE id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).send(page('Not found', '<p id="error-msg" class="error">Note not found.</p>'));
  const n = rows[0];
  res.send(page('Edit Note', `<h2 id="form-heading">Edit Note</h2>
<form method="POST" action="/edit/${n.id}"><input id="title" name="title" value="${esc(n.title)}">
<textarea id="content" name="content" rows="5">${esc(n.content)}</textarea>
<button id="save-btn" type="submit">Update</button></form>`));
});

app.post('/edit/:id', async (req, res) => {
  const title = (req.body.title || '').trim();
  const content = (req.body.content || '').trim();
  if (!title || !content) return res.status(400).send(page('Edit Note', `<p id="error-msg" class="error">Title and content are required.</p>`));
  await pool.query('UPDATE notes SET title = ?, content = ? WHERE id = ?', [title, content, req.params.id]);
  res.redirect('/');
});

app.post('/delete/:id', async (req, res) => {
  await pool.query('DELETE FROM notes WHERE id = ?', [req.params.id]);
  res.redirect('/');
});

app.get('/about', (req, res) => {
  res.send(page('About', `<h2 id="about-heading">About</h2><p id="about-text">A simple notes application backed by MySQL, used for DevOps CI/CD practice.</p>`));
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));

initDb().then(() => app.listen(3000, () => console.log('Listening on 3000')))
  .catch(e => { console.error(e); process.exit(1); }); 
