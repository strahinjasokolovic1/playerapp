import {
  convertSrtToVtt,
  fetchRemoteText,
  inferSubtitleFormat,
  normalizeQueryValue,
} from '../_lib/iptv.js';

export default async function handler(req: any, res: any) {
  const rawUrl = normalizeQueryValue(req.query?.url);
  if (!rawUrl) {
    res.status(400).json({ error: 'Missing subtitle URL' });
    return;
  }

  try {
    const remote = await fetchRemoteText(rawUrl, 8000);
    if (remote.status >= 400) {
      res.status(remote.status).json({ error: `Subtitle server returned HTTP ${remote.status}` });
      return;
    }

    const format = inferSubtitleFormat(rawUrl, remote.contentType);
    if (!format) {
      res.status(415).json({ error: 'Unsupported subtitle format' });
      return;
    }

    const output = format === 'srt' ? convertSrtToVtt(remote.body) : remote.body.replace(/^\uFEFF/, '');
    res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.status(200).send(output);
  } catch (err: any) {
    const message = err?.name === 'AbortError' ? 'Subtitle request timed out' : err.message;
    res.status(500).json({ error: `Failed to fetch subtitle: ${message}` });
  }
}
