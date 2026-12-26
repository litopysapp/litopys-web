// Кабінет «Мої продукти»: зібрати шрифт проєкту в онлайн-LitoGraph і віддати ZIP.
// Сервер LitoGraph приймає той самий токен кабінету.
import type { APIRoute } from 'astro';

export const POST: APIRoute = async ({ cookies, request }) => {
  const token = cookies.get('litopys_token')?.value;
  if (!token) return Response.json({ ok: false, error: 'unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const projectDir = typeof body?.projectDir === 'string' ? body.projectDir : '';
  if (!projectDir || projectDir.length > 200) return Response.json({ ok: false, error: 'bad_request' }, { status: 400 });

  try {
    const res = await fetch('https://litograph.pro/app/api/download/font', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectDir }),
    });
    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => ({ ok: false, error: 'bad_response' }));
      return Response.json(data, { status: res.status || 502 });
    }
    const headers = new Headers();
    for (const h of ['content-type', 'content-disposition']) {
      const v = res.headers.get(h);
      if (v) headers.set(h, v);
    }
    return new Response(res.body, { status: 200, headers });
  } catch {
    return Response.json({ ok: false, error: 'network' }, { status: 502 });
  }
};
