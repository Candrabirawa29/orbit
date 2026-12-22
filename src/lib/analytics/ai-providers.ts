import { GoogleGenAI, Type, FunctionDeclaration, Schema } from "@google/genai";
import {
  executeGetStudySummary,
  executeCompareStudyPeriods,
  executeGetSubjectStudyBreakdown,
  executeGetUpcomingTasks,
  executeGenerateStudyPlan,
  CompareStudyPeriodsSchema,
  SubjectBreakdownSchema,
  UpcomingTasksSchema,
  StudyPlanSchema,
} from "@/lib/analytics/ai-coach";

export type AiProviderId = "tokengateway" | "gemini" | "groq" | "openrouter";

export interface NormalizedChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface StudyToolParameterSpec {
  type: "object";
  properties: Record<
    string,
    {
      type: "string" | "integer" | "number" | "array";
      description: string;
      itemsType?: "string";
    }
  >;
  required?: string[];
}

export interface StudyToolSpec {
  name: string;
  description: string;
  parameters: StudyToolParameterSpec;
}

/**
 * Definisi tunggal seluruh tool read-only AI Study Analyst (dipakai bersama oleh Token Gateway, Gemini, Groq, & OpenRouter).
 */
export const STUDY_COACH_TOOLS: StudyToolSpec[] = [
  {
    name: "getStudySummary",
    description:
      "Mengambil ringkasan metrik konsistensi, streak, target mingguan, dan tren belajar mahasiswa.",
    parameters: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "compareStudyPeriods",
    description:
      "Membandingkan durasi dan jumlah sesi fokus antara dua rentang tanggal (format YYYY-MM-DD).",
    parameters: {
      type: "object",
      properties: {
        startDate1: { type: "string", description: "Tanggal mulai periode 1 (YYYY-MM-DD)" },
        endDate1: { type: "string", description: "Tanggal akhir periode 1 (YYYY-MM-DD)" },
        startDate2: { type: "string", description: "Tanggal mulai periode 2 (YYYY-MM-DD)" },
        endDate2: { type: "string", description: "Tanggal akhir periode 2 (YYYY-MM-DD)" },
      },
      required: ["startDate1", "endDate1", "startDate2", "endDate2"],
    },
  },
  {
    name: "getSubjectStudyBreakdown",
    description:
      "Mengambil rincian alokasi waktu fokus per mata kuliah selama N hari terakhir.",
    parameters: {
      type: "object",
      properties: {
        daysCount: {
          type: "integer",
          description: "Jumlah hari yang dianalisis (7 sampai 90, default 30)",
        },
      },
    },
  },
  {
    name: "getUpcomingTasks",
    description:
      "Mengambil daftar tugas kuliah mendatang yang belum selesai untuk dianalisis prioritas belajarnya.",
    parameters: {
      type: "object",
      properties: {
        limit: {
          type: "integer",
          description: "Maksimal jumlah tugas yang diambil (1 sampai 10, default 5)",
        },
      },
    },
  },
  {
    name: "generateStudyPlan",
    description:
      "Menghasilkan rekomendasi pembagian slot sesi fokus Pomodoro berdasarkan tugas mendatang dan waktu luang.",
    parameters: {
      type: "object",
      properties: {
        availableHoursPerDay: {
          type: "number",
          description: "Perkiraan jam luang per hari untuk belajar (0.5 - 12 jam)",
        },
        focusSubjectIds: {
          type: "array",
          itemsType: "string",
          description: "Daftar mata kuliah prioritas (opsional)",
        },
      },
    },
  },
];

export function toGeminiToolDeclarations(): FunctionDeclaration[] {
  const mapType = (t: string): Type => {
    if (t === "integer") return Type.INTEGER;
    if (t === "number") return Type.NUMBER;
    if (t === "array") return Type.ARRAY;
    return Type.STRING;
  };

  return STUDY_COACH_TOOLS.map((tool) => {
    const properties: Record<string, Schema> = {};
    for (const [key, prop] of Object.entries(tool.parameters.properties)) {
      properties[key] =
        prop.type === "array"
          ? {
              type: Type.ARRAY,
              items: { type: mapType(prop.itemsType || "string") },
              description: prop.description,
            }
          : {
              type: mapType(prop.type),
              description: prop.description,
            };
    }

    return {
      name: tool.name,
      description: tool.description,
      parameters: {
        type: Type.OBJECT,
        properties,
        ...(tool.parameters.required ? { required: tool.parameters.required } : {}),
      },
    };
  });
}

