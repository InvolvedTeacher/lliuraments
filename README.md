# Lliuraments

Aplicació web per a un sol docent que vol seguir els lliuraments de les pràctiques d'una classe.

## Què és i què s'hi pot fer

**Lliuraments** és una pàgina web on el docent veu una graella d'alumnes × pràctiques i pot:

- Veure l'estat de cada lliurament: **Lliurat**, **Tard** o **Pendent**.
- Consultar els **totals per alumne** (lliurats, tardans i pendents) i els **totals per pràctica** (percentatge de lliurament i dies restants).
- **Marcar un lliurament** fent clic en una cel·la pendent i triant la data.
- **Desfer un lliurament** ja marcat.
- **Gestionar alumnes i pràctiques**: afegir-ne, editar-los i esborrar-los (esborrar un alumne o una pràctica elimina també els seus lliuraments).

## Requisits

- [Node.js](https://nodejs.org). L'aplicació no té cap dependència externa: el servidor utilitza només mòduls de Node i el web és HTML, CSS i JavaScript sense cap framework.

## Com engegar l'aplicació

```sh
npm start
```

Després obre <http://localhost:3000> al navegador. (El port es pot canviar amb la variable d'entorn `PORT`.)

## Com executar les proves

```sh
npm test
```

Executa totes les proves de la carpeta `tests/` amb `node --test`.

## Estructura de carpetes

```
.
├── server.js          # servidor HTTP (mòduls de Node) i API JSON
├── webs/              # tot el web
│   ├── index.html     # la pàgina
│   ├── styles.css     # tots els estils
│   ├── main.js        # codi del DOM
│   └── lliuraments.js # lògica pura, compartida per la pàgina, el servidor i les proves
├── data/
│   └── lliuraments.json  # les dades persistides
├── tests/             # proves (lliuraments.test.mjs, api.test.mjs)
├── tasks/             # tasques del pla, una per fitxer
├── .agents/           # arnès d'agents (agents, ordres, skills); .opencode és un symlink a .agents/
├── opencode.json      # configuració d'OpenCode
├── package.json       # scripts (test, start); sense dependències
├── PLAN.md            # el pla complet del projecte
└── AGENTS.md          # regles de l'arnès i del flux de tasques
```

## On es desen les dades

Les dades es desen a `data/lliuraments.json`. El fitxer conté tres llistes:

```json
{
  "practices": [
    { "id": 1, "title": "Calculator en JavaScript", "dueDate": "2026-09-15" }
  ],
  "students": [
    { "id": 1, "name": "Marta Puig", "group": "2DAW-A" }
  ],
  "deliveries": [
    { "studentId": 1, "practiceId": 1, "date": "2026-09-12" }
  ]
}
```

- Les dates es desen com a `YYYY-MM-DD` (a la pàgina es mostren com a `DD/MM/YYYY`).
- Els `id` són enters autoincrementats (l'id existent més gran + 1).
- El servidor llegeix el fitxer en cada petició i desa en cada canvi (primer a un fitxer temporal i després el reanomena), de manera que mai no hi ha una còpia en memòria.

## Rutes de l'API

| Mètode | Ruta | Descripció |
|---|---|---|
| `GET` | `/api/data` | Devolteix totes les dades. |
| `POST` | `/api/deliveries` | Marca un lliurament (`studentId`, `practiceId`, `date`). |
| `DELETE` | `/api/deliveries/:studentId/:practiceId` | Desfa un lliurament. |
| `POST` | `/api/students` | Crea un alumne (`name`, `group`). |
| `PUT` | `/api/students/:id` | Edita un alumne. |
| `DELETE` | `/api/students/:id` | Esborra un alumne i els seus lliuraments. |
| `POST` | `/api/practices` | Crea una pràctica (`title`, `dueDate`). |
| `PUT` | `/api/practices/:id` | Edita una pràctica. |
| `DELETE` | `/api/practices/:id` | Esborra una pràctica i els seus lliuraments. |

Tota escriptura correcta respon `200` amb totes les dades actualitzades. Els errors responen amb el cos `{ "error": "..." }`: `400` per dades invàlides, `404` per a un id desconegut i `409` si ja existeix un lliurament per a aquell parell d'alumne i pràctica.

## Avís important

Aquesta és una eina per a **un sol usuari**, **sense login** ni cap mecanisme d'autenticació. Està pensada per executar-se a **l'ordinador del docent** i **no per publicar-se a internet** amb dades reals d'alumnes.

## Desenvolupament

El projecte es desenvolupa amb agents (OpenCode): el pla i l'estat de les tasques són a `PLAN.md`, i les regles de l'arnès i del flux de treball són a [`AGENTS.md`](AGENTS.md).