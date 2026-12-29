// Detection tables. Everything the scanner "knows" lives here so it is easy to extend.
// The scanner is deterministic: the same repo always produces the same scan.

export const STANDARD = {
  version: '0.3',
  layers: [
    { id: 'experience', name: 'Experience', description: 'What people see and touch: pages, screens, components, client-side state.' },
    { id: 'interface', name: 'Interface', description: 'Where requests enter: API routes, server actions, webhooks, CLI commands, middleware.' },
    { id: 'logic', name: 'Logic', description: 'What the product actually does: services, domain rules, jobs, agents, shared libraries.' },
    { id: 'data', name: 'Data', description: 'Where state lives: databases, schemas, migrations, caches, queues, file storage.' },
    { id: 'external', name: 'External', description: 'Third-party services the code calls: payments, email, AI models, auth providers, analytics.' },
    { id: 'foundation', name: 'Foundation', description: 'What keeps it running: config, CI/CD, deploy, tests, tooling.' },
  ],
  kinds: ['ui', 'entry', 'service', 'job', 'ai', 'datastore', 'schema', 'external', 'config', 'test', 'tooling'],
  tags: ['pii', 'sensitive', 'auth', 'tenant', 'secrets', 'ai', 'public', 'payments'],
  // what each tag says about a part
  tagUse: { pii: 'stores, reads or sends personal data', sensitive: 'handles health, financial, biometric or children\'s data', auth: 'is part of signing in or checking a session', tenant: 'has its data scoped by a tenant key', secrets: 'manages credentials beyond its own settings', ai: 'calls an AI model, or is one', public: 'can be reached without signing in', payments: 'takes part in charging money' },
  linkKinds: ['calls', 'renders', 'reads', 'writes', 'reads-writes', 'sends', 'authenticates', 'triggers', 'configures', 'tests'],
  levels: ['ok', 'attention', 'risk', 'unknown', 'na'],
  access: ['public', 'signed-in', 'role', 'key', 'unknown'],
  // What a handler's own lines show, and those of the functions in its file that it calls. The scanner records the line where it saw each one. Absent means "not seen here", not "missing".
  guards: [
    { id: 'session', name: 'Sign-in check', question: 'Does it find out who is calling?' },
    { id: 'role', name: 'Role check', question: 'Does it check a role or permission?' },
    { id: 'tenant', name: 'Tenant scope', question: 'Does it use a tenant, team or organisation key?' },
    { id: 'input', name: 'Input check', question: 'Does it check the shape of what it was sent?' },
    { id: 'limit', name: 'Rate limit', question: 'Does it limit how often it can be called?' },
    { id: 'signature', name: 'Signature check', question: 'Does it verify a signature or shared secret?' },
  ],
  scaleAreas: [
    { id: 'traffic', name: 'More people using it at once' },
    { id: 'data', name: 'More data' },
    { id: 'tenancy', name: 'More customers or teams' },
    { id: 'team', name: 'More people working on the code' },
    { id: 'cost', name: 'Cost as it grows' },
    { id: 'operations', name: 'Running it day to day' },
  ],
  // What a map made this way cannot see. Every map says so, so that no reader takes it for more than it is.
  limits: [
    'The code was read, not run. Nothing here was watched happening.',
    'A handler is followed one call deep. What happens further down is in a tour only when the writer followed it by hand.',
    'A check is looked for in the handler\'s own lines and in the functions of the same file that it calls. One that sits in middleware, a wrapper in another file or a framework setting shows as not seen here.',
    'A field is followed by its name. A field that is renamed on the way is lost.',
    'Agents, tools and prompts are found by their shape in the code. One that is put together while the program runs is not found.',
  ],
  // What a second reader may say about a statement and the lines it cites.
  verdicts: ['supported', 'unclear', 'unsupported'],
  // Three questions asked of every agent. When all three are yes, text from outside can steer it into sending private data out.
  exposure: [
    { id: 'untrusted', name: 'Reads text it does not control', question: 'Can text from outside the code reach the model: what a user types, a web page, a file, an email, a tool result?' },
    { id: 'private', name: 'Can see private data', question: 'Can the model see personal data, secrets or anything not meant for everyone, in what it is given or through a tool?' },
    { id: 'acts', name: 'Can send things out or change things', question: 'Can the model make something happen: send a message, call another service, change stored data, run code? Sending text to the model itself does not count.' },
  ],
  // Files that tell an agent what to do or give it tools. The first five are for coding agents working on the repo.
  agentFileKinds: [
    { id: 'guide', name: 'Instructions for coding agents' }, { id: 'skill', name: 'Skills' }, { id: 'subagent', name: 'Sub-agents kept in files' },
    { id: 'command', name: 'Commands' }, { id: 'mcp', name: 'MCP servers set up for the repo' }, { id: 'prompt', name: 'Prompts kept in files' },
  ],
  docKinds: [
    { id: 'readme', name: 'README' }, { id: 'docs-folder', name: 'Docs folder' }, { id: 'api-spec', name: 'API reference' }, { id: 'architecture', name: 'Architecture notes' },
    { id: 'contributing', name: 'Contributing guide' }, { id: 'changelog', name: 'Changelog' }, { id: 'env-example', name: 'Example env file' }, { id: 'license', name: 'License' },
    { id: 'agent-guide', name: 'Instructions for coding agents' },
  ],
  severities: ['info', 'attention', 'risk'],
  statuses: ['prototype', 'internal', 'production', 'unknown'],
  policies: [
    { id: 'pii', name: 'Personal data', question: 'Does it store or process personal data (PII)?' },
    { id: 'sensitive', name: 'Sensitive data', question: 'Does it handle health (PHI), financial, biometric or children\'s data?' },
    { id: 'auth', name: 'Authentication', question: 'How do users prove who they are?' },
    { id: 'authz', name: 'Authorization', question: 'How is access to data and actions restricted?' },
    { id: 'tenancy', name: 'Tenancy', question: 'Is it meant to serve multiple tenants, and are they isolated?' },
    { id: 'secrets', name: 'Secrets', question: 'How are keys and credentials handled?' },
    { id: 'crypto', name: 'Hashing and encryption', question: 'What is hashed or encrypted, and with what?' },
    { id: 'ai', name: 'AI usage', question: 'Does it call AI models, and what data is sent to them?' },
    { id: 'logging', name: 'Logging', question: 'What is logged, and could logs contain personal data?' },
    { id: 'tests', name: 'Tests', question: 'What is tested, and how?' },
    { id: 'delivery', name: 'Delivery', question: 'How does code reach production (CI/CD, hosting)?' },
    { id: 'deps', name: 'Dependencies', question: 'Are dependencies pinned and maintained?' },
    { id: 'docs', name: 'Documentation', question: 'Is it documented well enough for a new person to start?' },
  ],
  stackCategories: ['language', 'framework', 'ui', 'styling', 'database', 'orm', 'auth', 'payments', 'ai', 'email', 'storage', 'analytics', 'monitoring', 'queue', 'api', 'testing', 'tooling', 'infra'],
};