export function toOpenAiTools() {
  return STUDY_COACH_TOOLS.map((tool) => {
    const properties: Record<string, unknown> = {};
    for (const [key, prop] of Object.entries(tool.parameters.properties)) {
      properties[key] =
        prop.type === "array"
          ? {
              type: "array",
              items: { type: prop.itemsType || "string" },
              description: prop.description,
            }
          : {
              type: prop.type,
              description: prop.description,
            };
    }

    return {
      type: "function" as const,
      function: {
        name: tool.name,
        description: tool.description,
        parameters: {
          type: "object",
          properties,
          ...(tool.parameters.required ? { required: tool.parameters.required } : {}),
        },
      },
    };
  });
}

export async function executeStudyTool(
  userId: string,
  fnName: string | undefined,
  fnArgs: Record<string, unknown>
): Promise<unknown> {
  try {
    if (fnName === "getStudySummary") {
      return await executeGetStudySummary(userId);
    }
    if (fnName === "compareStudyPeriods") {
      const parsed = CompareStudyPeriodsSchema.parse(fnArgs);
      return await executeCompareStudyPeriods(userId, parsed);
    }
    if (fnName === "getSubjectStudyBreakdown") {
      const parsed = SubjectBreakdownSchema.parse(fnArgs);
      return await executeGetSubjectStudyBreakdown(userId, parsed);
    }
    if (fnName === "getUpcomingTasks") {
      const parsed = UpcomingTasksSchema.parse(fnArgs);
      return await executeGetUpcomingTasks(userId, parsed);
    }
    if (fnName === "generateStudyPlan") {
      const parsed = StudyPlanSchema.parse(fnArgs);
      return await executeGenerateStudyPlan(userId, parsed);
    }
    return { error: `Tool ${fnName || "unknown"} tidak dikenali.` };
  } catch (toolErr) {
    return {
      error: "Validasi parameter tool gagal.",
      detail: toolErr instanceof Error ? toolErr.message : String(toolErr),
    };
  }
}

export function resolveTokenGatewayEndpoint(
  env: Record<string, string | undefined> = process.env
): string {
  const raw = (env.TOKENGATEWAY_BASE_URL?.trim() || "https://tokengateway.dev/v1").replace(
    /\/+$/,
    ""
  );
  return raw.endsWith("/chat/completions") ? raw : `${raw}/chat/completions`;
}

export function getConfiguredProviders(env: Record<string, string | undefined> = process.env): AiProviderId[] {
  const order: AiProviderId[] = [];
  if (env.TOKENGATEWAY_API_KEY?.trim()) order.push("tokengateway");
  if (env.GEMINI_API_KEY?.trim()) order.push("gemini");
  if (env.GROQ_API_KEY?.trim()) order.push("groq");
  if (env.OPENROUTER_API_KEY?.trim()) order.push("openrouter");
  return order;
}

export function parseOpenAiSseLine(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) return null;
  const payload = trimmed.slice(5).trim();
  if (!payload || payload === "[DONE]") return null;

  try {
    const parsed = JSON.parse(payload) as {
      choices?: Array<{ delta?: { content?: string | null } }>;
    };
    const delta = parsed.choices?.[0]?.delta?.content;
    return typeof delta === "string" && delta.length > 0 ? delta : null;
  } catch {
    return null;
  }
}

async function* readOpenAiSseStream(
  body: ReadableStream<Uint8Array>
): AsyncGenerator<string, void, unknown> {
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const text = parseOpenAiSseLine(line);
        if (text) yield text;
      }
    }

    if (buffer.trim()) {
      const text = parseOpenAiSseLine(buffer);
      if (text) yield text;
    }
  } finally {
    reader.releaseLock();
  }
}

