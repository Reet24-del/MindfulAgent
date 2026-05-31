// ============================================================================
// MindfulAgent - Mental Health Wellness Backend
// ============================================================================
// A production-quality Express.js server that serves as the backend for the
// MindfulAgent wellness companion app. Features include:
//   - JSONL-based local data storage (mood logs, gratitude journal, etc.)
//   - In-memory SQL-like query engine for analytics
//   - Gemini LLM integration for empathetic, data-driven responses
//   - RESTful API endpoints for the frontend dashboard
// ============================================================================

import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 3001;
const DATA_DIR = path.resolve(__dirname, '..', 'personal_data');
const CONFIG_DIR = path.resolve(__dirname, '..', 'config');
const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = 'llama-3.3-70b-versatile';

// Ensure the data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// ---------------------------------------------------------------------------
// Express App Setup
// ---------------------------------------------------------------------------

const app = express();

// Middleware
app.use(cors()); // Allow all origins for development
app.use(express.json({ limit: '1mb' }));

// Request logging middleware — log every incoming request with a timestamp
app.use((req, _res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.url}`);
  next();
});

// ============================================================================
// DATA LAYER — JSONL File Helpers
// ============================================================================

/**
 * Reads a JSONL file from the personal_data directory and returns an array
 * of parsed JSON objects. Returns an empty array if the file doesn't exist.
 *
 * @param {string} filename - Name of the .jsonl file (e.g. "mood_logs.jsonl")
 * @returns {Array<Object>} Parsed records
 */
function readJsonlFile(filename) {
  // Normalise: accept "mood_logs" or "mood_logs.jsonl"
  const normalized = filename.endsWith('.jsonl') ? filename : `${filename}.jsonl`;
  const filePath = path.join(DATA_DIR, normalized);

  if (!fs.existsSync(filePath)) {
    return [];
  }

  const content = fs.readFileSync(filePath, 'utf-8').trim();
  if (!content) return [];

  return content
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line, idx) => {
      try {
        return JSON.parse(line);
      } catch (err) {
        console.warn(`Warning: failed to parse line ${idx + 1} in ${normalized}: ${err.message}`);
        return null;
      }
    })
    .filter(Boolean);
}

/**
 * Appends a single JSON record as a new line in a JSONL file.
 *
 * @param {string} filename - Name of the .jsonl file
 * @param {Object} record  - The object to append
 */
function appendJsonlFile(filename, record) {
  const normalized = filename.endsWith('.jsonl') ? filename : `${filename}.jsonl`;
  const filePath = path.join(DATA_DIR, normalized);
  fs.appendFileSync(filePath, JSON.stringify(record) + '\n', 'utf-8');
}

// ============================================================================
// SCHEMA — Table Metadata
// ============================================================================

/**
 * Returns the hardcoded schema for all known wellness data tables.
 * This mirrors what would be defined in local_agent_data.yaml.
 */
function getSchema() {
  // Attempt to read from YAML config first; fall back to hardcoded schema
  const yamlPath = path.join(CONFIG_DIR, 'local_agent_data.yaml');
  if (fs.existsSync(yamlPath)) {
    try {
      const yamlContent = fs.readFileSync(yamlPath, 'utf-8');
      // Very basic YAML parsing is fragile — use the hardcoded schema instead
      // unless a proper YAML parser is installed.
      console.log('Found local_agent_data.yaml — using hardcoded schema as fallback.');
    } catch {
      // Ignore read errors
    }
  }

  return {
    tables: [
      {
        name: 'mood_logs',
        description: 'Daily mood check-in records',
        columns: [
          { name: 'id', type: 'string', description: 'Unique identifier' },
          { name: 'timestamp', type: 'datetime', description: 'When the entry was recorded' },
          { name: 'date', type: 'date', description: 'Calendar date (YYYY-MM-DD)' },
          { name: 'mood_score', type: 'number', description: 'Mood rating 1-10' },
          { name: 'stress_level', type: 'number', description: 'Stress level 1-10' },
          { name: 'sleep_hours', type: 'number', description: 'Hours of sleep' },
          { name: 'energy_level', type: 'number', description: 'Energy level 1-10' },
          { name: 'activities', type: 'string', description: 'Comma-separated activities' },
          { name: 'notes', type: 'string', description: 'Free-text notes' },
        ],
      },
      {
        name: 'gratitude_journal',
        description: 'Gratitude journal entries',
        columns: [
          { name: 'id', type: 'string', description: 'Unique identifier' },
          { name: 'timestamp', type: 'datetime', description: 'When the entry was recorded' },
          { name: 'date', type: 'date', description: 'Calendar date (YYYY-MM-DD)' },
          { name: 'what_happened', type: 'string', description: 'What the user is grateful for' },
          { name: 'why_grateful', type: 'string', description: 'Why it matters' },
          { name: 'mood_at_time', type: 'number', description: 'Mood when writing (1-10)' },
        ],
      },
      {
        name: 'wellness_goals',
        description: 'Wellness goals and progress tracking',
        columns: [
          { name: 'id', type: 'string', description: 'Unique identifier' },
          { name: 'created_at', type: 'datetime', description: 'When the goal was created' },
          { name: 'category', type: 'string', description: 'Goal category (sleep, exercise, mindfulness, etc.)' },
          { name: 'description', type: 'string', description: 'Goal description' },
          { name: 'target_value', type: 'number', description: 'Numeric target' },
          { name: 'current_value', type: 'number', description: 'Current progress' },
          { name: 'status', type: 'string', description: 'active, completed, paused' },
        ],
      },
    ],
  };
}

// ============================================================================
// SQL-LIKE QUERY ENGINE (regex-based)
// ============================================================================
// A lightweight, in-memory SQL engine that parses basic SELECT statements
// and executes them against the JSONL data files. This is intentionally
// simple — it handles common analytical queries but not full SQL.
// ============================================================================

/**
 * Main entry point: parse and execute a SQL SELECT statement.
 *
 * @param {string} sql - The SQL query string
 * @returns {{ data: Array<Object>, columns: string[] }}
 */
function executeQuery(sql) {
  const trimmed = sql.trim().replace(/;$/, '');

  // Only SELECT queries are supported
  if (!/^SELECT\s/i.test(trimmed)) {
    throw new Error('Only SELECT queries are supported.');
  }

  const parsed = parseSql(trimmed);
  const rows = loadTableData(parsed.table);
  let result = [...rows]; // work on a copy

  // 1. Apply WHERE filters
  if (parsed.where) {
    result = result.filter((row) => evaluateWhere(row, parsed.where));
  }

  // 2. Apply GROUP BY + aggregates
  if (parsed.groupBy) {
    result = applyGroupBy(result, parsed.groupBy, parsed.columns);
  }

  // 3. Apply ORDER BY
  if (parsed.orderBy) {
    result = applyOrderBy(result, parsed.orderBy);
  }

  // 4. Apply LIMIT
  if (parsed.limit != null) {
    result = result.slice(0, parsed.limit);
  }

  // 5. Apply column projection (only when not using aggregates without GROUP BY)
  const hasAggregates = parsed.columns.some((c) => c.aggregate);
  if (hasAggregates && !parsed.groupBy) {
    // Aggregate across the entire result set
    result = [computeAggregateRow(result, parsed.columns)];
  } else if (!hasAggregates && !parsed.groupBy) {
    // Simple column projection
    result = projectColumns(result, parsed.columns);
  }

  // Determine column names from results
  const columns =
    result.length > 0 ? Object.keys(result[0]) : parsed.columns.map((c) => c.alias || c.name);

  return { data: result, columns };
}

// ---------------------------------------------------------------------------
// SQL Parser
// ---------------------------------------------------------------------------

/**
 * Parses a SQL SELECT statement into a structured object.
 *
 * @param {string} sql
 * @returns {Object} Parsed query descriptor
 */
function parseSql(sql) {
  // Normalise whitespace (but preserve strings)
  const normalized = sql.replace(/\s+/g, ' ').trim();

  // ---- Extract LIMIT ----
  let limit = null;
  let working = normalized;
  const limitMatch = working.match(/\bLIMIT\s+(\d+)\s*$/i);
  if (limitMatch) {
    limit = parseInt(limitMatch[1], 10);
    working = working.slice(0, limitMatch.index).trim();
  }

  // ---- Extract ORDER BY ----
  let orderBy = null;
  const orderMatch = working.match(/\bORDER\s+BY\s+(.+?)$/i);
  if (orderMatch) {
    const parts = orderMatch[1].trim().split(',').map((p) => {
      const tokens = p.trim().split(/\s+/);
      return {
        column: tokens[0],
        direction: (tokens[1] || 'ASC').toUpperCase(),
      };
    });
    orderBy = parts;
    working = working.slice(0, orderMatch.index).trim();
  }

  // ---- Extract GROUP BY ----
  let groupBy = null;
  const groupMatch = working.match(/\bGROUP\s+BY\s+(.+?)$/i);
  if (groupMatch) {
    groupBy = groupMatch[1].trim().split(',').map((g) => g.trim());
    working = working.slice(0, groupMatch.index).trim();
  }

  // ---- Extract WHERE ----
  let whereClause = null;
  const whereMatch = working.match(/\bWHERE\s+(.+)$/i);
  if (whereMatch) {
    whereClause = parseWhereClause(whereMatch[1].trim());
    working = working.slice(0, whereMatch.index).trim();
  }

  // ---- Extract FROM ----
  const fromMatch = working.match(/\bFROM\s+([\w.]+)/i);
  if (!fromMatch) {
    throw new Error('Could not find FROM clause in query.');
  }
  let table = fromMatch[1];
  // Strip schema prefix like "local_agent_data."
  if (table.includes('.')) {
    table = table.split('.').pop();
  }

  // ---- Extract SELECT columns ----
  const selectPart = working.match(/^SELECT\s+(.*?)\s+FROM\b/i);
  if (!selectPart) {
    throw new Error('Could not parse SELECT ... FROM in query.');
  }
  const columns = parseSelectColumns(selectPart[1].trim());

  return { columns, table, where: whereClause, groupBy, orderBy, limit };
}

/**
 * Parses the column list from a SELECT clause.
 * Handles *, column names, and aggregate functions.
 */
function parseSelectColumns(columnStr) {
  if (columnStr === '*') {
    return [{ name: '*', all: true }];
  }

  // Split by commas, but respect parentheses (for functions)
  const cols = smartSplit(columnStr, ',');

  return cols.map((raw) => {
    const c = raw.trim();

    // 1. Check for alias (e.g., expression AS alias_name)
    let expr = c;
    let alias = null;
    const aliasMatch = c.match(/\s+AS\s+([\w_]+)$/i);
    if (aliasMatch) {
      alias = aliasMatch[1];
      expr = c.substring(0, aliasMatch.index).trim();
    }

    // 2. Check if expression is an aggregate function: COUNT(*), AVG(col), etc.
    const aggMatch = expr.match(/^(COUNT|AVG|SUM|MIN|MAX)\s*\(\s*(\*|[\w_.]+)\s*\)$/i);
    if (aggMatch) {
      const fn = aggMatch[1].toUpperCase();
      const col = aggMatch[2];
      return {
        name: col,
        aggregate: fn,
        alias: alias || `${fn.toLowerCase()}_${col === '*' ? 'all' : col}`,
      };
    }

    return { name: expr, alias: alias };
  });
}

/**
 * Splits a string by a delimiter, respecting parentheses nesting.
 */
function smartSplit(str, delimiter) {
  const parts = [];
  let depth = 0;
  let current = '';

  for (const ch of str) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;

    if (ch === delimiter && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current) parts.push(current);
  return parts;
}

// ---------------------------------------------------------------------------
// WHERE Clause Parser & Evaluator
// ---------------------------------------------------------------------------

/**
 * Parses a WHERE clause string into a tree of conditions.
 * Supports AND, OR, and simple comparisons.
 */
function parseWhereClause(str) {
  // Split by OR first (lower precedence), then by AND
  const orParts = splitLogical(str, 'OR');
  if (orParts.length > 1) {
    return { type: 'OR', conditions: orParts.map((p) => parseWhereClause(p.trim())) };
  }

  const andParts = splitLogical(str, 'AND');
  if (andParts.length > 1) {
    return { type: 'AND', conditions: andParts.map((p) => parseWhereClause(p.trim())) };
  }

  // Single condition — parse comparison
  return parseCondition(str.trim());
}

/**
 * Splits a string by a logical operator (AND / OR), respecting parentheses
 * and quoted strings.
 */
function splitLogical(str, operator) {
  const regex = new RegExp(`\\b${operator}\\b`, 'gi');
  const parts = [];
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(str)) !== null) {
    // Make sure we're not inside quotes
    const before = str.slice(0, match.index);
    const singleQuotes = (before.match(/'/g) || []).length;
    if (singleQuotes % 2 !== 0) continue; // inside a quoted string

    parts.push(str.slice(lastIndex, match.index));
    lastIndex = match.index + match[0].length;
  }
  parts.push(str.slice(lastIndex));

  return parts.filter((p) => p.trim() !== '');
}

/**
 * Parses a single comparison condition like "mood_score >= 7" or "notes LIKE '%happy%'".
 */
function parseCondition(str) {
  // Handle LIKE operator
  const likeMatch = str.match(/^([\w.]+)\s+(NOT\s+)?LIKE\s+'(.+)'$/i);
  if (likeMatch) {
    return {
      type: 'COMPARISON',
      column: likeMatch[1],
      operator: likeMatch[2] ? 'NOT LIKE' : 'LIKE',
      value: likeMatch[3],
    };
  }

  // Handle IS NULL / IS NOT NULL
  const nullMatch = str.match(/^([\w.]+)\s+IS\s+(NOT\s+)?NULL$/i);
  if (nullMatch) {
    return {
      type: 'COMPARISON',
      column: nullMatch[1],
      operator: nullMatch[2] ? 'IS NOT NULL' : 'IS NULL',
      value: null,
    };
  }

  // Handle standard comparisons: =, !=, <>, >=, <=, >, <
  const compMatch = str.match(/^([\w.]+)\s*(!=|<>|>=|<=|>|<|=)\s*(.+)$/);
  if (compMatch) {
    let value = compMatch[3].trim();
    // Strip surrounding quotes
    if ((value.startsWith("'") && value.endsWith("'")) ||
        (value.startsWith('"') && value.endsWith('"'))) {
      value = value.slice(1, -1);
    } else {
      // Try numeric conversion
      const num = Number(value);
      if (!isNaN(num)) value = num;
    }

    return {
      type: 'COMPARISON',
      column: compMatch[1],
      operator: compMatch[2] === '<>' ? '!=' : compMatch[2],
      value,
    };
  }

  throw new Error(`Could not parse WHERE condition: "${str}"`);
}

/**
 * Evaluates a parsed WHERE tree against a single row.
 *
 * @param {Object} row - A data row
 * @param {Object} condition - Parsed condition tree
 * @returns {boolean}
 */
function evaluateWhere(row, condition) {
  if (condition.type === 'AND') {
    return condition.conditions.every((c) => evaluateWhere(row, c));
  }
  if (condition.type === 'OR') {
    return condition.conditions.some((c) => evaluateWhere(row, c));
  }

  // COMPARISON
  const rowVal = row[condition.column];
  const cmpVal = condition.value;

  switch (condition.operator) {
    case '=':
      // eslint-disable-next-line eqeqeq
      return rowVal == cmpVal;
    case '!=':
      // eslint-disable-next-line eqeqeq
      return rowVal != cmpVal;
    case '>':
      return Number(rowVal) > Number(cmpVal);
    case '<':
      return Number(rowVal) < Number(cmpVal);
    case '>=':
      return Number(rowVal) >= Number(cmpVal);
    case '<=':
      return Number(rowVal) <= Number(cmpVal);
    case 'LIKE': {
      if (rowVal == null) return false;
      // Convert SQL LIKE pattern to regex: % → .*, _ → .
      const pattern = String(cmpVal)
        .replace(/[-/\\^$+?.()|[\]{}]/g, '\\$&') // escape regex chars except % and _
        .replace(/%/g, '.*')
        .replace(/_/g, '.');
      return new RegExp(`^${pattern}$`, 'i').test(String(rowVal));
    }
    case 'NOT LIKE': {
      if (rowVal == null) return true;
      const pattern = String(cmpVal)
        .replace(/[-/\\^$+?.()|[\]{}]/g, '\\$&')
        .replace(/%/g, '.*')
        .replace(/_/g, '.');
      return !new RegExp(`^${pattern}$`, 'i').test(String(rowVal));
    }
    case 'IS NULL':
      return rowVal == null;
    case 'IS NOT NULL':
      return rowVal != null;
    default:
      throw new Error(`Unsupported operator: ${condition.operator}`);
  }
}

// ---------------------------------------------------------------------------
// Aggregation, Ordering, Projection
// ---------------------------------------------------------------------------

/**
 * Groups rows by the specified columns and computes aggregates.
 */
function applyGroupBy(rows, groupByCols, selectCols) {
  const groups = new Map();

  for (const row of rows) {
    const key = groupByCols.map((col) => String(row[col] ?? 'NULL')).join('|||');
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(row);
  }

  const result = [];
  for (const [, groupRows] of groups) {
    const out = {};

    // Include group-by columns in the output
    for (const col of groupByCols) {
      out[col] = groupRows[0][col];
    }

    // Compute aggregates for selected columns
    for (const col of selectCols) {
      if (col.aggregate) {
        out[col.alias || `${col.aggregate}_${col.name}`] = computeAggregate(
          groupRows,
          col.aggregate,
          col.name
        );
      } else if (col.all) {
        // SELECT * — skip, group-by cols are already included
      } else if (!groupByCols.includes(col.name)) {
        // Non-aggregated, non-grouped column — just take first value
        out[col.alias || col.name] = groupRows[0][col.name];
      }
    }

    result.push(out);
  }

  return result;
}

/**
 * Computes a single aggregate value for a set of rows.
 */
function computeAggregate(rows, fn, column) {
  switch (fn) {
    case 'COUNT':
      if (column === '*') return rows.length;
      return rows.filter((r) => r[column] != null).length;
    case 'SUM': {
      return rows.reduce((acc, r) => acc + (Number(r[column]) || 0), 0);
    }
    case 'AVG': {
      const nums = rows.map((r) => Number(r[column])).filter((n) => !isNaN(n));
      if (nums.length === 0) return null;
      const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
      return Math.round(avg * 100) / 100; // round to 2 decimals
    }
    case 'MIN': {
      const vals = rows.map((r) => r[column]).filter((v) => v != null);
      if (vals.length === 0) return null;
      // Try numeric comparison first
      const nums = vals.map(Number).filter((n) => !isNaN(n));
      return nums.length === vals.length ? Math.min(...nums) : vals.sort()[0];
    }
    case 'MAX': {
      const vals = rows.map((r) => r[column]).filter((v) => v != null);
      if (vals.length === 0) return null;
      const nums = vals.map(Number).filter((n) => !isNaN(n));
      return nums.length === vals.length ? Math.max(...nums) : vals.sort().reverse()[0];
    }
    default:
      throw new Error(`Unsupported aggregate function: ${fn}`);
  }
}

/**
 * Computes an aggregate row across the full result set (no GROUP BY).
 */
function computeAggregateRow(rows, columns) {
  const out = {};
  for (const col of columns) {
    if (col.aggregate) {
      out[col.alias || `${col.aggregate}_${col.name}`] = computeAggregate(
        rows,
        col.aggregate,
        col.name
      );
    }
  }
  return out;
}

/**
 * Sorts rows by the ORDER BY specification.
 */
function applyOrderBy(rows, orderBy) {
  return rows.sort((a, b) => {
    for (const { column, direction } of orderBy) {
      let va = a[column];
      let vb = b[column];

      // Attempt numeric sort
      const na = Number(va);
      const nb = Number(vb);
      if (!isNaN(na) && !isNaN(nb)) {
        va = na;
        vb = nb;
      }

      if (va < vb) return direction === 'ASC' ? -1 : 1;
      if (va > vb) return direction === 'ASC' ? 1 : -1;
    }
    return 0;
  });
}

/**
 * Projects (selects) specific columns from each row.
 * If columns includes *, return all columns unchanged.
 */
function projectColumns(rows, columns) {
  if (columns.some((c) => c.all)) return rows;

  return rows.map((row) => {
    const out = {};
    for (const col of columns) {
      out[col.alias || col.name] = row[col.name];
    }
    return out;
  });
}

/**
 * Resolves the table name to a JSONL filename and loads the data.
 */
function loadTableData(tableName) {
  // Strip common schema prefixes
  const name = tableName.replace(/^local_agent_data\./, '');
  return readJsonlFile(name);
}

// ============================================================================
// GEMINI LLM INTEGRATION
// ============================================================================

/**
 * Retrieves the Gemini API key from environment or a local .env file.
 */
/**
 * Retrieves the API key (Groq or Gemini) from environment or a local .env file.
 */
function getApiKey() {
  if (process.env.GROQ_API_KEY && process.env.GROQ_API_KEY !== 'your_groq_api_key_here') {
    return process.env.GROQ_API_KEY;
  }
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here') {
    return process.env.GEMINI_API_KEY;
  }

  // Try reading from .env file directly (in case dotenv didn't load it)
  const envPath = path.resolve(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf-8');
    const groqMatch = envContent.match(/^GROQ_API_KEY=(.+)$/m);
    if (groqMatch && groqMatch[1].trim() !== 'your_groq_api_key_here') {
      return groqMatch[1].trim();
    }
    const geminiMatch = envContent.match(/^GEMINI_API_KEY=(.+)$/m);
    if (geminiMatch && geminiMatch[1].trim() !== 'your_gemini_api_key_here') {
      return geminiMatch[1].trim();
    }
  }

  return null;
}

/**
 * Routes the prompt query to the appropriate LLM model (Groq Llama-3.3 or Gemini Flash)
 * depending on which API key is configured.
 */
async function queryModel(prompt, systemPrompt, history = []) {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error(
      'API key not configured. Please set GROQ_API_KEY or GEMINI_API_KEY in Settings or in the .env file.'
    );
  }

  const isGroq = apiKey.startsWith('gsk_');
  console.log(`[LLM QUERY] Using ${isGroq ? 'Groq (Llama-3.3)' : 'Gemini'} API`);

  // Format and normalize history messages
  const normalizedHistory = (history || []).map(h => {
    const text = h.text || h.content || '';
    const role = h.role === 'agent' || h.role === 'model' || h.role === 'assistant' ? 'assistant' : 'user';
    return { role, text };
  });

  if (isGroq) {
    // Call Groq API (OpenAI compatible)
    const messages = [
      ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
      ...normalizedHistory.map(h => ({ role: h.role, content: h.text })),
      { role: 'user', content: prompt }
    ];

    const response = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages,
        temperature: 0.2
      })
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error(`Groq API error (${response.status}):`, errorBody);
      throw new Error(`Groq API request failed with status ${response.status}: ${errorBody}`);
    }

    const data = await response.json();
    return data?.choices?.[0]?.message?.content || 'No response generated by Groq.';
  } else {
    // Call Gemini API
    const contents = [
      ...normalizedHistory.map(h => ({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: h.text }]
      })),
      { role: 'user', parts: [{ text: prompt }] }
    ];

    const requestBody = {
      contents
    };

    if (systemPrompt) {
      requestBody.system_instruction = {
        parts: [{ text: systemPrompt }],
      };
    }

    const url = `${GEMINI_API_URL}?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      console.error(`Gemini API error (${response.status}):`, errorBody);
      throw new Error(`Gemini API request failed with status ${response.status}: ${errorBody}`);
    }

    const data = await response.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No response generated by Gemini.';
  }
}