// Ways in that are not requests from outside: a screen, a command, a tool a model calls. They have no caller to check, so they are left out of the access table.
export const NO_CALLER = ['PAGE', 'CMD', 'TOOL'];

// Passports written to an older version of the standard are still read. 0.2 and 0.3 only added fields, so an older passport is a valid 0.3 passport.
export const OLDER_VERSIONS = ['0.1', '0.2'];

export const IGNORE_DIRS = new Set([
  '.git', 'node_modules', '.next', '.nuxt', '.svelte-kit', '.turbo', '.vercel', '.cache', '.parcel-cache',
  'dist', 'build', 'out', 'coverage', '.nyc_output', 'vendor', 'venv', '.venv', 'env', '__pycache__',
  '.pytest_cache', '.mypy_cache', '.ruff_cache', 'target', '.gradle', '.idea', '.vscode', 'Pods',
  '.r3po', '.terraform', 'bower_components', '.expo', '.dart_tool', 'site-packages', '.tox', 'tmp', '.contentlayer',
]);

// Agent tools keep full checkouts in hidden folders: .claude/worktrees, .agents/worktrees.
// A folder named worktrees anywhere else can be real source, so only the hidden ones are skipped.
// An installed copy of this skill (.claude/skills/r3po, .agents/skills/r3po) is the tool, not the repo being mapped.
export function ignoredDir(parent, name) {
  if (IGNORE_DIRS.has(name)) return true;
  return (name === 'worktrees' && parent.startsWith('.')) || (name === 'r3po' && parent === 'skills');
}

