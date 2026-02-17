export default () => ({
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwt: {
    secret: process.env.JWT_SECRET || 'default-secret',
    expiration: process.env.JWT_EXPIRATION || '24h',
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL || 'gpt-4o',
    embeddingModel:
      process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small',
  },
  database: {
    type: process.env.DB_TYPE || 'sqlite',
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || 'password',
    database: process.env.DB_DATABASE || './data/agentic-chatbot.sqlite',
  },
  agent: {
    maxIterations: parseInt(process.env.AGENT_MAX_ITERATIONS || '10', 10),
    temperature: parseFloat(process.env.AGENT_TEMPERATURE || '0.3'),
  },
  memory: {
    shortTermTtl: parseInt(process.env.SHORT_TERM_MEMORY_TTL || '3600000', 10),
    longTermMaxPerUser: parseInt(
      process.env.LONG_TERM_MEMORY_MAX_PER_USER || '500',
      10,
    ),
  },
  ragLimits: {
    guest: parseInt(process.env.RAG_LIMIT_GUEST || '3', 10),
    user: parseInt(process.env.RAG_LIMIT_USER || '5', 10),
    admin: parseInt(process.env.RAG_LIMIT_ADMIN || '10', 10),
  },
  contextLimits: {
    guest: parseInt(process.env.CONTEXT_LIMIT_GUEST || '5', 10),
    user: parseInt(process.env.CONTEXT_LIMIT_USER || '20', 10),
    admin: parseInt(process.env.CONTEXT_LIMIT_ADMIN || '50', 10),
  },
  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:4200',
  },
});
