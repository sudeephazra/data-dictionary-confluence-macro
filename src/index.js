import Resolver from '@forge/resolver';
import { storage } from '@forge/kvs';

const resolver = new Resolver();

resolver.define('getText', (req) => {
  console.log(req);

  return 'Hello, world!';
});

resolver.define('getRows', async ({ context }) => {
  const pageId = context.extension.content.id;
  return await storage.get(`rows-${pageId}`);
});

resolver.define('saveRows', async ({ payload, context }) => {
  const pageId = context.extension.content.id;
  await storage.set(`rows-${pageId}`, payload.rows);
});

export const handler = resolver.getDefinitions();
