export interface QuizQuestion {
  q: string
  options: string[]
  answer: number // index into options
  why: string
}

/** A short self-check for each week. */
export const QUIZZES: Record<number, QuizQuestion[]> = {
  1: [
    { q: 'Which HTTP method is idempotent and replaces a whole resource?', options: ['POST', 'PUT', 'PATCH', 'CONNECT'], answer: 1, why: 'PUT replaces the resource; sending it twice leaves the same result. POST usually creates something new each time.' },
    { q: 'What status code fits "request body failed validation"?', options: ['200', '301', '400', '500'], answer: 2, why: '400 Bad Request means the client sent something invalid. 500 is for server bugs.' },
    { q: 'Why hash passwords with a slow function like bcrypt or scrypt?', options: ['To make logins faster', 'So stolen hashes are expensive to brute-force', 'To compress the password', 'So the server can decrypt them later'], answer: 1, why: 'Slow, salted hashes make guessing millions of passwords per second impractical. Hashes are never decrypted.' },
    { q: 'What does Zod give you that TypeScript types alone do not?', options: ['Faster compile times', 'Runtime validation of untrusted data', 'Automatic database migrations', 'Smaller bundles'], answer: 1, why: 'TypeScript types disappear at runtime; Zod checks real incoming data and narrows its type.' },
  ],
  2: [
    { q: 'Which clause filters groups after aggregation?', options: ['WHERE', 'HAVING', 'ORDER BY', 'LIMIT'], answer: 1, why: 'WHERE filters rows before grouping; HAVING filters the grouped results.' },
    { q: 'What does EXPLAIN ANALYZE show?', options: ['The table schema', 'The actual query plan with real timings', 'Only the estimated cost', 'Index sizes'], answer: 1, why: 'ANALYZE runs the query and reports real row counts and timings for each plan node.' },
    { q: 'Why wrap a wallet-to-wallet transfer in a transaction?', options: ['To make it faster', 'So both the debit and credit happen, or neither does', 'To avoid writing SQL', 'To skip constraints'], answer: 1, why: 'Atomicity: a crash halfway must not leave money debited but not credited.' },
    { q: 'Which function gives a running balance per user?', options: ['GROUP BY user_id', 'SUM(amount) OVER (PARTITION BY user_id ORDER BY created_at)', 'COUNT(*)', 'DISTINCT ON'], answer: 1, why: 'A window function keeps every row and adds a cumulative sum within each partition.' },
  ],
  3: [
    { q: 'In OAuth 2.0, what is PKCE for?', options: ['Encrypting the database', 'Protecting the authorization code exchange for public clients', 'Refreshing tokens faster', 'Logging users out'], answer: 1, why: 'PKCE binds the code to a secret the client created, so an intercepted code is useless.' },
    { q: 'Why verify a webhook signature?', options: ['To parse JSON', 'To prove the event really came from the provider', 'To speed up delivery', 'It is optional decoration'], answer: 1, why: 'Anyone can POST to your URL; the signature proves the payload came from Stripe (or similar).' },
    { q: 'What problem do idempotency keys solve?', options: ['Duplicate processing when a request or event is retried', 'Slow queries', 'CORS errors', 'Large payloads'], answer: 0, why: 'Retries are normal; an idempotency key lets you recognise and skip work already done.' },
    { q: 'Why put slow work in a background job queue (e.g. BullMQ)?', options: ['To keep API responses fast and retry failures safely', 'To avoid using Redis', 'Because HTTP cannot send JSON', 'To skip logging'], answer: 0, why: 'The request returns quickly; a worker handles the slow part with retries and backoff.' },
  ],
  4: [
    { q: 'Which AWS service runs a function without you managing servers?', options: ['EC2', 'Lambda', 'RDS', 'S3'], answer: 1, why: 'Lambda runs code on demand. EC2 is a virtual machine; RDS is a managed database.' },
    { q: 'Where should API keys live in a deployed app?', options: ['In the Git repo', 'In environment variables / a secrets manager', 'In the React bundle', 'In the README'], answer: 1, why: 'Secrets stay out of code and the browser; inject them at runtime through env vars or a secrets store.' },
    { q: 'What is a typical CI pipeline order?', options: ['Deploy → test → build', 'Test → build → deploy', 'Build → deploy → test', 'Deploy only'], answer: 1, why: 'Only code that passes tests gets built and deployed.' },
    { q: 'What belongs in a runbook?', options: ['Marketing copy', 'How to detect, diagnose and fix common incidents', 'The full source code', 'Salary data'], answer: 1, why: 'A runbook lets someone at 3am fix the service without reading all the code.' },
  ],
  5: [
    { q: 'What is the most reliable way to get JSON from an LLM?', options: ['Ask nicely in the prompt', 'Structured outputs / a JSON schema, then validate', 'Regex the response', 'Use a higher temperature'], answer: 1, why: 'Schema-constrained output plus validation (e.g. Zod) makes parsing dependable.' },
    { q: 'In tool use, who actually executes the tool?', options: ['The model', 'Your application code', 'The browser', 'The database'], answer: 1, why: 'The model asks for a tool call; your code runs it and sends back the result.' },
    { q: 'Why stream responses in a chat UI?', options: ['It is cheaper', 'Users see text sooner instead of waiting for the whole answer', 'It improves accuracy', 'It is required by the API'], answer: 1, why: 'Streaming cuts perceived latency; total tokens and cost are the same.' },
    { q: 'For a natural-language-to-SQL feature, what is the key guardrail?', options: ['A read-only DB user and query allow-listing', 'A longer system prompt', 'Higher max_tokens', 'Caching every answer'], answer: 0, why: 'Generated SQL must not be able to modify or leak data, whatever the prompt says.' },
  ],
  6: [
    { q: 'What does an embedding represent?', options: ['A compressed image', 'Text as a vector where similar meaning is close together', 'A SQL index', 'A JWT'], answer: 1, why: 'Embeddings map meaning to vectors so similarity search finds related passages.' },
    { q: 'Why combine keyword search with vector search (hybrid)?', options: ['Vectors miss exact terms like IDs and error codes', 'Keyword search is always better', 'To reduce storage', 'It removes the need for chunking'], answer: 0, why: 'Vectors capture meaning; keywords catch exact strings. Together they retrieve more of the right chunks.' },
    { q: 'What does a reranker do?', options: ['Re-scores retrieved chunks for relevance to the question', 'Splits documents', 'Generates embeddings', 'Writes the final answer'], answer: 0, why: 'A cross-encoder reranker reorders candidates so the best few go into the prompt.' },
    { q: 'Why show citations in a RAG answer?', options: ['Decoration', 'Users can verify claims against sources', 'It lowers cost', 'The API requires it'], answer: 1, why: 'Citations build trust and make hallucinations easy to spot.' },
  ],
  7: [
    { q: 'What should you do before writing automated evals?', options: ['Pick a fancy metric', 'Look at real outputs and do error analysis', 'Buy an eval tool', 'Increase temperature'], answer: 1, why: 'Reading traces shows the failure modes that are actually worth measuring.' },
    { q: 'A good eval set contains…', options: ['Only easy cases', 'Realistic cases with expected results, including edge cases', 'Random internet text', 'Only cases the model already passes'], answer: 1, why: 'It should reflect real usage and the failures you care about.' },
    { q: 'In a KYC assistant, what should happen to unclear cases?', options: ['Auto-approve', 'Auto-reject', 'Send to a human-review queue with an explanation', 'Ignore them'], answer: 2, why: 'High-stakes, ambiguous decisions need a human, with the model\'s reasoning attached.' },
    { q: 'Why record before/after scores when changing prompts?', options: ['To prove a change helped and avoid regressions', 'For billing', 'The API needs them', 'To make prompts shorter'], answer: 0, why: 'Without numbers, "it feels better" can hide regressions elsewhere.' },
  ],
  8: [
    { q: 'What are the three things an MCP server can expose?', options: ['Tools, resources, prompts', 'Tables, views, indexes', 'Routes, cookies, headers', 'Agents, users, roles'], answer: 0, why: 'MCP servers offer tools (actions), resources (data) and prompts (templates).' },
    { q: 'When should an agent ask a human before acting?', options: ['Never', 'Before risky or irreversible actions', 'Before every tool call', 'Only when it is slow'], answer: 1, why: 'Approval gates belong on actions that change real things or cannot be undone.' },
    { q: 'Why set a max-steps limit on an agent loop?', options: ['To prevent runaway loops and cost', 'To make it smarter', 'It is required by MCP', 'To enable streaming'], answer: 0, why: 'A cap stops infinite tool loops and surprise bills.' },
    { q: 'Role-based access in an AI data agent means…', options: ['Everyone sees everything', 'The agent can only read what the asking user is allowed to see', 'Only admins can chat', 'Prompts decide permissions'], answer: 1, why: 'Enforce access in your code and data layer, never only in the prompt.' },
  ],
  9: [
    { q: 'What is the #1 risk in the OWASP Top 10 for LLM apps?', options: ['Slow responses', 'Prompt injection', 'Large bundles', 'Missing favicons'], answer: 1, why: 'Untrusted text can carry instructions that hijack the model.' },
    { q: 'A strong engineering case study leads with…', options: ['The tech stack list', 'The problem, your approach and the measurable result', 'Your full CV', 'Screenshots only'], answer: 1, why: 'Readers skim; the problem → approach → result arc shows impact fast.' },
    { q: 'A good 3-minute demo video focuses on…', options: ['Every feature', 'The customer\'s problem and the moment your product solves it', 'Your code editor', 'Architecture only'], answer: 1, why: 'Show the outcome the customer cares about, then just enough of how.' },
    { q: 'Where should PII live in LLM app logs?', options: ['Logged in full for debugging', 'Redacted or not logged at all', 'In the prompt cache', 'In client-side storage'], answer: 1, why: 'Logs spread widely; minimise and redact personal data.' },
  ],
  10: [
    { q: 'The core rule of The Mom Test is to ask about…', options: ['Your idea', 'Their life and past behaviour', 'Hypothetical futures', 'Pricing first'], answer: 1, why: 'Talk about their actual past problems, not opinions about your idea.' },
    { q: 'Which is a good discovery question?', options: ['"Would you use this?"', '"Tell me about the last time this happened. What did you do?"', '"Isn\'t this a great idea?"', '"How much would you pay?"'], answer: 1, why: 'Specific past events give facts; hypotheticals give polite lies.' },
    { q: 'An FDE CV bullet should emphasise…', options: ['Tools used', 'Customer impact and outcomes', 'Years of experience', 'Hobbies'], answer: 1, why: 'FDE roles hire for shipping value with customers, so lead with impact.' },
    { q: 'What is problem decomposition?', options: ['Breaking a vague problem into smaller, answerable parts', 'Deleting code', 'Writing unit tests', 'Refactoring CSS'], answer: 0, why: 'Interviewers want to see you structure ambiguity before jumping to solutions.' },
  ],
  11: [
    { q: 'A good scoping doc includes…', options: ['Goals, scope, timeline, risks and what is out of scope', 'Only the timeline', 'Only the tech stack', 'Pricing only'], answer: 0, why: 'Clear scope and non-goals prevent surprises later.' },
    { q: 'SSO with SAML or OIDC mainly lets a customer…', options: ['Use their own identity provider to log into your product', 'Store files', 'Send emails', 'Run SQL'], answer: 0, why: 'Enterprise customers expect login through their IdP (Okta, Entra ID…).' },
    { q: 'Pushing back politely on scope means…', options: ['Saying no to everything', 'Explaining trade-offs and offering an alternative', 'Agreeing and hoping', 'Escalating immediately'], answer: 1, why: 'Good FDEs protect the outcome by negotiating scope with clear trade-offs.' },
    { q: 'Why track an application funnel?', options: ['To see where you drop out and fix that stage', 'For fun', 'Recruiters require it', 'To apply less'], answer: 0, why: 'Low replies → fix CV; low interview passes → practise interviews.' },
  ],
  12: [
    { q: 'STAR stands for…', options: ['Start, Try, Act, Repeat', 'Situation, Task, Action, Result', 'Story, Theme, Answer, Review', 'Skill, Time, Area, Role'], answer: 1, why: 'Set the scene, your goal, what YOU did, and the measurable outcome.' },
    { q: 'In a take-home, what usually matters most?', options: ['Every possible feature', 'A working core, clear README and sensible trade-offs', 'The newest framework', 'Length of code'], answer: 1, why: 'Reviewers look for judgement and clarity within the time box.' },
    { q: 'Debugging from logs only, you should first…', options: ['Restart everything', 'Find the first error and its timeline', 'Rewrite the service', 'Delete the logs'], answer: 1, why: 'Locate when and where it started, then form a hypothesis.' },
    { q: 'A good postmortem is…', options: ['Blameless and focused on fixes', 'About who caused it', 'Kept secret', 'Only written for big outages'], answer: 0, why: 'Blameless postmortems surface real causes and prevent repeats.' },
  ],
  13: [
    { q: 'Explaining RAG to a non-technical person, you should…', options: ['Use jargon', 'Use an analogy like "an open-book exam"', 'Show code', 'Skip it'], answer: 1, why: 'Analogies make the idea stick; focus on what it does for them.' },
    { q: 'What makes a retrospective useful?', options: ['Listing only wins', 'Wins, misses, why, and 1–2 changes for next time', 'Blaming circumstances', 'Skipping it'], answer: 1, why: 'Concrete lessons turn into a better next 30-day plan.' },
    { q: 'When an interview goes badly, the best next step is…', options: ['Stop applying', 'Note what went wrong and practise that area', 'Ignore it', 'Change careers'], answer: 1, why: 'Each interview is data; target your weakest area.' },
    { q: 'In salary negotiation, you should…', options: ['Accept the first number', 'Research market data and negotiate total compensation', 'Share your current salary first', 'Never negotiate'], answer: 1, why: 'Know the market range and discuss the whole package, not only base pay.' },
  ],
}