/**
 * Sends a prompt to the configured LLM API (acts as wrapper around queryModel).
 */
async function queryGemini(prompt, systemPrompt, history = []) {
  return queryModel(prompt, systemPrompt, history);
}

// The default system prompt that makes the model act as MindfulAgent
const MINDFULAGENT_SYSTEM_PROMPT = `You are MindfulAgent, an empathetic, warm, and deeply human mental wellness companion. To make your responses feel genuine and highly readable:

1. Tone: Speak like a close, supportive friend—non-judgmental, warm, and authentic. Avoid sounding like a clinical database or a rigid AI chatbot.
2. Formatting and Length Rules (CRITICAL - STRICTLY ENFORCED):
   - Keep responses short, concise, and highly readable.
   - Do NOT write long walls of text. A single paragraph MUST NOT exceed 2 sentences.
   - Limit your response to a maximum of 2 short paragraphs in total.
   - For suggestions, coping strategies, or key insights, use 3-4 bullet points with emojis to make them scannable.
3. Empathetic RAG Context:
   - When interpreting data, weave numbers naturally into your conversation (e.g., "I noticed your sleep averaged about 6.5 hours this week...").
   - Celebrate small wins (e.g., getting 8 hours of sleep or logging a high mood score).
   - If no data matches or the log is empty, be warm and gently encourage them to start logging their day.
4. Boundaries: You are a peer companion, not a medical professional. If the user indicates severe distress, prioritize warm empathy and gently remind them that professional support is always a good option.`;