export interface ProviderGenerationParams {
  userId: string;
  systemInstruction: string;
  contextIntroText: string;
  messages: NormalizedChatMessage[];
  temperature: number;
  maxOutputTokens: number;
  disableTools?: boolean;
}

export type ProviderGenerationResult =
  | { provider: AiProviderId; kind: "text"; text: string }
  | { provider: AiProviderId; kind: "stream"; stream: AsyncIterable<string> };

async function runGeminiProvider(
  params: ProviderGenerationParams,
  apiKey: string
): Promise<ProviderGenerationResult> {
  const ai = new GoogleGenAI({ apiKey });
  const modelName = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  const contents = [
    ...(params.contextIntroText.trim()
      ? [
          {
            role: "user",
            parts: [{ text: params.contextIntroText }],
          },
        ]
      : []),
    ...params.messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content.slice(0, 2000) }],
    })),
  ];

  const initialAbort = new AbortController();
  const initialTimer = setTimeout(() => initialAbort.abort(), 28000);

  let initialResponse;
  try {
    initialResponse = await ai.models.generateContent({
      model: modelName,
      contents,
      config: {
        systemInstruction: params.systemInstruction,
        ...(params.disableTools ? {} : { tools: [{ functionDeclarations: toGeminiToolDeclarations() }] }),
        maxOutputTokens: params.maxOutputTokens,
        temperature: params.temperature,
        abortSignal: initialAbort.signal,
      },
    });
  } finally {
    clearTimeout(initialTimer);
  }

  if (initialResponse.functionCalls && initialResponse.functionCalls.length > 0) {
    const functionCall = initialResponse.functionCalls[0];
    const fnName = functionCall.name;
    const fnArgs = (functionCall.args || {}) as Record<string, unknown>;
    const toolResult = await executeStudyTool(params.userId, fnName, fnArgs);

    const candidateContent = initialResponse.candidates?.[0]?.content;
    const toolFollowUpContents = [
      ...contents,
      candidateContent || { role: "model", parts: [{ functionCall }] },
      {
        role: "user",
        parts: [
          {
            functionResponse: {
              name: fnName || "unknown",
              response: { output: toolResult },
            },
          },
        ],
      },
    ];

    const streamAbort = new AbortController();
    const streamTimer = setTimeout(() => streamAbort.abort(), 45000);
    let streamResponse: AsyncIterable<{ text?: string }>;
    try {
      streamResponse = await ai.models.generateContentStream({
        model: modelName,
        contents: toolFollowUpContents,
        config: {
          systemInstruction: params.systemInstruction,
          maxOutputTokens: params.maxOutputTokens,
          temperature: params.temperature,
          abortSignal: streamAbort.signal,
        },
      });
    } catch (err) {
      clearTimeout(streamTimer);
      throw err;
    }

    async function* wrapGeminiStream() {
      try {
        for await (const chunk of streamResponse) {
          if (chunk.text) yield chunk.text;
        }
      } finally {
        clearTimeout(streamTimer);
      }
    }

    return { provider: "gemini", kind: "stream", stream: wrapGeminiStream() };
  }

  const directText = initialResponse.text?.trim();
  if (!directText) {
    throw new Error("Respons Gemini kosong.");
  }

  return { provider: "gemini", kind: "text", text: directText };
}

interface OpenAiToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

interface OpenAiChatResponse {
  choices?: Array<{
    message?: {
      role?: string;
      content?: string | null;
      tool_calls?: OpenAiToolCall[];
    };
  }>;
  error?: { message?: string };
}

