// Calls the OpenAI-compatible chat completions endpoint using Node's built-in
// fetch. The environment settings are read inside callModel (not at module
// load) because app.js loads settings.env after the imports run.
import { TOOL_DEFINITIONS } from "./tools.js";

// Sends the conversation to the model with function calling enabled and
// returns the assistant message. Throws on missing settings or a failed
// response.
export async function callModel(messages) {
  // Read the settings from process.env inside the function, after
  // settings.env has been loaded.
  const baseUrl = process.env.OPENAI_BASE_URL;
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  const temperature = process.env.TEMPERATURE;
  const maxTokens = process.env.MAX_TOKENS;

  // The base URL and the model are required.
  if (!baseUrl) {
    throw new Error("OPENAI_BASE_URL is not set. Set it in cli/settings.env.");
  }
  if (!model) {
    throw new Error("OPENAI_MODEL is not set. Set it in cli/settings.env.");
  }

  // Build the request body. OPENAI_BASE_URL is already the full endpoint URL,
  // so no path is appended.
  const body = {
    model,
    messages,
    tools: TOOL_DEFINITIONS,
    tool_choice: "auto",
    temperature: Number(temperature),
    max_tokens: Number(maxTokens),
  };

  // Build the headers. Authorization is added only when the API key is set.
  const headers = { "Content-Type": "application/json" };
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
  }

  console.log("REQUEST SENT TO MODEL");
  console.log(JSON.stringify(body, null, 2));

  const response = await fetch(baseUrl, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Model request failed (${response.status}): ${text}`);
  }

  const data = await response.json();

  console.log("MODEL RESPONSE");
  console.log(JSON.stringify(data.choices[0].message, null, 2));

  console.log("FINISH REASON");
  console.log(data.choices[0].finish_reason);

  return data.choices[0].message;
}