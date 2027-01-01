import type { LanguageDef } from "../languages";

export const postgresql: LanguageDef = {
  slug: "postgresql",
  name: "PostgreSQL",
  icon: "Postgresql",
  monogram: "PG",
  color: "#4169E1",
  group: "template",
  kind: "program",
  install: "npm install",
  run: "node run.js",
  entry: "main.sql",
  starter: [
    {
      path: "main.sql",
      content: `CREATE TABLE employees (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  department TEXT,
  salary INTEGER
);

INSERT INTO employees (name, department, salary) VALUES
  ('Ayesha', 'Engineering', 120000),
  ('Bilal', 'Design', 90000),
  ('Sara', 'Engineering', 135000),
  ('Usman', 'Marketing', 80000);

SELECT department, COUNT(*)::int AS people, AVG(salary)::int AS avg_salary
FROM employees
GROUP BY department
ORDER BY avg_salary DESC;

SELECT name, salary, RANK() OVER (ORDER BY salary DESC)::int AS rank
FROM employees;
`,
    },
    {
      path: "run.js",
      content: `// Runs main.sql in a new PostgreSQL database, one statement at a time.
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const sql = await readFile("main.sql", "utf8");
const db = new PGlite();

// A statement ends at a semicolon outside quotes, $$ bodies and comments.
const STATEMENT =
  /(?:\\bE'(?:\\\\.|''|[^'\\\\])*'|'(?:''|[^'])*'|"[^"]*"|--.*|\\/\\*[^]*?\\*\\/|(\\$\\w*\\$)[^]*?\\1|[^;])+;?/gi;

for (const { 0: text, index } of sql.matchAll(STATEMENT)) {
  try {
    for (const result of await db.exec(text)) {
      if (result.fields.length) console.table(result.rows);
      else if (result.affectedRows) console.log(\`\${result.affectedRows} rows changed\`);
    }
  } catch (error) {
    // Without a position, point at the start of the statement.
    const start = text.match(/^(?:\\s|--.*|\\/\\*[^]*?\\*\\/)*/)[0].length;
    const offset = index + (error.position ? error.position - 1 : start);
    const line = sql.slice(0, offset).split("\\n").length;
    console.error(\`Error in main.sql, line \${line}: \${error.message}\`);
    process.exitCode = 1;
    break;
  }
}
await db.close();
`,
    },
    {
      path: "package.json",
      content: `{
  "name": "postgresql-project",
  "private": true,
  "type": "module",
  "dependencies": {
    "@electric-sql/pglite": "0.6.4"
  }
}
`,
    },
  ],
};

export const mongodb: LanguageDef = {
  slug: "mongodb",
  name: "MongoDB Queries",
  icon: "Mongodb",
  monogram: "M",
  color: "#47A248",
  group: "template",
  kind: "program",
  install: "npm install",
  run: "node main.js",
  entry: "main.js",
  starter: [
    {
      path: "main.js",
      content: `// MongoDB's query language on the documents in data.js.
// The mingo package runs the queries; there is no database server.
import mingo from "mingo";
import { employees } from "./data.js";

console.log("Engineers who earn more than 100000:");
console.table(
  mingo
    .find(employees, { department: "Engineering", salary: { $gt: 100000 } })
    .sort({ salary: -1 })
    .all(),
);

console.log("Average salary of each department:");
console.table(
  mingo.aggregate(employees, [
    { $group: { _id: "$department", people: { $sum: 1 }, avgSalary: { $avg: "$salary" } } },
    { $sort: { avgSalary: -1 } },
  ]),
);
`,
    },
    {
      path: "data.js",
      content: `export const employees = [
  { _id: 1, name: "Ayesha", department: "Engineering", salary: 120000 },
  { _id: 2, name: "Bilal", department: "Design", salary: 90000 },
  { _id: 3, name: "Sara", department: "Engineering", salary: 135000 },
  { _id: 4, name: "Usman", department: "Marketing", salary: 80000 },
];
`,
    },
    {
      path: "package.json",
      content: `{
  "name": "mongodb-queries",
  "private": true,
  "type": "module",
  "dependencies": {
    "mingo": "7.2.8"
  }
}
`,
    },
  ],
};