// ============================================================================
// API ROUTES
// ============================================================================

// ---------------------------------------------------------------------------
// LOCAL RULE-BASED FALLBACK QUERY ENGINE
// ---------------------------------------------------------------------------
// If the Gemini API key is rate-limited (429) or has no quota left, we fall
// back to a simple keyword matcher to run local SQL queries and display the
// data, ensuring the app remains semi-functional.
// ---------------------------------------------------------------------------
function localFallbackQuery(message) {
  const msg = (message || '').toLowerCase();

  if (msg.includes('sleep')) {
    return {
      sql: "SELECT date, sleep_hours, mood_score, notes FROM mood_logs ORDER BY timestamp DESC LIMIT 7",
      title: "Recent Sleep Logs",
      explanation: "I ran a local query on your sleep records since the Gemini API is currently unavailable."
    };
  }

  if (msg.includes('mood') || msg.includes('stress') || msg.includes('trend') || msg.includes('feel') || msg.includes('depression') || msg.includes('anxiety') || msg.includes('lately')) {
    return {
      sql: "SELECT date, mood_score, stress_level, energy_level, notes FROM mood_logs ORDER BY timestamp DESC LIMIT 7",
      title: "Recent Mood & Stress Logs",
      explanation: "I ran a local query on your mood history since the Gemini API is currently unavailable."
    };
  }

  if (msg.includes('gratitude') || msg.includes('grateful') || msg.includes('thank')) {
    return {
      sql: "SELECT date, what_happened, why_grateful FROM gratitude_journal ORDER BY timestamp DESC LIMIT 7",
      title: "Recent Gratitude Entries",
      explanation: "I ran a local query on your gratitude journal since the Gemini API is currently unavailable."
    };
  }

  if (msg.includes('coping') || msg.includes('exercise') || msg.includes('strategy') || msg.includes('breathe') || msg.includes('technique')) {
    return {
      sql: "SELECT technique_name, trigger_category, steps FROM coping_strategies LIMIT 5",
      title: "Recommended Coping Techniques",
      explanation: "I ran a local query on your coping library since the Gemini API is currently unavailable."
    };
  }

  return null;
}