async function runOpenAiCompatibleProvider(
  provider: "tokengateway" | "groq" | "openrouter",
  params: ProviderGenerationParams,
  apiKey: string,
  env: Record<string, string | undefined> = process.env
): Promise<ProviderGenerationResult> {
  const endpoint =
    provider === "tokengateway"
      ? resolveTokenGatewayEndpoint(env)
      : provider === "groq"
        ? "https://api.groq.com/openai/v1/chat/completions"
        : "https://openrouter.ai/api/v1/chat/completions";

  const model =
    provider === "tokengateway"
      ? env.TOKENGATEWAY_MODEL?.trim() || "deepseek-v4.1-flash-1017"
      : provider === "groq"
        ? env.GROQ_MODEL || "openai/gpt-oss-120b"
        : env.OPENROUTER_MODEL || "openrouter/free";

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };

  if (provider === "openrouter") {
    headers["HTTP-Referer"] =
      process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    headers["X-Title"] = "Orbit Study Analyst";
  }

  const openAiMessages: Array<Record<string, unknown>> = [
    { role: "system", content: params.systemInstruction },
    ...(params.contextIntroText.trim()
      ? [{ role: "user", content: params.contextIntroText }]
      : []),
    ...params.messages.map((m) => ({
      role: m.role,
      content: m.content.slice(0, 2000),
    })),
  ];

  // Langkah A: Cek tool calling (non-streamed)
  const initialAbort = new AbortController();
  const initialTimer = setTimeout(() => initialAbort.abort(), 28000);
  let firstJson: OpenAiChatResponse;
  try {
    const firstRes = await fetch(endpoint, {
      method: "POST",
      headers,
      signal: initialAbort.signal,
      body: JSON.stringify({
        model,
        messages: openAiMessages,
        ...(params.disableTools ? {} : { tools: toOpenAiTools(), tool_choice: "auto" }),
        temperature: params.temperature,
        max_tokens: params.maxOutputTokens,
        stream: false,
      }),
    });

    if (!firstRes.ok) {
      const errBody = await firstRes.text().catch(() => "");
      throw new Error(`${provider} HTTP ${firstRes.status}: ${errBody.slice(0, 200)}`);
    }
    firstJson = (await firstRes.json()) as OpenAiChatResponse;
  } finally {
    clearTimeout(initialTimer);
  }

  const assistantMsg = firstJson.choices?.[0]?.message;
  const toolCalls = assistantMsg?.tool_calls;

  if (Array.isArray(toolCalls) && toolCalls.length > 0) {
    const toolMessages: Array<Record<string, unknown>> = [
      ...openAiMessages,
      {
        role: "assistant",
        content: assistantMsg?.content || null,
        tool_calls: toolCalls,
      },
    ];

    for (const tc of toolCalls.slice(0, 3)) {
      let parsedArgs: Record<string, unknown> = {};
      try {
        parsedArgs = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
      } catch {
        parsedArgs = {};
      }
      const toolResult = await executeStudyTool(params.userId, tc.function?.name, parsedArgs);
      toolMessages.push({
        role: "tool",
        tool_call_id: tc.id,
        content: JSON.stringify(toolResult),
      });
    }

    const streamAbort = new AbortController();
    const streamTimer = setTimeout(() => streamAbort.abort(), 45000);
    let streamRes: Response;
    try {
      streamRes = await fetch(endpoint, {
        method: "POST",
        headers,
        signal: streamAbort.signal,
        body: JSON.stringify({
          model,
          messages: toolMessages,
          temperature: params.temperature,
          max_tokens: params.maxOutputTokens,
          stream: true,
        }),
      });
      if (!streamRes.ok || !streamRes.body) {
        clearTimeout(streamTimer);
        const errBody = await streamRes.text().catch(() => "");
        throw new Error(`${provider} stream HTTP ${streamRes.status}: ${errBody.slice(0, 200)}`);
      }
    } catch (err) {
      clearTimeout(streamTimer);
      throw err;
    }

    const bodyStream = streamRes.body;
    async function* wrapSse() {
      try {
        for await (const delta of readOpenAiSseStream(bodyStream)) {
          yield delta;
        }
      } finally {
        clearTimeout(streamTimer);
      }
    }

    return { provider, kind: "stream", stream: wrapSse() };
  }

  const directText = assistantMsg?.content?.trim();
  if (!directText) {
    throw new Error(`Respons ${provider} kosong.`);
  }

  return { provider, kind: "text", text: directText };
}

export async function runWithProviderFallback(
  providers: AiProviderId[],
  invoker: (provider: AiProviderId) => Promise<ProviderGenerationResult>
): Promise<ProviderGenerationResult> {
  const errors: string[] = [];

  for (const provider of providers) {
    try {
      return await invoker(provider);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push(`[${provider}] ${message}`);
      console.warn(`[StudyCoach Fallback] ${provider} gagal, mencoba provider berikutnya:`, message);
    }
  }

  throw new Error(errors.join(" | ") || "Tidak ada provider AI yang berhasil merespons.");
}

