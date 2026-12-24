# Lliuraments CLI

A minimal Node.js command-line program for the Lliuraments data. It is a
separate program from the web app: no web server, no dependencies, ES modules
only. Requires Node.js 20 or higher.

## How to run

Ask a question about the assignment deliveries:

```sh
cd cli
npm start -- "Quantes pràctiques té pendents Marta?"
```

`npm start` runs `node ./src/app.js`. It loads the settings from
`settings.env` into `process.env`, sends your question to the model with
function calling enabled, runs any tool calls locally against
`data/lliuraments.json`, sends the results back to the model, and prints the
model's final answer.

If you run `npm start` without a question, the program prints how to use it
and exits.

## Settings

The settings live in `cli/settings.env`. Copy `cli/settings.env.example` to
`cli/settings.env` and fill in `OPENAI_API_KEY`. The `settings.env` file is
ignored by git (the `*.env` rule); `settings.env.example` is committed.