export const LANGS = {
  ts: 'TypeScript', tsx: 'TypeScript', mts: 'TypeScript', cts: 'TypeScript',
  js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript',
  py: 'Python', go: 'Go', rs: 'Rust', rb: 'Ruby', java: 'Java', kt: 'Kotlin', swift: 'Swift',
  php: 'PHP', cs: 'C#', dart: 'Dart', vue: 'Vue', svelte: 'Svelte', astro: 'Astro',
  sql: 'SQL', prisma: 'Prisma', graphql: 'GraphQL', gql: 'GraphQL',
  css: 'CSS', scss: 'CSS', less: 'CSS', html: 'HTML',
  sh: 'Shell', bash: 'Shell', tf: 'Terraform', yml: 'YAML', yaml: 'YAML', toml: 'TOML',
  md: 'Markdown', mdx: 'Markdown', json: 'JSON',
};
// Languages that count as "code" for module grouping and the language bar.
export const CODE_LANGS = new Set(['TypeScript', 'JavaScript', 'Python', 'Go', 'Rust', 'Ruby', 'Java', 'Kotlin', 'Swift', 'PHP', 'C#', 'Dart', 'Vue', 'Svelte', 'Astro', 'SQL', 'Prisma', 'GraphQL', 'Shell', 'Terraform', 'CSS', 'HTML']);

