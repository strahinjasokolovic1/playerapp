import { checkStreamUrls } from '../_lib/streamCheck.js';

export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Use POST with { urls: string[] }' });
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }

  const { results, hevc } = await checkStreamUrls(body?.urls);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ results, hevc });
}
