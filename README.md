# P-E-DES: Programming Error Detection Expert System

Explains common beginner mistakes in Java code, in Khmer or English, using IF-THEN rules. It is an academic prototype, not a replacement for a compiler. The student writes code in an editor and presses Run: working code shows its output, and code with mistakes shows the explanations.

**Run it only on your own computer.** Run starts the student's program with the same rights as you have, as any code editor does. The backend accepts requests only from this computer. Do not put it on a public server without a real sandbox.

## Requirements

- JDK 25 (exactly: the extractor uses an internal `javac` option)
- Python 3.13
- Node.js 22.12 or newer

If `javac -version` does not say 25, set `PEDES_JAVA_HOME` to the JDK 25 folder.

## Install (once)

    cd backend
    python3.13 -m venv .venv
    .venv/bin/pip install -r requirements.txt
    cd ../frontend
    npm install

On Windows, use `.venv\Scripts\` instead of `.venv/bin/`.

## Run (two terminals)

    cd backend && .venv/bin/python app.py
    cd frontend && npm run dev

Open the address that Vite prints, usually http://localhost:5173.

## Test

    cd backend && .venv/bin/python -m pytest
    cd frontend && npm run lint

## How it works

1. `backend/extractor/FactExtractor.java` checks the code with the Java compiler and prints facts. An *error* is a problem `javac` reported. An *observation* describes code that `javac` accepts, such as the direction a loop counts.
2. `backend/pedes/engine.py` fires rules on those facts: facts → issue → diagnosis → advice. It runs once per error or observation.
3. `backend/pedes/analysis.py` turns each diagnosis into an explanation in Khmer and English. An observation that no rule matches is normal code and is not shown.
4. `backend/pedes/history.py` saves an analysis in `backend/instance/pedes.sqlite3` when the student asks for it.
5. `backend/pedes/runner.py` runs code that compiled, in its own Java process, and passes typed input and output through. It stops a program after 5 minutes, after 200,000 characters of output, or 20 seconds after the page was closed.
6. `frontend/` is the code editor. It checks the code whenever the student stops typing. It marks the mistakes in the code and lists them beside it; each one opens to show why it is wrong, how to fix it and the rules that fired. Text size and panel width are kept in the browser.

## Frontend folders

`frontend/src/` is grouped by feature. A feature's folder has its screens, logic, server calls (`api.js`) and styles.

| Folder | What is in it |
|---|---|
| `app/` | The menu, the language choice and which page is open |
| `features/code/` | The Code page: toolbar, tabs, status bar, and the code being written |
| `features/run/` | Running the program: output, typed input, how it ended |
| `features/problems/` | Checking the code: the list of mistakes, explanations, and the rules that fired |
| `features/knowledge/` | The Knowledge base page |
| `features/history/` | The History page: saved programs, names, delete and undo |
| `shared/` | What several features use: the editor, dropdowns and other controls, languages, common styles |

- `@/` means `frontend/src/`.
- A feature uses another one only through its `index.js`, for example `import { Reasoning } from '@/features/problems'`.
- `shared/` never uses a feature.

`npm run lint` reports code that breaks these rules. To add a feature, make a folder in `features/` with an `index.js`; for a new page, also add it to `app/usePage.js` and `app/App.jsx`.

## API

| Request | Result |
|---|---|
| `POST /api/analyze` with `{"code": "..."}` | Problems found. Nothing is saved, so the app can check while the student types |
| `POST /api/runs` with `{"code": "..."}` | Problems found, and `status`: `running` (with the run's `id`), `mistakes` or `no_main` |
| `GET /api/runs/<id>?from=0` | Output from that position, whether the program is done, and how it ended. Waits up to 5 seconds for new output |
| `POST /api/runs/<id>/input` with `{"text": "...\n"}` | Types into the program |
| `DELETE /api/runs/<id>` | Stops the program |
| `POST /api/history` with `{"code": "...", "name": "..."}` | The same, and saves the analysis. The name is optional |
| `PATCH /api/history/<id>` with `{"name": "..."}` | Renames it |
| `GET /api/history` | The newest 100 analyses, without their code |
| `GET /api/history/<id>` | One saved analysis with its code and results |
| `DELETE /api/history/<id>` | Deletes it |
| `GET /api/rules` | Categories, entries and rules of the knowledge base |
| `GET /api/examples` | Example programs for the editor |

An error answer is `{"error": "<code>"}`. The app shows the text for that code from `errors` in its language files.

## Languages

The app uses [react-i18next](https://react.i18next.com). Its own text is in `frontend/src/shared/i18n/km.json` and `en.json`; give both files the same keys. The explanations of mistakes are in the knowledge base instead: fields ending in `_km` and `_en`, and `name` for the English name.

## Review and approve an entry

1. Open its file in `backend/knowledge/entries/`. Check the Khmer and English text, the two code samples and the rules.
2. Write your name in `reviewer` and set `status` to `approved`.
3. Restart the backend and run the tests.

The rules in `shared_rules.json` have their own `status` and must be approved too. Draft rules are used while `ALLOW_DRAFT` is `True` in `backend/pedes/__init__.py`; set it to `False` once everything is approved.

## Add an error

1. Add it to `backend/knowledge/error-list.md` with the next free ID.
2. Analyze a sample in the app and look at the reasoning panel to see its facts. If nothing is shown, or no fact identifies the mistake, `FactExtractor.java` needs a new one.
3. Copy a file in `backend/knowledge/entries/`, rename it to the new ID and fill in every field. `cause_km`, `cause_en`, `fix_km` and `fix_en` can use `{line}` and any fact, such as `{name}`. Write `{{` and `}}` for real braces.
4. Reuse a rule in `shared_rules.json` for the first step (facts → issue), or add one.
5. Run the tests. They check that the broken code gets only this diagnosis and the corrected code gets none.