// package name -> technology. `ext` marks a third-party service that becomes a node on the External layer.
// `store` marks a datastore that becomes a node on the Data layer.
const T = (name, category, extra = {}) => ({ name, category, ...extra });
export const PACKAGES = {
  // frameworks
  next: T('Next.js', 'framework'), react: T('React', 'ui'), vue: T('Vue', 'ui'), nuxt: T('Nuxt', 'framework'),
  svelte: T('Svelte', 'ui'), '@sveltejs/kit': T('SvelteKit', 'framework'), astro: T('Astro', 'framework'),
  '@remix-run/react': T('Remix', 'framework'), express: T('Express', 'framework'), fastify: T('Fastify', 'framework'),
  hono: T('Hono', 'framework'), '@nestjs/core': T('NestJS', 'framework'), koa: T('Koa', 'framework'),
  'react-native': T('React Native', 'framework'), expo: T('Expo', 'framework'), electron: T('Electron', 'framework'),
  django: T('Django', 'framework'), flask: T('Flask', 'framework'), fastapi: T('FastAPI', 'framework'),
  streamlit: T('Streamlit', 'framework'), gradio: T('Gradio', 'framework'), rails: T('Rails', 'framework'),
  laravel: T('Laravel', 'framework'), 'laravel/framework': T('Laravel', 'framework'),
  // ui + styling
  tailwindcss: T('Tailwind CSS', 'styling'), '@mui/material': T('MUI', 'ui'), '@chakra-ui/react': T('Chakra UI', 'ui'),
  'styled-components': T('styled-components', 'styling'), '@radix-ui/react-dialog': T('Radix UI', 'ui'),
  '@radix-ui/react-slot': T('Radix UI', 'ui'), 'framer-motion': T('Framer Motion', 'ui'), three: T('three.js', 'ui'),
  'lucide-react': T('Lucide icons', 'ui'), antd: T('Ant Design', 'ui'), bootstrap: T('Bootstrap', 'styling'),
  // api + state
  '@trpc/server': T('tRPC', 'api'), graphql: T('GraphQL', 'api'), '@apollo/server': T('Apollo', 'api'),
  '@tanstack/react-query': T('TanStack Query', 'api'), zod: T('Zod', 'tooling'), zustand: T('Zustand', 'ui'),
  redux: T('Redux', 'ui'), '@reduxjs/toolkit': T('Redux Toolkit', 'ui'), axios: T('Axios', 'api'), swr: T('SWR', 'api'),
  pydantic: T('Pydantic', 'tooling'),
  // databases + orm
  prisma: T('Prisma', 'orm'), '@prisma/client': T('Prisma', 'orm'), 'drizzle-orm': T('Drizzle', 'orm'),
  typeorm: T('TypeORM', 'orm'), sequelize: T('Sequelize', 'orm'), mongoose: T('Mongoose', 'orm', { store: 'MongoDB' }),
  kysely: T('Kysely', 'orm'), knex: T('Knex', 'orm'), sqlalchemy: T('SQLAlchemy', 'orm'), sqlmodel: T('SQLModel', 'orm'),
  pg: T('PostgreSQL', 'database', { store: 'PostgreSQL' }), postgres: T('PostgreSQL', 'database', { store: 'PostgreSQL' }),
  psycopg2: T('PostgreSQL', 'database', { store: 'PostgreSQL' }), 'psycopg2-binary': T('PostgreSQL', 'database', { store: 'PostgreSQL' }),
  asyncpg: T('PostgreSQL', 'database', { store: 'PostgreSQL' }), mysql2: T('MySQL', 'database', { store: 'MySQL' }),
  mysql: T('MySQL', 'database', { store: 'MySQL' }), 'better-sqlite3': T('SQLite', 'database', { store: 'SQLite' }),
  sqlite3: T('SQLite', 'database', { store: 'SQLite' }), mongodb: T('MongoDB', 'database', { store: 'MongoDB' }),
  pymongo: T('MongoDB', 'database', { store: 'MongoDB' }), redis: T('Redis', 'database', { store: 'Redis' }),
  ioredis: T('Redis', 'database', { store: 'Redis' }), '@upstash/redis': T('Upstash Redis', 'database', { store: 'Upstash Redis' }),
  '@planetscale/database': T('PlanetScale', 'database', { store: 'PlanetScale (MySQL)' }),
  '@neondatabase/serverless': T('Neon', 'database', { store: 'Neon (PostgreSQL)' }),
  '@supabase/supabase-js': T('Supabase', 'database', { store: 'Supabase (PostgreSQL)' }), supabase: T('Supabase', 'database', { store: 'Supabase (PostgreSQL)' }),
  firebase: T('Firebase', 'database', { store: 'Firebase' }), 'firebase-admin': T('Firebase', 'database', { store: 'Firebase' }),
  convex: T('Convex', 'database', { store: 'Convex' }), '@libsql/client': T('Turso', 'database', { store: 'Turso (SQLite)' }),
  '@pinecone-database/pinecone': T('Pinecone', 'database', { store: 'Pinecone (vectors)' }), chromadb: T('Chroma', 'database', { store: 'Chroma (vectors)' }),
  '@elastic/elasticsearch': T('Elasticsearch', 'database', { store: 'Elasticsearch' }),
  // auth
  'next-auth': T('NextAuth.js', 'auth'), '@auth/core': T('Auth.js', 'auth'), '@clerk/nextjs': T('Clerk', 'auth', { ext: 'Clerk' }),
  '@clerk/clerk-react': T('Clerk', 'auth', { ext: 'Clerk' }), 'better-auth': T('Better Auth', 'auth'), lucia: T('Lucia', 'auth'),
  passport: T('Passport', 'auth'), jsonwebtoken: T('JWT', 'auth'), jose: T('JWT (jose)', 'auth'), bcrypt: T('bcrypt', 'auth'),
  bcryptjs: T('bcrypt', 'auth'), argon2: T('Argon2', 'auth'), '@auth0/nextjs-auth0': T('Auth0', 'auth', { ext: 'Auth0' }),
  auth0: T('Auth0', 'auth', { ext: 'Auth0' }), '@workos-inc/node': T('WorkOS', 'auth', { ext: 'WorkOS' }),
  '@kinde-oss/kinde-auth-nextjs': T('Kinde', 'auth', { ext: 'Kinde' }), pyjwt: T('JWT', 'auth'), 'python-jose': T('JWT', 'auth'),
  // payments
  stripe: T('Stripe', 'payments', { ext: 'Stripe' }), '@stripe/stripe-js': T('Stripe', 'payments', { ext: 'Stripe' }),
  '@lemonsqueezy/lemonsqueezy.js': T('Lemon Squeezy', 'payments', { ext: 'Lemon Squeezy' }),
  '@paddle/paddle-node-sdk': T('Paddle', 'payments', { ext: 'Paddle' }), mercadopago: T('Mercado Pago', 'payments', { ext: 'Mercado Pago' }),
  // ai
  openai: T('OpenAI', 'ai', { ext: 'OpenAI' }), '@anthropic-ai/sdk': T('Anthropic', 'ai', { ext: 'Anthropic' }),
  anthropic: T('Anthropic', 'ai', { ext: 'Anthropic' }), '@google/generative-ai': T('Google Gemini', 'ai', { ext: 'Google Gemini' }),
  '@google/genai': T('Google Gemini', 'ai', { ext: 'Google Gemini' }), 'google-generativeai': T('Google Gemini', 'ai', { ext: 'Google Gemini' }),
  ai: T('Vercel AI SDK', 'ai'), '@ai-sdk/openai': T('OpenAI', 'ai', { ext: 'OpenAI' }), '@ai-sdk/anthropic': T('Anthropic', 'ai', { ext: 'Anthropic' }),
  '@ai-sdk/google': T('Google Gemini', 'ai', { ext: 'Google Gemini' }), langchain: T('LangChain', 'ai'), '@langchain/core': T('LangChain', 'ai'),
  '@langchain/langgraph': T('LangGraph', 'ai'), langgraph: T('LangGraph', 'ai'), llamaindex: T('LlamaIndex', 'ai'), 'llama-index': T('LlamaIndex', 'ai'),
  replicate: T('Replicate', 'ai', { ext: 'Replicate' }), 'groq-sdk': T('Groq', 'ai', { ext: 'Groq' }), groq: T('Groq', 'ai', { ext: 'Groq' }),
  '@mistralai/mistralai': T('Mistral', 'ai', { ext: 'Mistral' }), cohere: T('Cohere', 'ai', { ext: 'Cohere' }), 'cohere-ai': T('Cohere', 'ai', { ext: 'Cohere' }),
  ollama: T('Ollama', 'ai'), '@modelcontextprotocol/sdk': T('MCP', 'ai'), mcp: T('MCP', 'ai'), transformers: T('Hugging Face Transformers', 'ai'),
  '@huggingface/inference': T('Hugging Face', 'ai', { ext: 'Hugging Face' }), elevenlabs: T('ElevenLabs', 'ai', { ext: 'ElevenLabs' }),
  '@anthropic-ai/claude-agent-sdk': T('Claude Agent SDK', 'ai', { ext: 'Anthropic' }), 'openai-agents': T('OpenAI Agents SDK', 'ai', { ext: 'OpenAI' }),
  'claude-agent-sdk': T('Claude Agent SDK', 'ai', { ext: 'Anthropic' }), claude_agent_sdk: T('Claude Agent SDK', 'ai', { ext: 'Anthropic' }), '@openai/agents': T('OpenAI Agents SDK', 'ai', { ext: 'OpenAI' }), agents: T('OpenAI Agents SDK', 'ai', { ext: 'OpenAI' }),
  '@modelcontextprotocol/server': T('MCP', 'ai'), '@modelcontextprotocol/client': T('MCP', 'ai'), fastmcp: T('MCP', 'ai'), '@mastra/core': T('Mastra', 'ai'), crewai: T('CrewAI', 'ai'),
  'pydantic-ai': T('Pydantic AI', 'ai'), pydantic_ai: T('Pydantic AI', 'ai'), 'google-adk': T('Google ADK', 'ai', { ext: 'Google Gemini' }), '@google/adk': T('Google ADK', 'ai', { ext: 'Google Gemini' }),
  // email + messaging
  resend: T('Resend', 'email', { ext: 'Resend' }), postmark: T('Postmark', 'email', { ext: 'Postmark' }), nodemailer: T('Nodemailer (SMTP)', 'email', { ext: 'SMTP email' }),
  '@sendgrid/mail': T('SendGrid', 'email', { ext: 'SendGrid' }), sendgrid: T('SendGrid', 'email', { ext: 'SendGrid' }), twilio: T('Twilio', 'email', { ext: 'Twilio' }),
  '@slack/web-api': T('Slack API', 'api', { ext: 'Slack' }), '@slack/bolt': T('Slack API', 'api', { ext: 'Slack' }), 'slack-sdk': T('Slack API', 'api', { ext: 'Slack' }),
  'mailgun.js': T('Mailgun', 'email', { ext: 'Mailgun' }), '@react-email/components': T('React Email', 'email'),
  // storage
  '@aws-sdk/client-s3': T('AWS S3', 'storage', { ext: 'AWS S3' }), boto3: T('AWS SDK', 'storage', { ext: 'AWS' }), 'aws-sdk': T('AWS SDK', 'storage', { ext: 'AWS' }),
  '@vercel/blob': T('Vercel Blob', 'storage', { ext: 'Vercel Blob' }), uploadthing: T('UploadThing', 'storage', { ext: 'UploadThing' }),
  cloudinary: T('Cloudinary', 'storage', { ext: 'Cloudinary' }), '@google-cloud/storage': T('Google Cloud Storage', 'storage', { ext: 'Google Cloud Storage' }),
  googleapis: T('Google APIs', 'api', { ext: 'Google APIs' }), '@octokit/rest': T('GitHub API', 'api', { ext: 'GitHub API' }), octokit: T('GitHub API', 'api', { ext: 'GitHub API' }),
  '@notionhq/client': T('Notion API', 'api', { ext: 'Notion' }), '@hubspot/api-client': T('HubSpot API', 'api', { ext: 'HubSpot' }), jsforce: T('Salesforce API', 'api', { ext: 'Salesforce' }),
  // analytics + monitoring
  'posthog-js': T('PostHog', 'analytics', { ext: 'PostHog' }), 'posthog-node': T('PostHog', 'analytics', { ext: 'PostHog' }),
  '@vercel/analytics': T('Vercel Analytics', 'analytics', { ext: 'Vercel Analytics' }), '@segment/analytics-node': T('Segment', 'analytics', { ext: 'Segment' }),
  'mixpanel-browser': T('Mixpanel', 'analytics', { ext: 'Mixpanel' }), '@amplitude/analytics-browser': T('Amplitude', 'analytics', { ext: 'Amplitude' }),
  '@sentry/nextjs': T('Sentry', 'monitoring', { ext: 'Sentry' }), '@sentry/node': T('Sentry', 'monitoring', { ext: 'Sentry' }),
  '@sentry/react': T('Sentry', 'monitoring', { ext: 'Sentry' }), 'sentry-sdk': T('Sentry', 'monitoring', { ext: 'Sentry' }),
  'dd-trace': T('Datadog', 'monitoring', { ext: 'Datadog' }), pino: T('pino', 'monitoring'), winston: T('winston', 'monitoring'),
  '@opentelemetry/api': T('OpenTelemetry', 'monitoring'), langfuse: T('Langfuse', 'monitoring', { ext: 'Langfuse' }),
  // queues + jobs
  bullmq: T('BullMQ', 'queue'), inngest: T('Inngest', 'queue', { ext: 'Inngest' }), '@trigger.dev/sdk': T('Trigger.dev', 'queue', { ext: 'Trigger.dev' }),
  celery: T('Celery', 'queue'), '@upstash/qstash': T('QStash', 'queue', { ext: 'Upstash QStash' }), kafkajs: T('Kafka', 'queue', { store: 'Kafka' }),
  '@temporalio/client': T('Temporal', 'queue'), 'node-cron': T('node-cron', 'queue'),
  // testing
  '@playwright/test': T('Playwright', 'testing'), playwright: T('Playwright', 'testing'), jest: T('Jest', 'testing'), vitest: T('Vitest', 'testing'),
  cypress: T('Cypress', 'testing'), '@testing-library/react': T('Testing Library', 'testing'), mocha: T('Mocha', 'testing'),
  pytest: T('pytest', 'testing'), storybook: T('Storybook', 'testing'), '@storybook/react': T('Storybook', 'testing'), msw: T('MSW', 'testing'),
  // tooling
  typescript: T('TypeScript', 'language'), eslint: T('ESLint', 'tooling'), prettier: T('Prettier', 'tooling'), '@biomejs/biome': T('Biome', 'tooling'),
  turbo: T('Turborepo', 'tooling'), vite: T('Vite', 'tooling'), webpack: T('webpack', 'tooling'), esbuild: T('esbuild', 'tooling'),
  husky: T('Husky', 'tooling'), ruff: T('Ruff', 'tooling'), mypy: T('mypy', 'tooling'), black: T('Black', 'tooling'), nx: T('Nx', 'tooling'),
  contentlayer: T('Contentlayer', 'tooling'), uvicorn: T('Uvicorn', 'infra'), gunicorn: T('Gunicorn', 'infra'),
  '@t3-oss/env-nextjs': T('T3 Env', 'tooling'), dotenv: T('dotenv', 'tooling'), 'python-dotenv': T('dotenv', 'tooling'),
  pandas: T('pandas', 'tooling'), numpy: T('NumPy', 'tooling'), requests: T('requests', 'api'), httpx: T('httpx', 'api'),
};