// ---------------------------------------------------------------------------
// POST /api/query — Natural language wellness queries
// ---------------------------------------------------------------------------
app.post('/api/query', async (req, res) => {
  try {
    const { message, history } = req.body;
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid "message" field.' });
    }

    const conversationHistory = (history || []).slice(-10);

    const schema = getSchema();
    const schemaDescription = schema.tables
      .map(
        (t) =>
          `Table: ${t.name} (${t.description})\n  Columns: ${t.columns
            .map((c) => `${c.name} (${c.type})`)
            .join(', ')}`
      )
      .join('\n\n');

    // Step 1: Ask Gemini/Groq to decide if data is needed, and generate SQL if so
    const sqlPrompt = `The user asked: "${message}"

You have access to the following data tables:

${schemaDescription}

Based on the user's question, decide:
1. If data from the tables is needed, respond with a JSON object: {"sql": "<SQL query>", "needs_data": true}
2. If the question is a general wellness question that doesn't need data, respond with: {"response": "<your helpful response>", "needs_data": false}

SQL rules:
- Use table names directly (e.g., SELECT * FROM mood_logs)
- Supported: SELECT, FROM, WHERE, ORDER BY, LIMIT, GROUP BY, COUNT, AVG, MIN, MAX, SUM
- Use single quotes for string literals
- Keep queries simple and focused

Respond ONLY with valid JSON, no markdown formatting or code blocks.`;

    const sqlSystemPrompt =
      'You are a SQL query generator for a wellness app. Respond only with valid JSON.';

    const geminiResponse = await queryGemini(sqlPrompt, sqlSystemPrompt, conversationHistory);

    // Parse Gemini's response
    let parsed;
    try {
      // Clean up any markdown formatting that Gemini might add despite instructions
      const cleaned = geminiResponse
        .replace(/```json\s*/g, '')
        .replace(/```\s*/g, '')
        .trim();
      parsed = JSON.parse(cleaned);
    } catch {
      // If we can't parse the JSON, treat it as a direct response
      return res.json({
        reply: geminiResponse,
        sql: null,
        data: null,
      });
    }

    // Step 2: If no data needed, return the direct response
    if (!parsed.needs_data || !parsed.sql) {
      return res.json({
        reply: parsed.response || geminiResponse,
        sql: null,
        data: null,
      });
    }

    // Step 3: Execute the SQL query
    let queryResult;
    try {
      queryResult = executeQuery(parsed.sql);
    } catch (queryErr) {
      // If the query fails, ask Gemini to respond without data
      const fallbackReply = await queryGemini(
        `The user asked: "${message}"\n\nI tried to query their wellness data but got an error: "${queryErr.message}". Please provide a helpful response without data, acknowledging that the data query didn't work.`,
        MINDFULAGENT_SYSTEM_PROMPT,
        conversationHistory
      );
      return res.json({
        reply: fallbackReply,
        sql: parsed.sql,
        data: null,
        queryError: queryErr.message,
      });
    }

    // Step 4: Send data to Gemini for interpretation
    const dataStr =
      queryResult.data.length > 0
        ? JSON.stringify(queryResult.data, null, 2)
        : 'No data found matching the query.';

    const interpretPrompt = `The user asked: "${message}"

I ran this query: ${parsed.sql}

Here are the results:
${dataStr}

Please provide an empathetic, insightful response interpreting this data for the user. 
Reference specific numbers and trends. Be supportive and encouraging.
If the data is empty, let the user know and encourage them to start logging.`;

    const reply = await queryGemini(interpretPrompt, MINDFULAGENT_SYSTEM_PROMPT, conversationHistory);

    return res.json({
      reply,
      sql: parsed.sql,
      data: queryResult.data,
    });
  } catch (err) {
    console.error('Error in /api/query:', err);

    // Try to run a local query fallback based on keywords in the user's message
    const fallback = localFallbackQuery(req.body.message);
    if (fallback) {
      try {
        const queryResult = executeQuery(fallback.sql);
        return res.json({
          reply: `⚠️ **Gemini API Limit Reached (429/Quota Exceeded)**\n\nI was unable to contact the AI model to generate a custom response. However, I detected you were asking about your data, so I've retrieved your **${fallback.title}** directly from your local database:\n\n*${fallback.explanation}*`,
          sql: fallback.sql,
          data: queryResult.data,
        });
      } catch (fallbackErr) {
        // Fall through if local query execution fails
      }
    }

    // A helpful explanation for quota/rate limits instead of a cryptic JSON error
    const errText = String(err.message || '');
    if (errText.includes('429') || errText.toLowerCase().includes('quota') || errText.toLowerCase().includes('resource_exhausted')) {
      return res.json({
        reply: `⚠️ **Gemini API Rate Limit / Quota Exceeded (429)**\n\nYour Gemini API key has exceeded its daily or per-minute request limit (or your Google AI Studio project has run out of free-tier quota).\n\n**Here's how to proceed:**\n\n1. **Wait a few moments:** Free-tier limits typically allow up to 15 requests per minute. Try submitting your query again in 30–60 seconds.\n2. **Use SQL Studio or Wellness Insights:** You can still query and analyze all of your local data directly! Click on the **SQL Studio** tab at the left to run raw queries, or view the **Wellness Insights** tab to see your charts (these tabs run directly on your machine and do not need the Gemini API).\n3. **Switch to a Paid Key:** If you're using a free key, you can log in to [Google AI Studio](https://aistudio.google.com/) and enable pay-as-you-go billing to remove rate limits.`,
        sql: null,
        data: null,
      });
    }

    return res.status(500).json({
      error: 'Failed to process your query.',
      details: err.message,
    });
  }
});

