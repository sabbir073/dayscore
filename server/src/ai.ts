/**
 * The AI helper for features that may use a model (doctor-visit questions, food photo). Keys come only from the admin's
 * "AI provider" integration (owner rule 2026-12-09): with no key every caller gets null and uses its built-in fallback.
 * Only what the user typed or picked for that request is sent; nothing from their profile is added.
 */
import { Injectable, Logger } from '@nestjs/common';
import { Integrations } from './integrations';

export type AiImage = { mime: string; base64: string };
export type AiAsk = { system: string; text: string; images?: AiImage[]; schema?: Record<string, unknown>; maxTokens?: number; cacheSystem?: boolean };

const DEFAULT_MODEL = 'claude-opus-5-5';
const API = 'https://api.anthropic.com/v1/messages';

@Injectable()
export class Ai {
  private log = new Logger('Ai');
  constructor(private ints: Integrations) {}

  async ready() {
    const c = await this.ints.get('ai');
    return !!c?.ready && (!c.values.provider || /anthropic|claude/i.test(c.values.provider));
  }

  /** Text (or parsed JSON when a schema is given) from the model, or null when AI is off, refused or failed. */
  async ask<T = string>(q: AiAsk): Promise<T | null> {
    const c = await this.ints.get('ai');
    if (!c?.ready || (c.values.provider && !/anthropic|claude/i.test(c.values.provider))) return null;
    const content = [
      ...(q.images ?? []).map((i) => ({ type: 'image', source: { type: 'base64', media_type: i.mime, data: i.base64 } })),
      { type: 'text', text: q.text },
    ];
    const body: Record<string, unknown> = {
      model: c.values.model?.trim() || DEFAULT_MODEL,
      max_tokens: q.maxTokens ?? 2000,
      // A long fixed system text (such as the food list) is cached between requests.
      system: q.cacheSystem ? [{ type: 'text', text: q.system, cache_control: { type: 'ephemeral' } }] : q.system,
      messages: [{ role: 'user', content }],
      output_config: { effort: 'low', ...(q.schema ? { format: { type: 'json_schema', schema: q.schema } } : {}) },
    };
    try {
      const r = await fetch(API, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': c.values.apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(45_000),
      });
      const j = (await r.json().catch(() => ({}))) as { stop_reason?: string; content?: { type: string; text?: string }[]; error?: { message?: string } };
      if (!r.ok) { this.log.warn(`AI request failed: ${r.status} ${j.error?.message ?? ''}`); return null; }
      if (j.stop_reason === 'refusal' || j.stop_reason === 'max_tokens') return null;
      const text = (j.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('').trim();
      if (!text) return null;
      if (!q.schema) return text as T;
      try { return JSON.parse(text) as T; } catch { return null; }
    } catch (e) {
      this.log.warn(`AI request error: ${(e as Error).message}`);
      return null;
    }
  }
}
