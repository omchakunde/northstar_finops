export interface CostRowLike {
  provider: string;
  service: string;
  account_id: string;
  billing_account_id: string;
  region: string;
  resource_id: string;
  cost_category: string;
  cost_subcategory: string;
  charge_type: string;
  usage_unit: string;
  marketplace: number | boolean;
  amount: number;
  accrued_at: string;
  tags: Record<string, string>;
}

type TokenType =
  | "IDENT"
  | "STRING"
  | "NUMBER"
  | "OP"
  | "LPAREN"
  | "RPAREN"
  | "COMMA"
  | "EOF";

interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

const KEYWORDS = new Set(["AND", "OR", "NOT", "IN", "LIKE", "IS", "NULL"]);

export function tokenizeVql(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "LPAREN", value: "(", pos: i++ });
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "RPAREN", value: ")", pos: i++ });
      continue;
    }
    if (ch === ",") {
      tokens.push({ type: "COMMA", value: ",", pos: i++ });
      continue;
    }
    if (ch === "'" || ch === '"') {
      const quote = ch;
      const start = i++;
      let val = "";
      while (i < len) {
        if (input[i] === "\\" && i + 1 < len) {
          val += input[i + 1];
          i += 2;
        } else if (input[i] === quote) {
          if (i + 1 < len && input[i + 1] === quote) {
            val += quote;
            i += 2;
          } else {
            i++;
            break;
          }
        } else {
          val += input[i++];
        }
      }
      tokens.push({ type: "STRING", value: val, pos: start });
      continue;
    }
    if (input.slice(i, i + 3) === "!~*") {
      tokens.push({ type: "OP", value: "!~*", pos: i });
      i += 3;
      continue;
    }
    if (input.slice(i, i + 2) === "~*") {
      tokens.push({ type: "OP", value: "~*", pos: i });
      i += 2;
      continue;
    }
    if (input.slice(i, i + 2) === "!=" || input.slice(i, i + 2) === "<>") {
      tokens.push({ type: "OP", value: "!=", pos: i });
      i += 2;
      continue;
    }
    if (ch === "=") {
      tokens.push({ type: "OP", value: "=", pos: i++ });
      continue;
    }
    if (/[0-9]/.test(ch)) {
      const start = i;
      while (i < len && /[0-9.]/.test(input[i])) i++;
      tokens.push({ type: "NUMBER", value: input.slice(start, i), pos: start });
      continue;
    }
    if (/[a-zA-Z_*]/.test(ch)) {
      const start = i;
      while (i < len && /[a-zA-Z0-9_.*:-]/.test(input[i])) i++;
      const word = input.slice(start, i);
      tokens.push({ type: "IDENT", value: word, pos: start });
      continue;
    }
    throw new Error(`Unexpected character '${ch}' at position ${i}`);
  }
  tokens.push({ type: "EOF", value: "", pos: len });
  return tokens;
}

export type VqlNode =
  | { type: "TRUE" }
  | { type: "AND"; left: VqlNode; right: VqlNode }
  | { type: "OR"; left: VqlNode; right: VqlNode }
  | { type: "NOT"; inner: VqlNode }
  | { type: "CMP"; field: string; op: string; value: string }
  | { type: "IN"; field: string; negated: boolean; values: string[] }
  | {
      type: "TAG_TUPLE_IN";
      negated: boolean;
      pairs: Array<[string, string]>;
    };

class VqlParser {
  private pos = 0;
  constructor(private readonly tokens: Token[]) {}