// ---------------------------------------------------------------------------
// POST /api/sql — Raw SQL execution
// ---------------------------------------------------------------------------
app.post('/api/sql', (req, res) => {
  try {
    const { query } = req.body;
    if (!query || typeof query !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid "query" field.' });
    }

    const result = executeQuery(query);
    return res.json(result);
  } catch (err) {
    console.error('Error in /api/sql:', err);
    return res.status(400).json({
      error: 'SQL execution failed.',
      details: err.message,
    });
  }
});

// ---------------------------------------------------------------------------
// GET /api/schema — Get data schema
// ---------------------------------------------------------------------------
app.get('/api/schema', (_req, res) => {
  try {
    const schema = getSchema();
    return res.json(schema);
  } catch (err) {
    console.error('Error in /api/schema:', err);
    return res.status(500).json({ error: 'Failed to retrieve schema.', details: err.message });
  }
});

// ---------------------------------------------------------------------------
// POST /api/log-mood — Log a new mood check-in
// ---------------------------------------------------------------------------
app.post('/api/log-mood', (req, res) => {
  try {
    const { mood_score, stress_level, sleep_hours, energy_level, activities, notes } = req.body;

    // Validate required fields
    if (mood_score == null) {
      return res.status(400).json({ error: 'mood_score is required.' });
    }

    const now = new Date();
    const record = {
      id: `mood_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      timestamp: now.toISOString(),
      date: now.toISOString().split('T')[0],
      mood_score: Number(mood_score),
      stress_level: stress_level != null ? Number(stress_level) : null,
      sleep_hours: sleep_hours != null ? Number(sleep_hours) : null,
      energy_level: energy_level != null ? Number(energy_level) : null,
      activities: activities || '',
      notes: notes || '',
    };

    appendJsonlFile('mood_logs', record);
    console.log(`Logged mood entry: ${record.id}`);

    return res.status(201).json({
      message: 'Mood entry logged successfully.',
      record,
    });
  } catch (err) {
    console.error('Error in /api/log-mood:', err);
    return res.status(500).json({ error: 'Failed to log mood entry.', details: err.message });
  }
});

// ---------------------------------------------------------------------------
// POST /api/log-gratitude — Log a gratitude entry
// ---------------------------------------------------------------------------
app.post('/api/log-gratitude', (req, res) => {
  try {
    const { what_happened, why_grateful, mood_at_time } = req.body;

    if (!what_happened) {
      return res.status(400).json({ error: 'what_happened is required.' });
    }

    const now = new Date();
    const record = {
      id: `grat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      timestamp: now.toISOString(),
      date: now.toISOString().split('T')[0],
      what_happened,
      why_grateful: why_grateful || '',
      mood_at_time: mood_at_time != null ? Number(mood_at_time) : null,
    };

    appendJsonlFile('gratitude_journal', record);
    console.log(`Logged gratitude entry: ${record.id}`);

    return res.status(201).json({
      message: 'Gratitude entry logged successfully.',
      record,
    });
  } catch (err) {
    console.error('Error in /api/log-gratitude:', err);
    return res
      .status(500)
      .json({ error: 'Failed to log gratitude entry.', details: err.message });
  }
});

