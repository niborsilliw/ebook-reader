import { NextResponse } from "next/server";
import type { Json } from "@/lib/database.types";
import { createUIMessageStream, createUIMessageStreamResponse, streamText } from "ai";
import { mistral } from "@ai-sdk/mistral";
import { z } from "zod";
import { createClient, getUserId } from "@/lib/supabase/server";
import { embedTexts } from "@/lib/mistral";
import { buildRetrievalQuery, retrieveSources, type MatchRow } from "@/lib/rag/retrieve";
import { buildPrompt, citationsFor, conversationTitle, HISTORY_MESSAGES, promptMode } from "@/lib/rag/prompt";
import { toCitation } from "@/lib/rag/types";
import { wantsSearch, webPagesOf, webSearchOptions } from "@/lib/rag/web-search";
import type { WebPage } from "@/lib/cite/bibtex";
import type { ChatUIMessage } from "@/lib/chat/types";
import { chatErrorMessage, upstreamStatus } from "@/lib/chat/errors";
import { getStrings } from "@/lib/i18n/server";
import { PASSAGE_MAX_CHARS, splitPassage } from "@/lib/chat/passage";
import { DAILY_QUESTIONS, startOfLondonDay } from "@/lib/chat/allowance";

export const maxDuration = 60;

const CHAT_MODEL = process.env.MISTRAL_CHAT_MODEL || "mistral-medium-latest";
const PROMPT_MODE = promptMode(process.env.CHAT_PROMPT_MODE);
// The companion can search the web when the reader asks for outside context.
const WEB_SEARCH = PROMPT_MODE === "companion" && Boolean(process.env.EXA_API_KEY);

const Body = z.object({
  bookId: z.uuid(),
  conversationId: z.uuid().nullish(),
  // The question, with any passage the reader selected quoted before it.
  message: z.string().trim().min(1).max(4000 + PASSAGE_MAX_CHARS + 10),
  currentHref: z.string().max(1000).nullish(),
});

