// Entry point of the Lliuraments CLI.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { TOOLS } from "./tools.js";
import { callModel } from "./llm.js";

// Reads cli/settings.env and stores each VARIABLE=value into process.env.
// The path is computed from import.meta.url, not from the current directory.
// Blank lines and lines starting with # are ignored; quotes around values
// are stripped.
export function loadEnvSettings() {
  const settingsPath = join(
    dirname(fileURLToPath(import.meta.url)),
    "..",
    "settings.env"
  );
  const content = readFileSync(settingsPath, "utf8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) {
      continue;
    }
    const separator = trimmed.indexOf("=");
    if (separator === -1) {
      continue;
    }
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    // Strip surrounding quotes from the value.
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadEnvSettings();

// System message that sets up the assistant for function calling.
const SYSTEM_MESSAGE = {
  role: "system",
  content:
    "You are an assistant for a teacher using a command-line tool about assignment deliveries. The user may write in Catalan, Spanish, or English. Always answer in the same language as the user. You cannot access the data directly. You can only request the available functions. Use function calling when you need information about students, their deliveries or their pending assignments. Never invent data.",
};

// Read the user's question from the command line.
const userMessage = process.argv.slice(2).join(" ");
if (userMessage.trim() === "") {
  console.log('Usage: npm start -- "question"');
  process.exit(0);
}

// Conversation sent to the model: the system message plus the user's question.
const messages = [SYSTEM_MESSAGE, { role: "user", content: userMessage }];

console.log("USER MESSAGE");
console.log(userMessage);

// Function calling loop: call the model, run any tool calls it requests, send
// the results back, and repeat until the model returns a final text answer.
// At most MAX_MODEL_CALLS model calls are allowed.
const MAX_MODEL_CALLS = 5;
for (let i = 0; i < MAX_MODEL_CALLS; i++) {
  const message = await callModel(messages);

  if (message.tool_calls) {
    // Add the assistant message to the conversation once, as it arrived.
    messages.push(message);

    for (const toolCall of message.tool_calls) {
      const name = toolCall.function.name;
      const rawArguments = toolCall.function.arguments;

      console.log("TOOL CALL DETECTED");
      console.log(name);
      console.log(rawArguments);

      // Parse the arguments; on failure the result is an error object and the
      // tool is not run.
      let args;
      let parseFailed = false;
      try {
        args = JSON.parse(rawArguments);
      } catch {
        parseFailed = true;
      }

      // Run the tool if the arguments parsed and the tool exists; otherwise
      // the result is an error object.
      let result;
      if (parseFailed) {
        result = { error: "invalid JSON arguments" };
      } else if (TOOLS[name]) {
        result = TOOLS[name](args);
      } else {
        result = { error: "unknown function" };
      }

      console.log("FUNCTION EXECUTED");
      console.log(JSON.stringify(result, null, 2));

      // Send the tool result back to the model.
      const toolMessage = {
        role: "tool",
        tool_call_id: toolCall.id,
        content: JSON.stringify(result),
      };
      messages.push(toolMessage);

      console.log("TOOL RESULT SENT BACK TO MODEL");
      console.log(JSON.stringify(toolMessage, null, 2));
    }

    // Loop back to call the model again with the tool results.
    continue;
  }

  // No tool calls: this is the final answer, unless it has no text either.
  if (!message.content) {
    console.log(
      "EMPTY MODEL RESPONSE: no text and no tool calls. If FINISH REASON is length, raise MAX_TOKENS."
    );
    process.exit(0);
  }

  console.log("FINAL MODEL RESPONSE");
  console.log(message.content);
  process.exit(0);
}

// The loop finished without a final answer: the model call limit was reached.
console.log(
  `MODEL CALL LIMIT REACHED: no final answer after ${MAX_MODEL_CALLS} model calls.`
);
process.exit(1);