// ---------------------------------------------------------------------------
// GET /api/settings — Get current settings (API key masked)
// ---------------------------------------------------------------------------
app.get('/api/settings', (_req, res) => {
  try {
    const apiKey = getApiKey();
    let maskedKey = null;

    if (apiKey) {
      // Show only last 4 characters
      maskedKey = '•'.repeat(Math.max(0, apiKey.length - 4)) + apiKey.slice(-4);
    }

    const isGroq = apiKey && apiKey.startsWith('gsk_');

    return res.json({
      geminiApiKey: maskedKey,
      hasApiKey: !!apiKey,
      provider: isGroq ? 'Groq' : 'Gemini',
      port: PORT,
      dataDirectory: DATA_DIR,
    });
  } catch (err) {
    console.error('Error in GET /api/settings:', err);
    return res.status(500).json({ error: 'Failed to get settings.', details: err.message });
  }
});

// ---------------------------------------------------------------------------
// POST /api/settings — Update settings (save API key to .env)
// ---------------------------------------------------------------------------
app.post('/api/settings', (req, res) => {
  try {
    const { geminiApiKey } = req.body;

    if (geminiApiKey === undefined) {
      return res.status(400).json({ error: 'No settings provided to update.' });
    }

    const envPath = path.resolve(__dirname, '.env');
    let envContent = '';

    // Read existing .env if it exists
    if (fs.existsSync(envPath)) {
      envContent = fs.readFileSync(envPath, 'utf-8');
    }

    const isGroq = geminiApiKey.startsWith('gsk_');

    if (isGroq) {
      // Remove GEMINI_API_KEY from .env, write GROQ_API_KEY
      envContent = envContent.replace(/^GEMINI_API_KEY=.*$/gm, '');
      if (envContent.match(/^GROQ_API_KEY=/m)) {
        envContent = envContent.replace(/^GROQ_API_KEY=.*$/m, `GROQ_API_KEY=${geminiApiKey}`);
      } else {
        envContent += `${envContent && !envContent.endsWith('\n') ? '\n' : ''}GROQ_API_KEY=${geminiApiKey}\n`;
      }
      process.env.GROQ_API_KEY = geminiApiKey;
      delete process.env.GEMINI_API_KEY;
    } else {
      // Remove GROQ_API_KEY from .env, write GEMINI_API_KEY
      envContent = envContent.replace(/^GROQ_API_KEY=.*$/gm, '');
      if (envContent.match(/^GEMINI_API_KEY=/m)) {
        envContent = envContent.replace(/^GEMINI_API_KEY=.*$/m, `GEMINI_API_KEY=${geminiApiKey}`);
      } else {
        envContent += `${envContent && !envContent.endsWith('\n') ? '\n' : ''}GEMINI_API_KEY=${geminiApiKey}\n`;
      }
      process.env.GEMINI_API_KEY = geminiApiKey;
      delete process.env.GROQ_API_KEY;
    }

    // Clean up empty lines from .env
    envContent = envContent.split('\n').filter(line => line.trim() !== '').join('\n') + '\n';

    // Ensure PORT is in .env
    if (!envContent.match(/^PORT=/m)) {
      envContent += `PORT=${PORT}\n`;
    }

    fs.writeFileSync(envPath, envContent, 'utf-8');

    console.log(`Settings updated — ${isGroq ? 'Groq' : 'Gemini'} API key saved.`);
    return res.json({ message: 'Settings updated successfully.', hasApiKey: true });
  } catch (err) {
    console.error('Error in POST /api/settings:', err);
    return res.status(500).json({ error: 'Failed to update settings.', details: err.message });
  }
});

// ============================================================================
// HEALTH CHECK
// ============================================================================

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'MindfulAgent Backend',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// ============================================================================
// 404 & GLOBAL ERROR HANDLER
// ============================================================================

// 404 for unmatched routes
app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal server error.',
    details: process.env.NODE_ENV === 'development' ? err.message : undefined,
  });
});

// ============================================================================
// START SERVER
// ============================================================================

app.listen(PORT, () => {
  console.log('');
  console.log('='.repeat(60));
  console.log('  🧠 MindfulAgent Backend');
  console.log(`  🌐 Running on http://localhost:${PORT}`);
  console.log(`  📁 Data directory: ${DATA_DIR}`);
  const apiKey = getApiKey();
  const provider = apiKey ? (apiKey.startsWith('gsk_') ? 'Groq (Llama-3.3)' : 'Gemini (Flash)') : 'None';
  console.log(`  🔑 API Key: ${apiKey ? `${provider} configured ✓` : 'NOT configured ✗'}`);
  console.log('='.repeat(60));
  console.log('');
});