export async function generateWithAiFallback(
  params: ProviderGenerationParams,
  env: Record<string, string | undefined> = process.env
): Promise<ProviderGenerationResult> {
  const providers = getConfiguredProviders(env);
  if (providers.length === 0) {
    throw new Error("NO_PROVIDER_CONFIGURED");
  }

  return runWithProviderFallback(providers, async (provider) => {
    if (provider === "tokengateway") {
      return runOpenAiCompatibleProvider(
        "tokengateway",
        params,
        env.TOKENGATEWAY_API_KEY!.trim(),
        env
      );
    }
    if (provider === "gemini") {
      return runGeminiProvider(params, env.GEMINI_API_KEY!.trim());
    }
    if (provider === "groq") {
      return runOpenAiCompatibleProvider("groq", params, env.GROQ_API_KEY!.trim(), env);
    }
    return runOpenAiCompatibleProvider(
      "openrouter",
      params,
      env.OPENROUTER_API_KEY!.trim(),
      env
    );
  });
}

/**
 * Pemanggilan teks satu arah (tanpa tool & tanpa stream) dengan fallback provider
 * untuk tugas ringan seperti merangkum Memori Jangka Panjang pengguna.
 */
export async function generateSimpleTextWithAiFallback(
  params: {
    systemInstruction: string;
    userPrompt: string;
    temperature?: number;
    maxOutputTokens?: number;
  },
  env: Record<string, string | undefined> = process.env
): Promise<string> {
  const providers = getConfiguredProviders(env);
  if (providers.length === 0) {
    throw new Error("NO_PROVIDER_CONFIGURED");
  }

  const temperature = params.temperature ?? 0.2;
  const maxOutputTokens = params.maxOutputTokens ?? 1200;

  const result = await runWithProviderFallback(providers, async (provider) => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 15000);
    try {
      if (provider === "gemini") {
        const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY!.trim() });
        const model = env.GEMINI_MODEL || "gemini-3.5-flash-lite";
        const res = await ai.models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ text: params.userPrompt }] }],
          config: {
            systemInstruction: params.systemInstruction,
            temperature,
            maxOutputTokens,
            abortSignal: abort.signal,
          },
        });
        const text = res.text?.trim();
        if (!text) throw new Error("Gemini text kosong.");
        return { provider: "gemini", kind: "text", text };
      }

      const endpoint =
        provider === "tokengateway"
          ? resolveTokenGatewayEndpoint(env)
          : provider === "groq"
            ? "https://api.groq.com/openai/v1/chat/completions"
            : "https://openrouter.ai/api/v1/chat/completions";
      const model =
        provider === "tokengateway"
          ? env.TOKENGATEWAY_MODEL?.trim() || "deepseek-v4.1-flash-1017"
          : provider === "groq"
            ? env.GROQ_MODEL || "openai/gpt-oss-120b"
            : env.OPENROUTER_MODEL || "openrouter/free";

      const apiKey =
        provider === "tokengateway"
          ? env.TOKENGATEWAY_API_KEY
          : provider === "groq"
            ? env.GROQ_API_KEY
            : env.OPENROUTER_API_KEY;

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey!.trim()}`,
      };
      if (provider === "openrouter") {
        headers["HTTP-Referer"] =
          env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
        headers["X-Title"] = "Orbit Study Analyst";
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        signal: abort.signal,
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: params.systemInstruction },
            { role: "user", content: params.userPrompt },
          ],
          temperature,
          max_tokens: maxOutputTokens,
          stream: false,
        }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`${provider} HTTP ${res.status}: ${body.slice(0, 150)}`);
      }
      const data = (await res.json()) as OpenAiChatResponse;
      const text = data.choices?.[0]?.message?.content?.trim();
      if (!text) throw new Error(`Respons ${provider} kosong.`);
      return { provider, kind: "text", text };
    } finally {
      clearTimeout(timer);
    }
  });

  if (result.kind === "text") return result.text;
  let out = "";
  for await (const chunk of result.stream) out += chunk;
  return out;
}
