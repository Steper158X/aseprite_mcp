import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z, type ZodRawShape, type ZodType } from "zod";
import { toolError } from "./common.ts";

interface StoredAction {
  noun: string;
  action: string;
  name: string;
  shape: ZodRawShape;
  run: (args: Record<string, unknown>) => Promise<CallToolResult>;
}

const nouns = new Map<string, StoredAction[]>();

const NOUN_BLURB: Record<string, string> = {
  draw: "Paint or edit the active cel in one undo step. Colors are #RRGGBB or #RRGGBBAA. selection, scopeRect, or mask limits the edit. Follow rules://core. Pass action and the fields listed on action.",
  layer: "Add, delete, select, restack, or edit a layer in one undo step. Pass action and the fields listed on action.",
  frame: "Edit animation frames and tags in one undo step. Pass action and the fields listed on action.",
  sprite: "Inspect, create, open, save, or transform the sprite. Pass action and the fields listed on action.",
  cel: "Read or edit the selection and cels. Pass action and the fields listed on action.",
  palette: "Read or replace palette colors. Pass action and the fields listed on action.",
};

export function aliasDescription(noun: string, action: string): string {
  return `Deprecated alias of \`${noun}\` action="${action}". Same arguments. Prefer \`${noun}\`.`;
}

function asZod(field: unknown): ZodType {
  return field as ZodType;
}

function unwrap(field: ZodType): ZodType {
  const wrapped = field as ZodType & { unwrap?: () => ZodType };
  if (typeof wrapped.unwrap === "function") return unwrap(wrapped.unwrap());
  return field;
}

function sameSchema(left: ZodType, right: ZodType): boolean {
  try {
    return JSON.stringify(z.toJSONSchema(left)) === JSON.stringify(z.toJSONSchema(right));
  } catch {
    return false;
  }
}

function requiredKeys(shape: ZodRawShape): string[] {
  const keys: string[] = [];
  for (const [key, field] of Object.entries(shape)) {
    if (!asZod(field).safeParse(undefined).success) keys.push(key);
  }
  return keys;
}

export function registerAction<Shape extends ZodRawShape>(
  server: McpServer,
  spec: {
    noun: string;
    action: string;
    name: string;
    shape: Shape;
    run: (args: z.infer<z.ZodObject<Shape>>) => Promise<CallToolResult>;
  },
): void {
  const list = nouns.get(spec.noun) ?? [];
  if (list.some((item) => item.action === spec.action || item.name === spec.name)) {
    throw new Error(`Duplicate ${spec.noun} action "${spec.action}" (${spec.name})`);
  }
  list.push({
    noun: spec.noun,
    action: spec.action,
    name: spec.name,
    shape: spec.shape,
    run: spec.run as (args: Record<string, unknown>) => Promise<CallToolResult>,
  });
  nouns.set(spec.noun, list);

  const schema = z.object(spec.shape);
  server.registerTool(
    spec.name,
    {
      description: aliasDescription(spec.noun, spec.action),
      inputSchema: z.object({}).passthrough(),
    },
    async (raw) => {
      const parsed = schema.safeParse(raw);
      if (!parsed.success) return toolError(new Error(parsed.error.message));
      return spec.run(parsed.data);
    },
  );
}

export function registerNounTools(server: McpServer): void {
  const entries = [...nouns.entries()];
  nouns.clear();
  for (const [noun, actions] of entries) {
    const actionNames = actions.map((item) => item.action);
    const guide = actions
      .map((item) => `${item.action} (${item.name}): ${requiredKeys(item.shape).join("+") || "none"}`)
      .join("; ");
    const shape: Record<string, ZodType> = {
      action: z.enum(actionNames as [string, ...string[]]).describe(guide),
    };
    for (const item of actions) {
      for (const [key, field] of Object.entries(item.shape)) {
        const inner = unwrap(asZod(field));
        const existing = shape[key];
        if (!existing) {
          shape[key] = inner.optional();
        } else if (!sameSchema(unwrap(existing), inner)) {
          shape[key] = z.union([unwrap(existing), inner]).optional();
        }
      }
    }
    const schema = z.object(shape);
    server.registerTool(
      noun,
      {
        description: NOUN_BLURB[noun] ?? `Grouped ${noun} actions. Pass action and the fields listed on action.`,
        inputSchema: schema,
      },
      async (raw) => {
        const parsed = schema.safeParse(raw);
        if (!parsed.success) return toolError(new Error(parsed.error.message));
        const args = parsed.data as { action: string } & Record<string, unknown>;
        const action = actions.find((item) => item.action === args.action);
        if (!action) return toolError(new Error(`Unknown ${noun} action "${args.action}"`));
        const { action: _action, ...rest } = args;
        const checked = z.object(action.shape).safeParse(rest);
        if (!checked.success) return toolError(new Error(checked.error.message));
        return action.run(checked.data);
      },
    );
  }
}