// file or folder name -> technology
export const FILE_TECH = [
  [/^tsconfig(\..+)?\.json$/, T('TypeScript', 'language')],
  [/^playwright\.config\.\w+$/, T('Playwright', 'testing')],
  [/^(jest|vitest|cypress)\.config\.\w+$/, null],
  [/^Dockerfile(\..+)?$/, T('Docker', 'infra')],
  [/^(docker-)?compose(\..+)?\.ya?ml$/, T('Docker Compose', 'infra')],
  [/^vercel\.json$/, T('Vercel', 'infra')],
  [/^netlify\.toml$/, T('Netlify', 'infra')],
  [/^fly\.toml$/, T('Fly.io', 'infra')],
  [/^render\.ya?ml$/, T('Render', 'infra')],
  [/^railway\.(json|toml)$/, T('Railway', 'infra')],
  [/^wrangler\.(toml|jsonc?)$/, T('Cloudflare Workers', 'infra')],
  [/^serverless\.ya?ml$/, T('Serverless Framework', 'infra')],
  [/^firebase\.json$/, T('Firebase', 'infra')],
  [/^Procfile$/, T('Procfile deploy', 'infra')],
  [/^app\.ya?ml$/, T('Google App Engine', 'infra')],
  [/^cloudbuild\.ya?ml$/, T('Google Cloud Build', 'infra')],
  [/\.tf$/, T('Terraform', 'infra')],
  [/^tailwind\.config\.\w+$/, T('Tailwind CSS', 'styling')],
  [/^schema\.prisma$/, T('Prisma', 'orm')],
  [/^drizzle\.config\.\w+$/, T('Drizzle', 'orm')],
  [/^pnpm-lock\.yaml$/, T('pnpm', 'tooling')],
  [/^yarn\.lock$/, T('Yarn', 'tooling')],
  [/^bun\.lockb?$/, T('Bun', 'tooling')],
  [/^uv\.lock$/, T('uv', 'tooling')],
  [/^poetry\.lock$/, T('Poetry', 'tooling')],
  [/^turbo\.json$/, T('Turborepo', 'tooling')],
  [/^\.gitlab-ci\.yml$/, T('GitLab CI', 'infra')],
  [/^Makefile$/, T('Make', 'tooling')],
];

