# Kanban Board

Web application di project management con board Kanban e gestione sprint, costruita con Node.js ed Express. I dati vengono persistiti in un file JSON locale.

## Funzionalità

- **Board Kanban** con colonne configurabili e drag & drop
- **Sprint management** — creazione, avvio, terminazione sprint con backlog e parking lot
- **Sprint Goals** — obiettivi per sprint con associazione card
- **Configurazione colonne** — aree Backlog e Board personalizzabili con status category
- **Real-time** — aggiornamenti istantanei tra browser tramite Server-Sent Events
- **History modifiche** per ogni card
- **Tema chiaro/scuro**

## Prerequisiti

- [Node.js](https://nodejs.org) versione LTS

## Installazione

```bash
git clone https://github.com/TUO_USERNAME/kanban-board.git
cd kanban-board
npm install
```

## Avvio

```bash
npm start
```

Apri il browser su [http://localhost:3000](http://localhost:3000).

Per sviluppo con auto-reload (Node.js 18+):

```bash
npm run dev
```

## Configurazione

Copia il file `.env.example` in `.env` e modifica i valori:

```bash
cp .env.example .env
```

| Variabile | Default | Descrizione |
|-----------|---------|-------------|
| `PORT`    | `3000`  | Porta del server |

## Struttura del progetto

```
kanban-board/
├── src/
│   ├── public/             # Frontend servito staticamente
│   │   ├── index.html
│   │   ├── css/
│   │   │   └── main.css
│   │   └── js/
│   │       └── app.js
│   └── server.js           # Backend Express + API REST
├── data/                   # Database JSON (escluso da git)
│   └── db.json
├── tests/
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## API

| Metodo | Endpoint | Descrizione |
|--------|----------|-------------|
| `GET`  | `/api/config` | Configurazione board |
| `PUT`  | `/api/config` | Aggiorna configurazione |
| `GET`  | `/api/config/categories` | Status categories |
| `GET`  | `/api/cards` | Lista card |
| `POST` | `/api/cards` | Crea card |
| `PATCH`| `/api/cards/:id` | Aggiorna card |
| `DELETE`| `/api/cards/:id` | Elimina card |
| `GET`  | `/api/cards/:id/history` | History modifiche |
| `GET`  | `/api/sprints` | Lista sprint |
| `POST` | `/api/sprints` | Crea sprint |
| `PATCH`| `/api/sprints/:id` | Aggiorna sprint |
| `GET`  | `/api/sprints/:id/goals` | Goals dello sprint |
| `POST` | `/api/sprints/:id/goals` | Crea goal |
| `PATCH`| `/api/sprints/:id/goals/:goalId` | Aggiorna goal |
| `DELETE`| `/api/sprints/:id/goals/:goalId` | Elimina goal |
| `GET`  | `/events` | Server-Sent Events stream |