  private peek(): Token {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  private isKeyword(kw: string): boolean {
    const t = this.peek();
    return t.type === "IDENT" && t.value.toUpperCase() === kw;
  }

  parse(): VqlNode {
    if (this.peek().type === "EOF") return { type: "TRUE" };
    const node = this.parseOr();
    if (this.peek().type !== "EOF") {
      throw new Error(
        `Unexpected token '${this.peek().value}' at position ${this.peek().pos}`
      );
    }
    return node;
  }

  private parseOr(): VqlNode {
    let left = this.parseAnd();
    while (this.isKeyword("OR")) {
      this.consume();
      const right = this.parseAnd();
      left = { type: "OR", left, right };
    }
    return left;
  }

  private parseAnd(): VqlNode {
    let left = this.parseNot();
    while (this.isKeyword("AND")) {
      this.consume();
      const right = this.parseNot();
      left = { type: "AND", left, right };
    }
    return left;
  }

  private parseNot(): VqlNode {
    if (this.isKeyword("NOT")) {
      this.consume();
      return { type: "NOT", inner: this.parseNot() };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): VqlNode {
    const t = this.peek();
    if (t.type === "LPAREN") {
      // Check for (tags.name, tags.value) IN (('k','v'), ...)
      if (
        this.tokens[this.pos + 1]?.type === "IDENT" &&
        this.tokens[this.pos + 2]?.type === "COMMA"
      ) {
        this.consume(); // (
        const f1 = this.consume().value;
        this.consume(); // ,
        const f2 = this.consume().value;
        if (this.peek().type !== "RPAREN") {
          throw new Error(`Expected ')' after tuple fields at ${this.peek().pos}`);
        }
        this.consume(); // )
        if (
          f1.toLowerCase() !== "tags.name" ||
          f2.toLowerCase() !== "tags.value"
        ) {
          throw new Error(`Only (tags.name, tags.value) tuple is supported`);
        }
        let negated = false;
        if (this.isKeyword("NOT")) {
          negated = true;
          this.consume();
        }
        if (!this.isKeyword("IN")) {
          throw new Error(`Expected IN after tag tuple at ${this.peek().pos}`);
        }
        this.consume();
        if (this.peek().type !== "LPAREN") {
          throw new Error(`Expected '(' after IN at ${this.peek().pos}`);
        }
        this.consume();
        const pairs: Array<[string, string]> = [];
        while (this.peek().type !== "RPAREN") {
          if (this.peek().type !== "LPAREN") {
            throw new Error(`Expected '(' for tag tuple pair at ${this.peek().pos}`);
          }
          this.consume();
          const k = this.parseLiteral();
          if (this.peek().type !== "COMMA") {
            throw new Error(`Expected ',' in tag tuple pair at ${this.peek().pos}`);
          }
          this.consume();
          const v = this.parseLiteral();
          if (this.peek().type !== "RPAREN") {
            throw new Error(`Expected ')' after tag tuple pair at ${this.peek().pos}`);
          }
          this.consume();
          pairs.push([k, v]);
          if (this.peek().type === "COMMA") this.consume();
          else break;
        }
        if (this.peek().type !== "RPAREN") {
          throw new Error(`Expected ')' closing IN list at ${this.peek().pos}`);
        }
        this.consume();
        return { type: "TAG_TUPLE_IN", negated, pairs };
      }

      this.consume(); // (
      const inner = this.parseOr();
      if (this.peek().type !== "RPAREN") {
        throw new Error(`Expected ')' at position ${this.peek().pos}`);
      }
      this.consume();
      return inner;
    }

    if (t.type !== "IDENT" || KEYWORDS.has(t.value.toUpperCase())) {
      throw new Error(`Expected field name at position ${t.pos}`);
    }
    const field = this.consume().value.toLowerCase();

    let negated = false;
    if (this.isKeyword("NOT")) {
      negated = true;
      this.consume();
    }

    if (this.isKeyword("IN")) {
      this.consume();
      if (this.peek().type !== "LPAREN") {
        throw new Error(`Expected '(' after IN at position ${this.peek().pos}`);
      }
      this.consume();
      const values: string[] = [];
      while (this.peek().type !== "RPAREN" && this.peek().type !== "EOF") {
        values.push(this.parseLiteral());
        if (this.peek().type === "COMMA") this.consume();
        else break;
      }
      if (this.peek().type !== "RPAREN") {
        throw new Error(`Expected ')' closing IN list at position ${this.peek().pos}`);
      }
      this.consume();
      return { type: "IN", field, negated, values };
    }

    if (this.isKeyword("LIKE")) {
      this.consume();
      const val = this.parseLiteral();
      return {
        type: "CMP",
        field,
        op: negated ? "NOT_LIKE" : "LIKE",
        value: val,
      };
    }

    if (this.isKeyword("IS")) {
      this.consume();
      let isNot = false;
      if (this.isKeyword("NOT")) {
        isNot = true;
        this.consume();
      }
      if (!this.isKeyword("NULL")) {
        throw new Error(`Expected NULL after IS at ${this.peek().pos}`);
      }
      this.consume();
      return {
        type: "CMP",
        field,
        op: isNot ? "IS_NOT_NULL" : "IS_NULL",
        value: "",
      };
    }

    const opTok = this.peek();
    if (opTok.type !== "OP") {
      throw new Error(
        `Expected operator (=, !=, IN, LIKE, ~*) after '${field}' at position ${opTok.pos}`
      );
    }
    const op = this.consume().value;
    const val = this.parseLiteral();
    return { type: "CMP", field, op, value: val };
  }

  private parseLiteral(): string {
    const t = this.peek();
    if (t.type === "STRING" || t.type === "NUMBER" || t.type === "IDENT") {
      return this.consume().value;
    }
    throw new Error(`Expected string or number literal at position ${t.pos}`);
  }
}

export function parseVql(query?: string | null): VqlNode {
  const trimmed = (query ?? "").trim();
  if (!trimmed) return { type: "TRUE" };
  const tokens = tokenizeVql(trimmed);
  return new VqlParser(tokens).parse();
}

export function validateVql(query?: string | null): {
  valid: boolean;
  error?: string;
} {
  try {
    parseVql(query);
    return { valid: true };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function normalizeFlex(s: string): string {
  return s.toLowerCase().replace(/[\s\-_.,:/]+/g, "");
}

function likeToRegex(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/%/g, ".*")
    .replace(/_/g, ".");
  return new RegExp(`^${escaped}$`, "i");
}

function matchScalar(actual: string, op: string, expected: string): boolean {
  if (expected === "*" && (op === "=" || op === "LIKE")) return true;
  if (op === "=") return actual.toLowerCase() === expected.toLowerCase();
  if (op === "!=") return actual.toLowerCase() !== expected.toLowerCase();
  if (op === "LIKE") return likeToRegex(expected).test(actual);
  if (op === "NOT_LIKE") return !likeToRegex(expected).test(actual);
  if (op === "~*") return normalizeFlex(actual).includes(normalizeFlex(expected));
  if (op === "!~*") return !normalizeFlex(actual).includes(normalizeFlex(expected));
  if (op === "IS_NULL") return actual === "";
  if (op === "IS_NOT_NULL") return actual !== "";
  return false;
}

function getFieldValue(row: CostRowLike, field: string): string | null {
  switch (field) {
    case "costs.provider":
      return row.provider;
    case "costs.service":
      return row.service;
    case "costs.account_id":
      return row.account_id;
    case "costs.provider_account_id":
      return row.billing_account_id;
    case "costs.region":
      return row.region;
    case "costs.resource_id":
      return row.resource_id;
    case "costs.category":
      return row.cost_category;
    case "costs.subcategory":
      return row.cost_subcategory;
    case "costs.charge_type":
      return row.charge_type;
    case "costs.usage_unit":
      return row.usage_unit;
    case "costs.marketplace":
      return row.marketplace ? "true" : "false";
    case "costs.allocation":
      return "1.0";
    default:
      return null;
  }
}

export function evaluateVql(
  node: VqlNode,
  row: CostRowLike,
  resolvedTags?: Record<string, string>
): boolean {
  const tags = resolvedTags ?? row.tags;

  switch (node.type) {
    case "TRUE":
      return true;
    case "AND":
      // Special VQL semantics: (tags.name = 'X' AND tags.value = 'Y') binds the key X to value Y!
      if (
        node.left.type === "CMP" &&
        node.left.field === "tags.name" &&
        node.left.op === "=" &&
        (node.right.type === "CMP" || node.right.type === "IN") &&
        node.right.field === "tags.value"
      ) {
        const key = node.left.value;
        const val = tags[key];
        if (val === undefined) {
          if (node.right.type === "CMP" && node.right.op === "IS_NULL") {
            return true;
          }
          return false;
        }
        if (node.right.type === "CMP") {
          return matchScalar(val, node.right.op, node.right.value);
        }
        const hit = node.right.values.some(
          (v) => v.toLowerCase() === val.toLowerCase()
        );
        return node.right.negated ? !hit : hit;
      }
      return (
        evaluateVql(node.left, row, tags) && evaluateVql(node.right, row, tags)
      );
    case "OR":
      return (
        evaluateVql(node.left, row, tags) || evaluateVql(node.right, row, tags)
      );
    case "NOT":
      return !evaluateVql(node.inner, row, tags);
    case "TAG_TUPLE_IN": {
      const allMatch = node.pairs.every(([k, v]) => {
        const actual = tags[k];
        return actual !== undefined && actual.toLowerCase() === v.toLowerCase();
      });
      return node.negated ? !allMatch : allMatch;
    }
    case "IN": {
      if (node.field === "tags.name") {
        const keys = Object.keys(tags);
        const hit = keys.some((k) =>
          node.values.some((v) => v.toLowerCase() === k.toLowerCase())
        );
        return node.negated ? !hit : hit;
      }
      if (node.field === "tags.value") {
        const vals = Object.values(tags);
        const hit = vals.some((val) =>
          node.values.some((v) => v.toLowerCase() === val.toLowerCase())
        );
        return node.negated ? !hit : hit;
      }
      const actual = getFieldValue(row, node.field);
      if (actual === null) return false;
      const hit = node.values.some(
        (v) => v === "*" || v.toLowerCase() === actual.toLowerCase()
      );
      return node.negated ? !hit : hit;
    }
    case "CMP": {
      if (node.field === "costs.allocation") return true;
      if (node.field === "tags.name") {
        if (node.op === "IS_NULL") return Object.keys(tags).length === 0;
        if (node.op === "IS_NOT_NULL") return Object.keys(tags).length > 0;
        const keys = Object.keys(tags);
        return keys.some((k) => matchScalar(k, node.op, node.value));
      }
      if (node.field === "tags.value") {
        if (node.op === "IS_NULL") return Object.keys(tags).length === 0;
        const vals = Object.values(tags);
        return vals.some((v) => matchScalar(v, node.op, node.value));
      }
      const actual = getFieldValue(row, node.field);
      if (actual === null) return false;
      return matchScalar(actual, node.op, node.value);
    }
  }
}

export function extractAllocationWeight(query?: string | null): number {
  const m = (query ?? "").match(/costs\.allocation\s*=\s*([0-9]+(?:\.[0-9]+)?)/i);
  if (!m) return 1.0;
  const num = Number(m[1]);
  return Number.isFinite(num) && num >= 0 ? num : 1.0;
}
