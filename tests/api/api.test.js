const request = require('supertest');
const fs      = require('fs');
const path    = require('path');

process.env.DB_FILE = path.join(__dirname, 'test-db.json');
const app     = require('../../src/server');

const DB_FILE = process.env.DB_FILE;

function resetDb() {
  if (fs.existsSync(DB_FILE)) fs.unlinkSync(DB_FILE);
}

describe('API tests', () => {
  beforeEach(() => { resetDb(); });
  afterAll(() => { resetDb(); });

  it('GET /api/cards returns array and 200', async () => {
    const res = await request(app).get('/api/cards');
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('POST /api/cards creates a card then GET includes it', async () => {
    const payload = { title: 'Test Card', description: 'Test desc' };
    const postRes = await request(app).post('/api/cards').send(payload);
    expect(postRes.statusCode).toBe(201);
    expect(postRes.body.title).toBe(payload.title);

    const getRes = await request(app).get('/api/cards');
    expect(getRes.statusCode).toBe(200);
    expect(getRes.body.length).toBe(1);
    expect(getRes.body[0].title).toBe(payload.title);
  });

  it('PATCH /api/cards/:id updates status and returns updated card', async () => {
    const card = (await request(app).post('/api/cards').send({ title: 'C', description: '' })).body;
    const up = await request(app).patch('/api/cards/'+card.id).send({ status: 'done' });
    expect(up.statusCode).toBe(200);
    expect(up.body.status).toBe('done');
  });

  it('DELETE /api/cards/:id removes the card', async () => {
    const card = (await request(app).post('/api/cards').send({ title: 'C2', description: '' })).body;
    const del = await request(app).delete('/api/cards/'+card.id);
    expect(del.statusCode).toBe(200);
    expect(del.body.ok).toBe(true);

    const res = await request(app).get('/api/cards');
    expect(res.body.find(function(c){ return c.id === card.id; })).toBeUndefined();
  });

  it('GET /api/config returns config', async () => {
    const res = await request(app).get('/api/config');
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('lightMode');
    expect(res.body).toHaveProperty('status_categories');
    expect(res.body).toHaveProperty('columns');
  });

  it('GET /api/config/categories returns status categories', async () => {
    const res = await request(app).get('/api/config/categories');
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });

  it('PUT /api/config updates config', async () => {
    const newCategories = [{ value: 'new_status', label: 'New Status' }];
    const putRes = await request(app).put('/api/config').send({ status_categories: newCategories });
    expect(putRes.statusCode).toBe(200);

    const getRes = await request(app).get('/api/config/categories');
    expect(getRes.body).toEqual(newCategories);
  });

  it('GET /api/sprints returns array', async () => {
    const res = await request(app).get('/api/sprints');
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('POST /api/sprints creates a sprint', async () => {
    const payload = { name: 'Test Sprint', started_at: '2023-01-01', ends_at: '2023-01-31' };
    const postRes = await request(app).post('/api/sprints').send(payload);
    expect(postRes.statusCode).toBe(201);
    expect(postRes.body.name).toBe(payload.name);

    const getRes = await request(app).get('/api/sprints');
    expect(getRes.body.length).toBe(1);
    expect(getRes.body[0].name).toBe(payload.name);
  });

  it('PATCH /api/sprints/:id updates sprint', async () => {
    const sprint = (await request(app).post('/api/sprints').send({ name: 'S', started_at: '2023-01-01', ends_at: '2023-01-31' })).body;
    const up = await request(app).patch('/api/sprints/'+sprint.id).send({ name: 'Updated Sprint' });
    expect(up.statusCode).toBe(200);
    expect(up.body.name).toBe('Updated Sprint');
  });

  it('GET /api/cards/:id/history returns history', async () => {
    const card = (await request(app).post('/api/cards').send({ title: 'C', description: '' })).body;
    const res = await request(app).get('/api/cards/'+card.id+'/history');
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(1);
    expect(res.body[0].action).toBe('created');
  });

  it('GET /api/sprints/:id/goals returns goals', async () => {
    const sprint = (await request(app).post('/api/sprints').send({ name: 'S' })).body;
    const res = await request(app).get('/api/sprints/'+sprint.id+'/goals');
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('POST /api/sprints/:id/goals creates a goal', async () => {
    const sprint = (await request(app).post('/api/sprints').send({ name: 'S' })).body;
    const payload = { title: 'Test Goal', description: 'Desc' };
    const postRes = await request(app).post('/api/sprints/'+sprint.id+'/goals').send(payload);
    expect(postRes.statusCode).toBe(201);
    expect(postRes.body.title).toBe(payload.title);

    const getRes = await request(app).get('/api/sprints/'+sprint.id+'/goals');
    expect(getRes.body.length).toBe(1);
    expect(getRes.body[0].title).toBe(payload.title);
  });

  it('PATCH /api/sprints/:id/goals/:goalId updates goal', async () => {
    const sprint = (await request(app).post('/api/sprints').send({ name: 'S' })).body;
    const goal = (await request(app).post('/api/sprints/'+sprint.id+'/goals').send({ title: 'G', description: '' })).body;
    const up = await request(app).patch('/api/sprints/'+sprint.id+'/goals/'+goal.id).send({ title: 'Updated Goal' });
    expect(up.statusCode).toBe(200);
    expect(up.body.title).toBe('Updated Goal');
  });

  it('DELETE /api/sprints/:id/goals/:goalId removes goal', async () => {
    const sprint = (await request(app).post('/api/sprints').send({ name: 'S' })).body;
    const goal = (await request(app).post('/api/sprints/'+sprint.id+'/goals').send({ title: 'G', description: '' })).body;
    const del = await request(app).delete('/api/sprints/'+sprint.id+'/goals/'+goal.id);
    expect(del.statusCode).toBe(200);

    const res = await request(app).get('/api/sprints/'+sprint.id+'/goals');
    expect(res.body.find(g => g.id === goal.id)).toBeUndefined();
  });
});
