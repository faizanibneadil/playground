import type { LanguageDef } from "../languages";

const SERVER = { group: "template", kind: "web", install: "npm install" } as const;

export const express: LanguageDef = {
  ...SERVER,
  slug: "express",
  name: "Express",
  icon: "Express",
  monogram: "ex",
  color: "#000000",
  run: "npm run dev",
  entry: "server.js",
  starter: [
    {
      path: "server.js",
      content: `import express from "express";

const app = express();
app.use(express.json());
app.use(express.static("public"));

const todos = [
  { id: 1, title: "Learn Express", done: true },
  { id: 2, title: "Build an API", done: false },
];

app.get("/api/todos", (req, res) => {
  res.json(todos);
});

app.post("/api/todos", (req, res) => {
  const todo = { id: todos.length + 1, title: req.body.title, done: false };
  todos.push(todo);
  res.status(201).json(todo);
});

app.listen(3000, () => {
  console.log("Server running at http://localhost:3000");
});
`,
    },
    {
      path: "public/index.html",
      content: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Express App</title>
    <style>
      body { font-family: system-ui, sans-serif; padding: 2rem; color: #1f2937; }
      button { padding: 0.5rem 1rem; border: none; background: #111827; color: white; cursor: pointer; }
      input { padding: 0.5rem; }
    </style>
  </head>
  <body>
    <h1>Hello, Express</h1>
    <ul id="list"></ul>
    <form id="form">
      <input id="title" placeholder="New todo" required />
      <button>Add</button>
    </form>

    <script>
      async function load() {
        const todos = await (await fetch("/api/todos")).json();
        list.replaceChildren(
          ...todos.map((todo) => {
            const li = document.createElement("li");
            li.textContent = (todo.done ? "✓ " : "") + todo.title;
            return li;
          }),
        );
      }

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        await fetch("/api/todos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: title.value }),
        });
        form.reset();
        load();
      });

      load();
    </script>
  </body>
</html>
`,
    },
    {
      path: "package.json",
      content: `{
  "name": "express-app",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "node --watch server.js"
  },
  "dependencies": {
    "express": "5.3.0"
  }
}
`,
    },
  ],
};

export const nestjs: LanguageDef = {
  ...SERVER,
  slug: "nestjs",
  name: "NestJS",
  icon: "Nestjs",
  monogram: "Ne",
  color: "#E0234E",
  run: "npm run dev",
  entry: "src/main.ts",
  openFirst: "src/app.controller.ts",
  starter: [
    {
      path: "src/main.ts",
      content: `import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await app.listen(3000);
}

bootstrap();
`,
    },
    {
      path: "src/app.module.ts",
      content: `import { Module } from "@nestjs/common";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";

@Module({
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
`,
    },
    {
      path: "src/app.controller.ts",
      content: `import { Controller, Get, Param } from "@nestjs/common";
import { AppService } from "./app.service";

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  home(): string {
    return '<h1>Hello, NestJS</h1><p>Try <a href="/hello/Ayesha">/hello/Ayesha</a></p>';
  }

  @Get("hello/:name")
  hello(@Param("name") name: string) {
    return this.appService.greet(name);
  }
}
`,
    },
    {
      path: "src/app.service.ts",
      content: `import { Injectable } from "@nestjs/common";

@Injectable()
export class AppService {
  greet(name: string) {
    return { message: \`Hello, \${name}!\` };
  }
}
`,
    },
    {
      path: "package.json",
      content: `{
  "name": "nestjs-app",
  "private": true,
  "scripts": {
    "dev": "nest start --watch",
    "build": "nest build"
  },
  "dependencies": {
    "@nestjs/common": "11.2.16",
    "@nestjs/core": "11.2.16",
    "@nestjs/platform-express": "11.2.16",
    "reflect-metadata": "0.2.2",
    "rxjs": "7.8.2"
  },
  "devDependencies": {
    "@nestjs/cli": "11.0.24",
    "typescript": "5.9.3"
  }
}
`,
    },
    {
      path: "nest-cli.json",
      content: `{
  "sourceRoot": "src",
  "compilerOptions": {
    "deleteOutDir": true
  }
}
`,
    },
    {
      path: "tsconfig.json",
      content: `{
  "compilerOptions": {
    "target": "ES2023",
    "module": "commonjs",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "skipLibCheck": true,
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true
  },
  "include": ["src"]
}
`,
    },
  ],
};

export const bun: LanguageDef = {
  slug: "bun",
  name: "Bun",
  icon: "Bun",
  monogram: "Bn",
  color: "#FBF0DF",
  group: "template",
  kind: "web",
  run: "bun --watch server.ts",
  entry: "server.ts",
  starter: [
    {
      path: "server.ts",
      content: `import { Database } from "bun:sqlite";

const db = new Database("visits.db");
db.run("CREATE TABLE IF NOT EXISTS visits (id INTEGER PRIMARY KEY, time TEXT)");

const server = Bun.serve({
  port: 3000,
  routes: {
    "/": () => {
      db.run("INSERT INTO visits (time) VALUES (datetime('now'))");
      const { count } = db.query("SELECT COUNT(*) AS count FROM visits").get() as { count: number };
      const html = \`<h1>Hello, Bun</h1><p>This page was opened \${count} times.</p>\`;
      return new Response(html, { headers: { "Content-Type": "text/html" } });
    },
    "/api/hello/:name": (req) => Response.json({ message: \`Hello, \${req.params.name}!\` }),
  },
});

console.log(\`Server running at \${server.url}\`);
`,
    },
    {
      path: "package.json",
      content: `{
  "name": "bun-app",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "bun --watch server.ts"
  }
}
`,
    },
  ],
};