export const LOCKFILES = ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb', 'bun.lock', 'poetry.lock', 'uv.lock', 'Pipfile.lock', 'go.sum', 'Cargo.lock', 'Gemfile.lock', 'composer.lock'];

// Line-level signals. Each hit is evidence for a policy; the scanner never decides the answer on its own.
export const SIGNALS = {
  pii: /\b(e[-_]?mail(?:[-_]?address)?|phone(?:[-_]?number)?|first[-_]?name|last[-_]?name|full[-_]?name|date[-_]?of[-_]?birth|birth[-_]?date|dob|ssn|social[-_]?security|passport[-_]?number|national[-_]?id|street[-_]?address|home[-_]?address|postal[-_]?code|zip[-_]?code|ip[-_]?address|credit[-_]?card|card[-_]?number|iban|tax[-_]?id|cuit|cuil|dni)\b/i,
  sensitive: /\b(diagnos[ie]s|patient[-_]?(?:id|name|record)?|medical[-_]?record|health[-_]?(?:record|data|info)|prescription|hipaa|\bphi\b|insurance[-_]?(?:id|number)|biometric|fingerprint|salary|bank[-_]?account|routing[-_]?number|ethnicity|religion|sexual[-_]?orientation|minor[-_]?age|coppa)\b/i,
  auth: /\b(getServerSession|getServerAuthSession|useSession|NextAuth|authOptions|auth\(\)|currentUser\(\)|clerkMiddleware|authMiddleware|withAuth|requireAuth|isAuthenticated|verifyIdToken|jwt\.verify|jwt\.sign|supabase\.auth|signInWith\w+|login_required|get_current_user|authenticate_user|OAuth2PasswordBearer|passport\.authenticate|verifyToken|validateSession)\b/,
  authz: /\b(isAdmin|is_admin|is_staff|is_superuser|role\s*[=!]==?|\.role\b|roles?\.includes|hasRole|has_role|hasPermission|has_permission|permissions?\b|rbac|authorize\w*|can\(|ability\.|ForbiddenError|status\(403\)|HTTP_403|"Forbidden"|'Forbidden')/,
  tenancy: /\b(tenant[-_]?id|tenantId|tenant_slug|org[-_]?id|orgId|organization[-_]?id|organizationId|workspace[-_]?id|workspaceId|team[-_]?id|teamId|account[-_]?id|accountId|company[-_]?id|companyId|enable row level security|create policy|current_setting\(|set_config\(|auth\.uid\(\))\b/i,
  secretLiteral: /(sk-(?:proj-|ant-)?[A-Za-z0-9_-]{24,}|sk_live_[A-Za-z0-9]{12,}|rk_live_[A-Za-z0-9]{12,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|xox[baprs]-[A-Za-z0-9-]{12,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|AIza[0-9A-Za-z_-]{35}|eyJhbGciOi[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,})/,
  crypto: /\b(bcrypt|argon2|scrypt|pbkdf2|createHash|createHmac|sha-?256|sha-?512|sha-?1\b|md5|createCipheriv|aes-?256|hashlib\.|crypto\.subtle|Fernet|encrypt\w*\(|decrypt\w*\(|timingSafeEqual)/i,
  ai: /\b(chat\.completions|responses\.create|messages\.create|generateText|streamText|generateObject|embeddings?\.create|ChatOpenAI|ChatAnthropic|GoogleGenerativeAI|generateContent|system[-_]?prompt|systemPrompt|new OpenAI\(|new Anthropic\(|createAgent|AgentExecutor|tool_choice|max_tokens|model:\s*['"`](?:gpt|claude|gemini|grok|llama|mistral|o\d)[^'"`]*)/,
  logging: /\b(console\.(?:log|error|warn|info|debug)|logger\.\w+\(|logging\.\w+\(|log\.(?:info|error|warn|debug)\(|captureException|posthog\.capture|analytics\.track)/,
};

// What to look for inside one handler: its wrapper, decorators, parameters and body. Leads, like every signal.
export const GUARD_SIGNALS = {
  session: /\b(getServerSession|getServerAuthSession|getSession|getCurrentUser|get_current_user|current_user|currentUser|requireAuth|require_auth|requireUser|require_user|isAuthenticated|is_authenticated|ensureAuthenticated|authenticate_\w+|login_required|jwt_required|verify_jwt\w*|verifyJwt|verifyToken|verify_token|verifyIdToken|withAuth|protectedProcedure|authedProcedure|privateProcedure|getToken|auth\.getUser|getAuth|validateRequest|validateSession|ctx\.session|ctx\.user|req\.user|request\.user|session\.user|IsAuthenticated|permission_classes|authMiddleware|HTTPBearer|OAuth2PasswordBearer|passport\.authenticate)\b|\bauth\(\)|headers(?:\(\))?(?:\.get\(\s*|\[)['"]authorization['"]/i,
  role: /\b(isAdmin|is_admin|is_staff|is_superuser|permissions?|hasPermission|has_perm\w*|has_role|hasRole|requireRole|require_role|authorize\w*|adminProcedure|ability|IsAdminUser|rbac)\b|\bcan\(|\broles?\b(?!['"]?\s*[:=]\s*['"](?:system|user|assistant|tool|developer|function)\b)/i,
  tenant: /\b(tenant[-_]?id|tenantId|org[-_]?id|orgId|organi[sz]ation[-_]?id|organi[sz]ationId|workspace[-_]?id|workspaceId|team[-_]?id|teamId|account[-_]?id|accountId|company[-_]?id|companyId)\b/i,
  input: /\.safeParse(?:Async)?\(|(?<!JSON|Date|url|path|qs|querystring|Number)\.parse(?:Async)?\(|\.validate(?:Sync|Async)?\(|\bzValidator\(|\.input\(|\bValidationPipe\b|\.is_valid\(|[sS]chema\w*(?:\(\))?\.loads?\(|\bmodel_validate\w*\(|\b(?:Body|Query|Form)\(|\bcelebrate\(|\bcheckSchema\(|\bvalidationResult\(/,
  limit: /\b(rate[-_]?limit\w*|ratelimit\w*|limiter|throttle\w*|slowapi)\b/i,
  signature: /\b(constructEvent\w*|verifySignature|verify_signature|verifyWebhook\w*|svix|timingSafeEqual|compare_digest|createHmac|hmac\.new|webhook[-_]?secret|webhookSecret)\b|x-hub-signature|stripe-signature/i,
};

export const AI_COAUTHOR = /(co-authored-by:[^\n]*(claude|copilot|cursor|codex|gemini|devin|aider|windsurf|openai|anthropic|jules|amp|antigravity)|generated with \[?claude code|🤖 generated with)/i;