export async function POST(request: Request) {
  const t = await getStrings();
  const supabase = await createClient();
  if (!(await getUserId(supabase))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { bookId, message, currentHref } = parsed.data;
  let conversationId = parsed.data.conversationId ?? null;
  const { passage, question } = splitPassage(message);

  // Everything below runs as the user, so RLS scopes books, chunks,
  // conversations and messages to their own.
  const { data: book } = await supabase.from("books").select("id, title, status").eq("id", bookId).maybeSingle();
  if (!book) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (book.status !== "ready") {
    return NextResponse.json({ error: t.stillIndexingShort }, { status: 409 });
  }
  const bookTitle = book.title ?? "this book";

  // Daily allowance: count today's questions (RLS limits the count to this reader).
  const { count: askedToday } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("role", "user")
    .gte("created_at", startOfLondonDay().toISOString());
  if ((askedToday ?? 0) >= DAILY_QUESTIONS) {
    return NextResponse.json({ error: t.dailyLimit(DAILY_QUESTIONS) }, { status: 429 });
  }

  let history: { role: "user" | "assistant"; content: string }[] = [];
  if (conversationId) {
    const { data: conversation } = await supabase
      .from("conversations")
      .select("id")
      .eq("id", conversationId)
      .eq("book_id", bookId)
      .maybeSingle();
    if (!conversation) return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    const { data: rows } = await supabase
      .from("messages")
      .select("role, content")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(HISTORY_MESSAGES);
    history = (rows ?? []).reverse().map((r) => ({ role: r.role as "user" | "assistant", content: r.content }));
  }

  // Retrieve before writing anything, so a Mistral/DB failure leaves no
  // half-created conversation or unanswered message behind.
  let sources;
  try {
    const lastAsked = history.filter((m) => m.role === "user").at(-1)?.content;
    const previousQuestion = lastAsked === undefined ? undefined : splitPassage(lastAsked).question;
    sources = await retrieveSources(
      {
        embedQuery: async (text) => (await embedTexts([text]))[0],
        matchChunks: async (id, embedding, k) => {
          const { data, error } = await supabase.rpc("match_chunks", {
            p_book_id: id,
            p_embedding: JSON.stringify(embedding),
            p_k: k,
          });
          if (error) throw new Error(`match_chunks: ${error.message}`);
          return (data ?? []) as MatchRow[];
        },
      },
      {
        bookId,
        // The selected passage is the best guide to where in the book the reader is asking about.
        query: passage ? `${passage}\n${question}` : buildRetrievalQuery(question, previousQuestion),
        currentHref,
      },
    );
  } catch (err) {
    console.error("chat retrieval failed", (err as Error).message);
    const rateLimited = upstreamStatus(err) === 429;
    return NextResponse.json(
      { error: rateLimited ? chatErrorMessage(err, t) : t.searchFailed },
      { status: rateLimited ? 503 : 502 },
    );
  }

  let createdTitle: string | null = null;
  if (!conversationId) {
    createdTitle = conversationTitle(question);
    const { data: created, error } = await supabase
      .from("conversations")
      .insert({ book_id: bookId, title: createdTitle })
      .select("id")
      .single();
    if (error || !created) return NextResponse.json({ error: "Could not start a conversation" }, { status: 500 });
    conversationId = created.id;
  }

  const { error: userMsgError } = await supabase
    .from("messages")
    .insert({ conversation_id: conversationId, role: "user", content: message });
  if (userMsgError) return NextResponse.json({ error: "Could not save your message" }, { status: 500 });

  const lastReply = history.filter((m) => m.role === "assistant").at(-1)?.content;
  const prompt = buildPrompt({ bookTitle, sources, history, question: message, mode: PROMPT_MODE, webSearch: WEB_SEARCH });
  const convId = conversationId;

  const stream = createUIMessageStream<ChatUIMessage>({
    execute: async ({ writer }) => {
      if (createdTitle) {
        writer.write({ type: "data-conversation", data: { id: convId, title: createdTitle }, transient: true });
      }
      writer.write({ type: "data-citations", data: sources.map(toCitation) });

      const webPages: WebPage[] = [];
      const result = streamText({
        model: mistral(CHAT_MODEL),
        system: prompt.system,
        messages: prompt.messages,
        temperature: PROMPT_MODE === "grounded" ? 0.2 : 0.6,
        ...(WEB_SEARCH && webSearchOptions({ force: wantsSearch(question, lastReply) })),
        // Each search's pages go to the reader as they arrive (to cite them)
        // and are saved with the answer.
        onStepFinish: (step) => {
          const pages = webPagesOf(step.toolResults);
          if (!pages.length) return;
          webPages.push(...pages);
          writer.write({ type: "data-web-sources", data: pages });
        },
      });
      writer.merge(result.toUIMessageStream<ChatUIMessage>());

      // Persist once the full answer is known; the stream stays open until then.
      // `text` is only the last step's; a step before a search may have
      // written a line too, and the reader saw it.
      const steps = await result.steps;
      const text = steps.map((step) => step.text).join("");
      // What this answer cost: tokens across every step, and how many web searches ran.
      const usage = await result.totalUsage;
      const searches = steps.reduce((n, step) => n + (step.toolResults?.length ?? 0), 0);
      const [{ error: saveError }] = await Promise.all([
        supabase.from("messages").insert({
          conversation_id: convId,
          role: "assistant",
          content: text,
          citations: citationsFor(text, sources),
          web_sources: webPages.length ? (webPages as unknown as Json) : null,
          model: CHAT_MODEL,
          input_tokens: usage.inputTokens ?? null,
          output_tokens: usage.outputTokens ?? null,
          web_searches: searches,
        }),
        supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId),
      ]);
      if (saveError) console.error("save assistant message failed", saveError.message);
    },
    onError: (err) => {
      console.error("chat stream failed", err instanceof Error ? err.message : err);
      return chatErrorMessage(err, t);
    },
  });

  return createUIMessageStreamResponse({ stream });
}
